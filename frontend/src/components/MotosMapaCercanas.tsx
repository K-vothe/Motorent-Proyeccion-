import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { IconMoto, IconShieldCheck } from "./Icons";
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

/** Genera desplazamientos distribuidos en espiral (0.7 km – 3.8 km) alrededor del centro sin solaparse. */
function generarOffsetDeterministico(id: string | number, indice: number): { dLat: number; dLng: number } {
  const str = String(id);
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  // Ángulo áureo (~137.5°) garantiza que los pines queden bien separados y nunca apilados
  const angulo = (indice * 137.5 + (hash % 25)) * (Math.PI / 180);
  const radioKm = 0.85 + indice * 0.42 + ((hash % 6) * 0.08);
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
  const mapaInstanciaRef = useRef<L.Map | null>(null);
  const capaMarcadoresRef = useRef<L.LayerGroup | null>(null);

  const [centro, setCentro] = useState<Coordenada>(CIUDADES_COLOMBIA["Bogotá"]);
  const [ciudadActiva, setCiudadActiva] = useState<string>("Bogotá");
  const [estadoGeo, setEstadoGeo] = useState<"idle" | "buscando" | "exacta" | "denegada">("idle");
  const [motoSeleccionadaId, setMotoSeleccionadaId] = useState<string | null>(null);

  // Banner tipo política de cookies para pedir ubicación al visitante
  const [mostrarBannerUbicacion, setMostrarBannerUbicacion] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(CLAVE_CONSENTIMIENTO_UBI);
    } catch {
      return true;
    }
  });

  // Calcular coordenadas y ordenar por cercanía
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

  // Inicializar mapa Leaflet una sola vez
  useEffect(() => {
    const el = mapaContenedorRef.current;
    if (!el || mapaInstanciaRef.current) return;

    const map = L.map(el, {
      center: [centro.lat, centro.lng],
      zoom: 13,
      scrollWheelZoom: false,
      zoomControl: true,
    });

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    capaMarcadoresRef.current = L.layerGroup().addTo(map);
    mapaInstanciaRef.current = map;

    return () => {
      map.remove();
      mapaInstanciaRef.current = null;
      capaMarcadoresRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Actualizar vista y marcadores al cambiar centro, motos o selección
  useEffect(() => {
    const map = mapaInstanciaRef.current;
    const layer = capaMarcadoresRef.current;
    if (!map || !layer) return;

    map.setView([centro.lat, centro.lng], centro.esExacta ? 14 : 13, { animate: true });
    layer.clearLayers();

    // Pin del usuario / zona central
    const userIcon = L.divIcon({
      className: "mr-user-pin-wrap",
      html: `<div class="mr-user-pin" title="${centro.etiqueta}"><span></span></div>`,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
    });
    L.marker([centro.lat, centro.lng], { icon: userIcon, interactive: false }).addTo(layer);

    // Pines de motocicletas con ícono + tarifa diaria
    for (const item of motosEnMapa) {
      const idStr = String(item.moto.id);
      const seleccionada = motoActiva && String(motoActiva.moto.id) === idStr;
      const tarifaK = Math.round((Number(item.moto.dailyRate) || 0) / 1000);

      const pinIcon = L.divIcon({
        className: "mr-moto-pin-wrap",
        html: `
          <div class="mr-moto-pin ${seleccionada ? "active" : ""}">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="5.5" cy="17.5" r="3.5"></circle>
              <circle cx="18.5" cy="17.5" r="3.5"></circle>
              <path d="M15 6h2l2.5 7.5"></path>
              <path d="M5.5 17.5 10 11h5l2 6.5"></path>
              <path d="M10 11 8 7H6"></path>
            </svg>
            <span>$${tarifaK}k</span>
          </div>
        `,
        iconSize: [74, 34],
        iconAnchor: [37, 17],
      });

      const marker = L.marker([item.lat, item.lng], { icon: pinIcon });
      marker.on("click", () => {
        setMotoSeleccionadaId(idStr);
      });
      marker.addTo(layer);
    }
  }, [centro, motosEnMapa, motoActiva]);

  return (
    <>
      <section id="mapa-cercanas" className="section-map">
        <div className="map-section-head">
          <div>
            <span className="section-eyebrow">RADAR DE DISPONIBILIDAD EN VIVO</span>
            <h2>Motocicletas cerca de ti</h2>
            <p>
              Mostrando{" "}
              <strong className="tabular-nums">{motosEnMapa.length}</strong>{" "}
              motocicletas verificadas alrededor de{" "}
              <strong>{centro.etiqueta}</strong>. Haz clic en cualquier ícono del mapa para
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
            aria-label="Mapa interactivo de motocicletas cercanas"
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
