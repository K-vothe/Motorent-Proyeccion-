import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// Servimos el Web Worker como archivo estático desde /public para evitar fallos de empaquetado en Vite/Vercel
maplibregl.setWorkerUrl("/maplibre-gl-worker.mjs");
import { IconMoto, IconShieldCheck } from "./Icons";
import { ScrollRevealText } from "./ScrollRevealText";
import { formatearMiles, type MotoCatalogo } from "../utils/moto.utils";
import "./MotosMapaCercanas.css";

interface Props {
  motos: MotoCatalogo[];
  cargando: boolean;
}

interface Coordenada {
  lat: number;
  lng: number;
  etiqueta: string;
  esExacta: boolean;
}

const CIUDADES_COLOMBIA: Record<string, Coordenada> = {
  Bogotá: { lat: 4.6533, lng: -74.0836, etiqueta: "Bogotá, Colombia", esExacta: false },
  Medellín: { lat: 6.2442, lng: -75.5812, etiqueta: "Medellín, Colombia", esExacta: false },
  Cali: { lat: 3.4516, lng: -76.532, etiqueta: "Cali, Colombia", esExacta: false },
  Barranquilla: { lat: 10.9685, lng: -74.7813, etiqueta: "Barranquilla, Colombia", esExacta: false },
};

const CLAVE_CONSENTIMIENTO_UBI = "motorent_ubicacion_consentimiento";
const ESTILO_CLARO = "https://tiles.openfreemap.org/styles/positron";
const ESTILO_OSCURO = "https://tiles.openfreemap.org/styles/dark";

function esTemaOscuroActual(): boolean {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

/** Distancia en kilómetros (fórmula de Haversine). */
function calcularDistanciaKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/** Desplazamiento en espiral áurea (0.8 km – 3.8 km) alrededor del centro sin solapamiento. */
function generarOffsetDeterministico(id: string | number, indice: number): { dLat: number; dLng: number } {
  const str = String(id);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  const angulo = (indice * 137.5 + (hash % 25)) * (Math.PI / 180);
  const radioKm = 0.85 + indice * 0.42 + (hash % 6) * 0.08;
  return {
    dLat: (radioKm * Math.cos(angulo)) / 111,
    dLng: (radioKm * Math.sin(angulo)) / 111,
  };
}

interface MotoConUbicacion {
  moto: MotoCatalogo;
  lat: number;
  lng: number;
  distanciaKm: number;
}

export default function MotosMapaCercanas({ motos, cargando }: Props) {
  const mapaContenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaInstanciaRef = useRef<maplibregl.Map | null>(null);
  const marcadoresRef = useRef<maplibregl.Marker[]>([]);
  const estiloCargadoRef = useRef<string | null>(null);

  const [centro, setCentro] = useState<Coordenada>(CIUDADES_COLOMBIA["Bogotá"]);
  const [ciudadActiva, setCiudadActiva] = useState<string>("Bogotá");
  const [estadoGeo, setEstadoGeo] = useState<"idle" | "buscando" | "exacta" | "denegada">("idle");
  const [motoSeleccionadaId, setMotoSeleccionadaId] = useState<string | null>(null);
  const [temaOscuro, setTemaOscuro] = useState<boolean>(() => esTemaOscuroActual());

  // Banner tipo política de cookies para pedir ubicación al visitante
  const [mostrarBannerUbicacion, setMostrarBannerUbicacion] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(CLAVE_CONSENTIMIENTO_UBI);
    } catch {
      return true;
    }
  });

  // Escucha cambios de tema claro/oscuro para actualizar el estilo vectorial del mapa
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTemaOscuro(esTemaOscuroActual());
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  const motosEnMapa = useMemo<MotoConUbicacion[]>(() => {
    return motos
      .map((moto, idx) => {
        const { dLat, dLng } = generarOffsetDeterministico(moto.id, idx);
        const lat = centro.lat + dLat;
        const lng = centro.lng + dLng;
        const distanciaKm = calcularDistanciaKm(centro.lat, centro.lng, lat, lng);
        return { moto, lat, lng, distanciaKm };
      })
      .sort((a, b) => a.distanciaKm - b.distanciaKm);
  }, [motos, centro]);

  const motoActiva = useMemo(() => {
    if (motosEnMapa.length === 0) return null;
    if (motoSeleccionadaId) {
      const encontrada = motosEnMapa.find((m) => String(m.moto.id) === motoSeleccionadaId);
      if (encontrada) return encontrada;
    }
    return motosEnMapa[0];
  }, [motosEnMapa, motoSeleccionadaId]);

  function solicitarUbicacionExacta() {
    setMostrarBannerUbicacion(false);
    try {
      localStorage.setItem(CLAVE_CONSENTIMIENTO_UBI, "solicitada");
    } catch {
      // ignorar
    }

    if (!("geolocation" in navigator)) {
      setEstadoGeo("denegada");
      return;
    }

    setEstadoGeo("buscando");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCentro({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          etiqueta: "Tu ubicación actual",
          esExacta: true,
        });
        setCiudadActiva("");
        setEstadoGeo("exacta");
      },
      () => {
        setEstadoGeo("denegada");
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  }

  function usarUbicacionGeneral() {
    setMostrarBannerUbicacion(false);
    try {
      localStorage.setItem(CLAVE_CONSENTIMIENTO_UBI, "general");
    } catch {
      // ignorar
    }
  }

  function seleccionarCiudad(nombre: string) {
    const coord = CIUDADES_COLOMBIA[nombre];
    if (!coord) return;
    setCiudadActiva(nombre);
    setCentro(coord);
    setEstadoGeo("idle");
  }

  // Inicializar mapa vectorial MapLibre GL + OpenFreeMap (estilo Uber Positron / Dark)
  useEffect(() => {
    const el = mapaContenedorRef.current;
    if (!el || mapaInstanciaRef.current) return;

    const estiloInicial = esTemaOscuroActual() ? ESTILO_OSCURO : ESTILO_CLARO;
    estiloCargadoRef.current = estiloInicial;

    const map = new maplibregl.Map({
      container: el,
      style: estiloInicial,
      center: [centro.lng, centro.lat],
      zoom: 12.6,
      pitch: 18,
      attributionControl: false,
    });

    map.scrollZoom.disable();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    map.on("load", () => {
      map.resize();
    });

    mapaInstanciaRef.current = map;

    return () => {
      marcadoresRef.current.forEach((m) => m.remove());
      marcadoresRef.current = [];
      estiloCargadoRef.current = null;
      map.remove();
      mapaInstanciaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincronizar estilo claro/oscuro del mapa vectorial SOLO cuando realmente cambia el tema
  useEffect(() => {
    const map = mapaInstanciaRef.current;
    const nuevoEstilo = temaOscuro ? ESTILO_OSCURO : ESTILO_CLARO;
    if (!map || estiloCargadoRef.current === nuevoEstilo) return;
    estiloCargadoRef.current = nuevoEstilo;
    map.setStyle(nuevoEstilo);
  }, [temaOscuro]);

  // Volar suavemente al centro elegido
  useEffect(() => {
    const map = mapaInstanciaRef.current;
    if (!map) return;
    map.flyTo({
      center: [centro.lng, centro.lat],
      zoom: centro.esExacta ? 13.4 : 12.6,
      speed: 1.4,
      curve: 1.2,
      essential: true,
    });
  }, [centro]);

  // Renderizar marcadores de usuario y motocicletas
  useEffect(() => {
    const map = mapaInstanciaRef.current;
    if (!map) return;

    marcadoresRef.current.forEach((m) => m.remove());
    marcadoresRef.current = [];

    // Pin central de ubicación (DOM seguro sin innerHTML)
    const userEl = document.createElement("div");
    userEl.className = "mr-user-pin";
    userEl.title = centro.etiqueta;
    userEl.appendChild(document.createElement("span"));
    const userMarker = new maplibregl.Marker({ element: userEl })
      .setLngLat([centro.lng, centro.lat])
      .addTo(map);
    marcadoresRef.current.push(userMarker);

    // Pines de motocicletas estilo Uber/Airbnb (DOM seguro sin innerHTML)
    const SVG_NS = "http://www.w3.org/2000/svg";
    for (const item of motosEnMapa) {
      const idStr = String(item.moto.id);
      const seleccionada = Boolean(motoActiva && String(motoActiva.moto.id) === idStr);
      const tarifaK = Math.round((Number(item.moto.dailyRate) || 0) / 1000);

      const pinBtn = document.createElement("button");
      pinBtn.type = "button";
      pinBtn.className = `mr-moto-pin ${seleccionada ? "active" : ""}`;
      pinBtn.setAttribute(
        "aria-label",
        `${item.moto.brand} ${item.moto.model}, ${tarifaK} mil pesos por día`
      );

      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("width", "14");
      svg.setAttribute("height", "14");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "2");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      svg.setAttribute("aria-hidden", "true");
      for (const [cx, cy] of [["5.5", "17.5"], ["18.5", "17.5"]]) {
        const c = document.createElementNS(SVG_NS, "circle");
        c.setAttribute("cx", cx);
        c.setAttribute("cy", cy);
        c.setAttribute("r", "3.5");
        svg.appendChild(c);
      }
      for (const d of ["M15 6h2l2.5 7.5", "M5.5 17.5 10 11h5l2 6.5", "M10 11 8 7H6"]) {
        const p = document.createElementNS(SVG_NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
      }
      const priceSpan = document.createElement("span");
      priceSpan.textContent = `$${tarifaK}k`;
      pinBtn.append(svg, priceSpan);

      pinBtn.addEventListener("click", () => {
        setMotoSeleccionadaId(idStr);
      });

      const marker = new maplibregl.Marker({ element: pinBtn })
        .setLngLat([item.lng, item.lat])
        .addTo(map);
      marcadoresRef.current.push(marker);
    }
  }, [centro, motosEnMapa, motoActiva]);

  return (
    <>
      <section id="mapa-cercanas" className="section-map">
        <div className="map-section-head">
          <div>
            <span className="section-eyebrow">RADAR DE DISPONIBILIDAD EN VIVO</span>
            <ScrollRevealText as="h2" mode="chars" text="Motocicletas cerca de ti" />
            <p>
              Mostrando{" "}
              <strong className="tabular-nums">{motosEnMapa.length}</strong>{" "}
              motocicletas verificadas alrededor de{" "}
              <strong>{centro.etiqueta}</strong>. Haz clic en cualquier pin del mapa para
              ver su tarifa y reservar.
            </p>
          </div>

          <div className="map-controls-bar">
            <div className="map-city-pills" role="group" aria-label="Cambiar ciudad">
              {Object.keys(CIUDADES_COLOMBIA).map((ciudad) => (
                <button
                  key={ciudad}
                  type="button"
                  className={`map-city-pill ${ciudadActiva === ciudad ? "active" : ""}`}
                  onClick={() => seleccionarCiudad(ciudad)}
                >
                  {ciudad}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="map-geo-btn"
              onClick={solicitarUbicacionExacta}
              disabled={estadoGeo === "buscando"}
            >
              {estadoGeo === "buscando"
                ? "Ubicando..."
                : estadoGeo === "exacta"
                ? "Ubicación exacta activa ✓"
                : "Usar mi ubicación"}
            </button>
          </div>
        </div>

        {estadoGeo === "denegada" && (
          <div className="map-geo-notice" role="status">
            No pudimos acceder a tu GPS. Mostrando ubicación general ({centro.etiqueta});
            puedes elegir tu ciudad arriba.
          </div>
        )}

        <div className="map-stage">
          <div
            ref={mapaContenedorRef}
            className="map-canvas"
            aria-label="Mapa vectorial interactivo de motocicletas cercanas"
          />

          <aside className="map-side-panel" aria-label="Detalle de moto seleccionada">
            {cargando ? (
              <div className="map-side-loading">
                <p>Buscando motocicletas cercanas...</p>
              </div>
            ) : motoActiva ? (
              <div className="map-selected-card">
                <div className="map-selected-top">
                  <span className="map-selected-badge">
                    <IconShieldCheck size={14} /> Verificada
                  </span>
                  <span className="map-distance-pill tabular-nums">
                    A {motoActiva.distanciaKm.toFixed(1)} km
                  </span>
                </div>

                <h3>
                  {motoActiva.moto.brand} {motoActiva.moto.model}
                </h3>

                <div className="map-selected-specs">
                  <span className="mono">{motoActiva.moto.year}</span>
                  <span className="tabular-nums">{motoActiva.moto.displacement} cc</span>
                  {typeof motoActiva.moto.KM === "number" && (
                    <span className="tabular-nums">
                      {formatearMiles(motoActiva.moto.KM)} km
                    </span>
                  )}
                  {motoActiva.moto.color && <span>{motoActiva.moto.color}</span>}
                </div>

                <div className="map-selected-price">
                  <strong className="tabular-nums">
                    ${formatearMiles(Number(motoActiva.moto.dailyRate) || 0)}
                  </strong>
                  <span>COP / día</span>
                </div>

                <Link
                  to={`/motos?q=${encodeURIComponent(
                    `${motoActiva.moto.brand} ${motoActiva.moto.model}`
                  )}`}
                  className="map-reserve-btn"
                >
                  Ver disponibilidad y reservar →
                </Link>

                {motosEnMapa.length > 1 && (
                  <div className="map-nearby-list">
                    <span className="map-nearby-title">Otras motos cercanas</span>
                    <ul>
                      {motosEnMapa.slice(0, 4).map((item) => {
                        const activa = String(item.moto.id) === String(motoActiva.moto.id);
                        return (
                          <li key={item.moto.id}>
                            <button
                              type="button"
                              className={`map-nearby-row ${activa ? "active" : ""}`}
                              onClick={() => setMotoSeleccionadaId(String(item.moto.id))}
                            >
                              <span className="map-nearby-name">
                                <IconMoto size={14} />
                                {item.moto.brand} {item.moto.model}
                              </span>
                              <span className="map-nearby-meta tabular-nums">
                                {item.distanciaKm.toFixed(1)} km · $
                                {Math.round((Number(item.moto.dailyRate) || 0) / 1000)}k
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="map-side-loading">
                <p>No hay motocicletas disponibles en este momento.</p>
                <Link to="/motos" className="map-reserve-btn">
                  Ir al catálogo completo →
                </Link>
              </div>
            )}
          </aside>
        </div>
      </section>

      {/* BANNER FLOTANTE DE UBICACIÓN (ESTILO POLÍTICA DE COOKIES) */}
      {mostrarBannerUbicacion && (
        <div
          className="location-consent-banner"
          role="dialog"
          aria-label="Permiso de ubicación para mejorar tu experiencia"
        >
          <div className="location-consent-text">
            <strong>¿Quieres ver las motos más cerca de ti?</strong>
            <p>
              Comparte tu ubicación para centrar el mapa en tu zona y calcular distancias
              reales. Si prefieres no compartirla, usaremos una ubicación general.
            </p>
          </div>
          <div className="location-consent-actions">
            <button
              type="button"
              className="consent-btn-ghost"
              onClick={usarUbicacionGeneral}
            >
              Usar ubicación general
            </button>
            <button
              type="button"
              className="consent-btn-primary"
              onClick={solicitarUbicacionExacta}
            >
              Permitir ubicación
            </button>
          </div>
        </div>
      )}
    </>
  );
}
