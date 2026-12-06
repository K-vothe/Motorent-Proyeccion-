import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import heroRutaColombia from "../../assets/imagenes/hero-ruta-colombia.jpg";
import catViaje from "../../assets/imagenes/cat-viaje.jpg";
import catCiudad from "../../assets/imagenes/cat-ciudad.jpg";
import catTrabajo from "../../assets/imagenes/cat-trabajo.jpg";
import { IconCheckCircle } from "../../components/Icons";
import { MotoRentLogo } from "../../components/MotoRentLogo";
import { ScrollRevealText } from "../../components/ScrollRevealText";
import { obtenerCatalogoMotos } from "../../services/motos.service";
import { formatearMiles, type MotoCatalogo } from "../../utils/moto.utils";
import "./Home.css";

const MotosMapaCercanas = lazy(() => import("../../components/MotosMapaCercanas"));

interface FaqItem {
  pregunta: string;
  respuesta: string;
}

const FAQS: FaqItem[] = [
  {
    pregunta: "¿Qué documentos necesito para alquilar una motocicleta?",
    respuesta:
      "Solo tu cédula de ciudadanía, licencia de conducción vigente (A1 o A2 según el cilindraje), una selfie de validación y un comprobante de domicilio. El equipo revisa tu perfil una sola vez y quedas habilitado para reservar.",
  },
  {
    pregunta: "¿Puedo hablar con el dueño antes de firmar y pagar?",
    respuesta:
      "Sí. Al solicitar una moto, el propietario revisa tus fechas y aprueba la solicitud. En ese momento se habilita el contacto directo por WhatsApp para coordinar entrega y resolver dudas antes de firmar el contrato.",
  },
  {
    pregunta: "¿Qué respaldo legal tiene cada alquiler?",
    respuesta:
      "Cada renta genera un contrato digital sellado con hash SHA-256 y dos actas fotográficas obligatorias: una en la entrega (PICKUP) y otra en la devolución (RETURN), registrando kilometraje, combustible y estado físico.",
  },
  {
    pregunta: "¿Cómo funcionan los pagos y las comisiones?",
    respuesta:
      "Los pagos digitales se procesan con Wompi (PSE, Nequi, tarjeta o Botón Bancolombia). El propietario recibe el 85 % neto de la tarifa y MotoRent cobra el 15 % por verificación, contrato digital y respaldo de la plataforma.",
  },
  {
    pregunta: "¿Qué pasa si quiero publicar mi moto y generar ingresos?",
    respuesta:
      "Creas tu cuenta, completas la verificación de propietario y publicas tu moto con la tarifa diaria que tú elijas. Tú decides qué solicitudes aprobar y conservas el control total de tu vehículo.",
  },
];

function Home() {
  const navigate = useNavigate();

  // Buscador interactivo en el hero
  const [busqueda, setBusqueda] = useState("");
  const [categoriaHero, setCategoriaHero] = useState("");

  // Motocicletas reales para el mapa de cercanía
  const [motosDisponibles, setMotosDisponibles] = useState<MotoCatalogo[]>([]);
  const [cargandoMotos, setCargandoMotos] = useState(true);

  // Calculadora interactiva de ingresos para propietarios (85% neto)
  const [tarifaCalc, setTarifaCalc] = useState(95000);
  const [diasCalc, setDiasCalc] = useState(12);

  // Acordeón FAQ
  const [faqAbierta, setFaqAbierta] = useState<number | null>(0);

  useEffect(() => {
    let activo = true;
    obtenerCatalogoMotos().then((res) => {
      if (!activo) return;
      if (res.ok && res.data) {
        const disponibles = res.data.filter(
          (m) => !m.status || m.status === "AVAILABLE"
        );
        setMotosDisponibles(disponibles);
      }
      setCargandoMotos(false);
    });
    return () => {
      activo = false;
    };
  }, []);

  function handleBuscarHero(e: FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (categoriaHero) params.set("categoria", categoriaHero);
    if (busqueda.trim()) params.set("q", busqueda.trim());
    const qs = params.toString();
    navigate(qs ? `/motos?${qs}` : "/motos");
  }

  const brutoMes = tarifaCalc * diasCalc;
  const netoOwnerMes = Math.round(brutoMes * 0.85);
  const comisionMes = brutoMes - netoOwnerMes;
  const netoOwnerAnio = netoOwnerMes * 12;

  return (
    <div className="home">
      <main>
        {/* 1. HERO ENMARCADO ESTILO TURO / RIDERS SHARE + BUSCADOR INTEGRADO */}
        <section className="hero-shell" aria-label="Portada MotoRent Colombia">
          <div className="hero-frame">
            <div className="hero-media" aria-hidden="true">
              <img
                src={heroRutaColombia}
                alt=""
                className="hero-bg-img"
                fetchPriority="high"
              />
              <div className="hero-scrim" />
            </div>

            <div className="hero-inner">
              <div className="hero-content">
                <span className="hero-badge">
                  <span className="hero-badge-dot" aria-hidden="true" />
                  MARKETPLACE VERIFICADO DE MOTOCICLETAS · COLOMBIA
                </span>

                <h1>
                  Alquila la moto que quieres.
                  <br />
                  <span>Sal a rodar hoy.</span>
                </h1>

                <p className="hero-description">
                  Conecta directo con propietarios verificados en Colombia. Reserva por días
                  o semanas con contrato digital SHA-256, actas fotográficas y pagos digitales
                  seguros.
                </p>

                {/* Buscador interactivo estilo Turo / Airbnb */}
                <form className="hero-search-dock" onSubmit={handleBuscarHero}>
                  <div className="dock-field">
                    <label htmlFor="hero-search-input">Marca o modelo</label>
                    <input
                      id="hero-search-input"
                      type="text"
                      placeholder="Ej. Yamaha MT-03, KTM, BMW..."
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                    />
                  </div>

                  <div className="dock-divider" aria-hidden="true" />

                  <div className="dock-field dock-field--select">
                    <label htmlFor="hero-category-select">Tipo de uso</label>
                    <select
                      id="hero-category-select"
                      value={categoriaHero}
                      onChange={(e) => setCategoriaHero(e.target.value)}
                    >
                      <option value="">Todas las categorías</option>
                      <option value="Viaje">Viaje y Turismo</option>
                      <option value="Uso diario">Uso Diario / Ciudad</option>
                      <option value="Trabajo">Trabajo y Productividad</option>
                    </select>
                  </div>

                  <button type="submit" className="dock-submit">
                    Buscar motos <span aria-hidden="true">→</span>
                  </button>
                </form>

                <div className="hero-subactions">
                  <a href="#mapa-cercanas" className="hero-inline-link">
                    Ver motos cerca de ti en el mapa ↓
                  </a>
                  <span className="hero-subsep" aria-hidden="true">·</span>
                  <a href="#propietarios" className="hero-inline-link">
                    ¿Tienes moto? Calcula tus ingresos mensuales
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. MAPA INTERACTIVO DE MOTOCICLETAS CERCANAS (CARGA DIFERIDA) */}
        <Suspense
          fallback={
            <section id="mapa-cercanas" className="section-map" aria-busy="true">
              <div style={{ minHeight: 500, display: "grid", placeItems: "center", color: "var(--text-muted)" }}>
                Cargando mapa interactivo...
              </div>
            </section>
          }
        >
          <MotosMapaCercanas motos={motosDisponibles} cargando={cargandoMotos} />
        </Suspense>

        {/* 3. CATEGORÍAS — MOSAICO FOTOGRÁFICO EDITORIAL (SIN RECUADROS BLANCOS) */}
        <section className="section-categories">
          <div className="section-top-row">
            <div>
              <span className="section-eyebrow">ELIGE SEGÚN TU PLAN</span>
              <ScrollRevealText as="h2" mode="chars" text="Una categoría para cada ruta" />
            </div>
            <Link to="/motos" className="btn-outline-link">
              Ver todo el catálogo <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="categories-bento">
            <Link to="/motos?categoria=Viaje" className="cat-photo-card cat-photo-card--tall">
              <img src={catViaje} alt="Motocicleta de viaje en carretera de montaña colombiana" loading="lazy" />
              <div className="cat-photo-scrim" />
              <div className="cat-photo-content">
                <span className="cat-photo-kicker">Carretera y turismo</span>
                <h3>Viaje y Turismo</h3>
                <p>Medias y altas cilindradas listas para escapadas de fin de semana.</p>
                <span className="cat-photo-cta">Explorar →</span>
              </div>
            </Link>

            <Link to="/motos?categoria=Uso%20diario" className="cat-photo-card">
              <img src={catCiudad} alt="Scooter urbana para movilidad diaria en ciudad" loading="lazy" />
              <div className="cat-photo-scrim" />
              <div className="cat-photo-content">
                <span className="cat-photo-kicker">Movilidad urbana</span>
                <h3>Uso Diario</h3>
                <p>Ágiles y económicas para esquivar el tráfico cada día.</p>
                <span className="cat-photo-cta">Explorar →</span>
              </div>
            </Link>

            <Link to="/motos?categoria=Trabajo" className="cat-photo-card">
              <img src={catTrabajo} alt="Motocicleta confiable para trabajo y productividad diaria" loading="lazy" />
              <div className="cat-photo-scrim" />
              <div className="cat-photo-content">
                <span className="cat-photo-kicker">Jornada productiva</span>
                <h3>Trabajo</h3>
                <p>Confiables y rendidoras para mensajería o rutas exigentes.</p>
                <span className="cat-photo-cta">Explorar →</span>
              </div>
            </Link>
          </div>
        </section>

        {/* 5. SECCIÓN PROPIETARIOS + CALCULADORA INTERACTIVA DE INGRESOS */}
        <section id="propietarios" className="section-owner-banner">
          <div className="owner-banner-inner">
            <div className="owner-layout">
              <div className="owner-intro">
                <span className="badge-highlight">PARA PROPIETARIOS · 85 % NETO</span>
                <ScrollRevealText
                  as="h2"
                  mode="chars"
                  text="Tu moto estacionada puede pagarse sola"
                />
                <ScrollRevealText
                  as="p"
                  mode="words"
                  className="owner-intro-desc"
                  text="Publica tu motocicleta gratis, define tu tarifa diaria y aprueba solo a los conductores con los que te sientas cómodo. Cada renta queda documentada con verificación KYC, contrato SHA-256 y actas fotográficas."
                />

                <div className="owner-perks-compact">
                  <div className="perk-line">
                    <IconCheckCircle size={18} />
                    <span>
                      <strong>Conductores verificados:</strong> cédula, licencia A1/A2 y
                      comprobante revisados antes de reservar.
                    </span>
                  </div>
                  <div className="perk-line">
                    <IconCheckCircle size={18} />
                    <span>
                      <strong>Aprobación 100 % tuya:</strong> revisas el perfil, hablas por
                      WhatsApp y decides si aceptas.
                    </span>
                  </div>
                  <div className="perk-line">
                    <IconCheckCircle size={18} />
                    <span>
                      <strong>Respaldo documental:</strong> contrato firmado + fotos de
                      entrega (`PICKUP`) y devolución (`RETURN`).
                    </span>
                  </div>
                </div>
              </div>

              {/* Calculadora interactiva estilo Airbnb / Turo */}
              <div className="owner-calculator" aria-label="Calculadora de ingresos para propietarios">
                <div className="calc-header">
                  <span className="calc-eyebrow">SIMULADOR DE GANANCIAS</span>
                  <div className="calc-big-number tabular-nums">
                    ${formatearMiles(netoOwnerMes)} <span>COP / mes</span>
                  </div>
                  <p className="calc-sub tabular-nums">
                    Estimado anual: <strong>${formatearMiles(netoOwnerAnio)} COP</strong>{" "}
                    netos para ti (85 %)
                  </p>
                </div>

                <div className="calc-control">
                  <div className="calc-control-head">
                    <label htmlFor="calc-tarifa">Tarifa diaria de tu moto</label>
                    <strong className="tabular-nums">${formatearMiles(tarifaCalc)} COP</strong>
                  </div>
                  <input
                    id="calc-tarifa"
                    type="range"
                    min={45000}
                    max={220000}
                    step={5000}
                    value={tarifaCalc}
                    onChange={(e) => setTarifaCalc(Number(e.target.value))}
                  />
                  <div className="calc-range-ends tabular-nums">
                    <span>$45.000</span>
                    <span>$220.000</span>
                  </div>
                </div>

                <div className="calc-control">
                  <div className="calc-control-head">
                    <label htmlFor="calc-dias">Días alquilados por mes</label>
                    <strong className="tabular-nums">{diasCalc} días</strong>
                  </div>
                  <input
                    id="calc-dias"
                    type="range"
                    min={2}
                    max={25}
                    step={1}
                    value={diasCalc}
                    onChange={(e) => setDiasCalc(Number(e.target.value))}
                  />
                  <div className="calc-range-ends tabular-nums">
                    <span>2 días</span>
                    <span>25 días</span>
                  </div>
                </div>

                <div className="calc-breakdown tabular-nums">
                  <div>
                    <span>Facturación bruta</span>
                    <span>${formatearMiles(brutoMes)} COP</span>
                  </div>
                  <div>
                    <span>Tarifa MotoRent (15 %)</span>
                    <span>-${formatearMiles(comisionMes)} COP</span>
                  </div>
                  <div className="calc-breakdown-net">
                    <span>Tu ingreso neto (85 %)</span>
                    <strong>${formatearMiles(netoOwnerMes)} COP</strong>
                  </div>
                </div>

                <Link to="/register" className="btn-owner-cta">
                  Publicar mi moto gratis →
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5. CÓMO FUNCIONA — LÍNEA EDITORIAL SIN CAJAS REPETITIVAS */}
        <section id="como-funciona" className="how-it-works">
          <div className="how-split">
            <div className="how-intro">
              <span className="section-eyebrow">DE LA SOLICITUD A LA RUTA</span>
              <ScrollRevealText as="h2" mode="chars" text="Cómo funciona MotoRent" />
              <ScrollRevealText
                as="p"
                mode="words"
                text="Cuatro pasos claros diseñados para proteger tanto al propietario como al conductor, sin trámites presenciales innecesarios."
              />
              <Link to="/motos" className="btn-outline-link">
                Empezar a explorar →
              </Link>
            </div>

            <ol className="how-timeline">
              <li className="how-row">
                <span className="how-index mono">01</span>
                <div>
                  <h4>Solicita tu moto</h4>
                  <p>
                    Elige desde el mapa o el catálogo según categoría, cilindraje o tarifa
                    y envía tus fechas.
                  </p>
                </div>
              </li>

              <li className="how-row">
                <span className="how-index mono">02</span>
                <div>
                  <h4>Aprobación y contacto directo</h4>
                  <p>
                    El propietario revisa tu perfil verificado y aprueba; al instante se
                    habilita el WhatsApp para coordinar la entrega.
                  </p>
                </div>
              </li>

              <li className="how-row">
                <span className="how-index mono">03</span>
                <div>
                  <h4>Contrato SHA-256 y pago digital</h4>
                  <p>
                    Firmas el contrato con respaldo criptográfico y realizas el pago por
                    Wompi con PSE, Nequi o tarjeta.
                  </p>
                </div>
              </li>

              <li className="how-row">
                <span className="how-index mono">04</span>
                <div>
                  <h4>Entrega con acta y calificación</h4>
                  <p>
                    Registran fotos y kilometraje al entregar y devolver, y ambos cierran
                    con calificación doble ciego.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        </section>

        {/* 7. PREGUNTAS FRECUENTES (ACORDEÓN) */}
        <section id="faq" className="section-faq">
          <div className="section-header">
            <span className="section-eyebrow">RESPUESTAS CLARAS</span>
            <ScrollRevealText as="h2" mode="chars" text="Preguntas frecuentes" />
            <ScrollRevealText
              as="p"
              mode="words"
              text="Todo lo que necesitas saber antes de reservar o publicar tu motocicleta"
            />
          </div>

          <div className="faq-list">
            {FAQS.map((item, idx) => {
              const abierta = faqAbierta === idx;
              return (
                <div key={item.pregunta} className={`faq-item ${abierta ? "open" : ""}`}>
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={abierta}
                    onClick={() => setFaqAbierta(abierta ? null : idx)}
                  >
                    <span>{item.pregunta}</span>
                    <span className="faq-chevron" aria-hidden="true">
                      {abierta ? "−" : "+"}
                    </span>
                  </button>
                  {abierta && <p className="faq-answer">{item.respuesta}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. CTA FINAL DE CIERRE */}
        <section className="section-final-cta">
          <div className="final-cta-card">
            <div>
              <span className="section-eyebrow">EMPIEZA HOY EN MINUTOS</span>
              <ScrollRevealText
                as="h2"
                mode="chars"
                text="¿Listo para rodar o monetizar tu moto?"
              />
              <ScrollRevealText
                as="p"
                mode="words"
                text="Únete a la comunidad verificada de motociclistas en Colombia. Registro gratuito y sin costos ocultos."
              />
            </div>
            <div className="final-cta-actions">
              <Link to="/motos" className="btn-primary-cta">
                Explorar motocicletas →
              </Link>
              <Link to="/register" className="btn-outline-dark">
                Crear cuenta gratis
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-content">
          <div className="footer-brand">
            <div className="footer-logo">
              <MotoRentLogo className="footer-logo-svg" />
            </div>
            <p className="footer-text">
              Plataforma de alquiler de motocicletas verificadas en Colombia con contrato
              digital SHA-256 y pagos Wompi.
            </p>
          </div>

          <div className="footer-links-group">
            <h4>Para Clientes</h4>
            <Link to="/motos">Catálogo de motos</Link>
            <Link to="/login">Iniciar sesión</Link>
            <Link to="/register">Crear cuenta</Link>
          </div>

          <div className="footer-links-group">
            <h4>Para Propietarios</h4>
            <a href="#propietarios">Simulador de ganancias</a>
            <Link to="/register">Registrarme como Dueño</Link>
            <a href="#como-funciona">Cómo funciona</a>
            <a href="#faq">Preguntas frecuentes</a>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} MotoRent Colombia. Todos los derechos reservados.</p>
        </div>
      </footer>
    </div>
  );
}

export default Home;
