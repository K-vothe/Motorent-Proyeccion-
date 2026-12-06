import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import heroMotoPro from "../../assets/imagenes/hero-motorent-pro.jpg";
import motoFallback from "../../assets/imagenes/moto1.jpeg";
import {
  IconCalendar,
  IconCheckCircle,
  IconClock,
  IconDocument,
  IconKey,
  IconMoto,
  IconShieldCheck,
  IconWallet,
} from "../../components/Icons";
import { API_URL, obtenerCatalogoMotos } from "../../services/motos.service";
import { formatearMiles, type MotoCatalogo } from "../../utils/moto.utils";
import "./Home.css";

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

function resolverPortada(fotoPortada?: string | null): string {
  if (!fotoPortada) return motoFallback;
  if (fotoPortada.startsWith("http://") || fotoPortada.startsWith("https://") || fotoPortada.startsWith("data:")) {
    return fotoPortada;
  }
  return `${API_URL}${fotoPortada.startsWith("/") ? "" : "/"}${fotoPortada}`;
}

function Home() {
  const navigate = useNavigate();

  // Buscador interactivo en el hero
  const [busqueda, setBusqueda] = useState("");
  const [categoriaHero, setCategoriaHero] = useState("");

  // Vitrina viva conectada al catálogo real
  const [motosDestacadas, setMotosDestacadas] = useState<MotoCatalogo[]>([]);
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
        setMotosDestacadas(disponibles.slice(0, 6));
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
        {/* 1. HERO FULL-BLEED CON BUSCADOR REAL INTEGRADO */}
        <section className="hero" aria-label="Portada MotoRent Colombia">
          <div className="hero-media" aria-hidden="true">
            <img
              src={heroMotoPro}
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
                <span>Sin trámites eternos.</span>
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
                    placeholder="Ej. Yamaha MT-03, KTM, NMAX..."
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
                <a href="#propietarios" className="hero-inline-link">
                  ¿Tienes moto? Calcula cuánto puedes ganar al mes ↓
                </a>
                <span className="hero-subsep" aria-hidden="true">·</span>
                <a href="#vitrina" className="hero-inline-link">
                  Ver flota disponible ahora
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* 2. BANDA DE CONFIANZA ARQUITECTÓNICA */}
        <section className="trust-strip" aria-label="Garantías de la plataforma">
          <div className="trust-strip-inner">
            <div className="trust-item">
              <span className="trust-icon">
                <IconShieldCheck size={18} />
              </span>
              <div>
                <strong>KYC verificado</strong>
                <span>Cédula y licencia A1/A2 validadas</span>
              </div>
            </div>

            <div className="trust-item">
              <span className="trust-icon">
                <IconDocument size={18} />
              </span>
              <div>
                <strong>Contrato SHA-256</strong>
                <span>Cláusulas digitales inmutables</span>
              </div>
            </div>

            <div className="trust-item">
              <span className="trust-icon">
                <IconCalendar size={18} />
              </span>
              <div>
                <strong>Aprobación directa</strong>
                <span>Coordina entrega por WhatsApp</span>
              </div>
            </div>

            <div className="trust-item">
              <span className="trust-icon">
                <IconWallet size={18} />
              </span>
              <div>
                <strong>Pagos Wompi</strong>
                <span>PSE, Nequi, tarjeta y Bancolombia</span>
              </div>
            </div>
          </div>
        </section>

        {/* 3. VITRINA VIVA — FLOTA REAL DEL CATÁLOGO */}
        <section id="vitrina" className="section-showcase">
          <div className="section-top-row">
            <div>
              <span className="section-eyebrow">FLOTA DISPONIBLE HOY</span>
              <h2>Motocicletas listas para rodar</h2>
              <p>Precios transparentes por día. Elige una moto y revisa disponibilidad al instante.</p>
            </div>
            <Link to="/motos" className="btn-outline-link">
              Explorar catálogo completo <span aria-hidden="true">→</span>
            </Link>
          </div>

          {cargandoMotos ? (
            <div className="showcase-grid" aria-busy="true">
              {[1, 2, 3].map((n) => (
                <div key={n} className="showcase-skeleton">
                  <div className="sk-photo" />
                  <div className="sk-line sk-line-lg" />
                  <div className="sk-line sk-line-sm" />
                </div>
              ))}
            </div>
          ) : motosDestacadas.length > 0 ? (
            <div className="showcase-grid">
              {motosDestacadas.map((moto) => {
                const tarifa = Number(moto.dailyRate) || 0;
                return (
                  <Link
                    key={moto.id}
                    to="/motos"
                    className="showcase-card"
                  >
                    <div className="showcase-photo-wrap">
                      <img
                        src={resolverPortada(moto.fotoPortada)}
                        alt={`${moto.brand} ${moto.model} ${moto.year}`}
                        loading="lazy"
                      />
                      <span className="showcase-pill">Disponible</span>
                    </div>

                    <div className="showcase-body">
                      <div className="showcase-head">
                        <h3>
                          {moto.brand} {moto.model}
                        </h3>
                        <span className="showcase-year mono">{moto.year}</span>
                      </div>

                      <div className="showcase-specs">
                        <span className="tabular-nums">{moto.displacement} cc</span>
                        {typeof moto.KM === "number" && (
                          <span className="tabular-nums">{formatearMiles(moto.KM)} km</span>
                        )}
                        {moto.color && <span>{moto.color}</span>}
                      </div>

                      <div className="showcase-footer">
                        <div className="showcase-price">
                          <strong className="tabular-nums">
                            ${formatearMiles(tarifa)}
                          </strong>
                          <span>COP / día</span>
                        </div>
                        <span className="showcase-cta">Ver detalle →</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="showcase-empty">
              <p>Consulta el catálogo completo para ver las motocicletas activas en este momento.</p>
              <Link to="/motos" className="btn-primary-cta">
                Abrir catálogo de motos →
              </Link>
            </div>
          )}
        </section>

        {/* 4. CATEGORÍAS POR ESTILO DE RUTA */}
        <section className="section-categories">
          <div className="section-header">
            <span className="section-eyebrow">ELIGE SEGÚN TU PLAN</span>
            <h2>Una categoría para cada ruta</h2>
            <p>Desde scooters ágiles para la ciudad hasta cilindrajes listos para carretera</p>
          </div>

          <div className="categories-grid">
            <Link to="/motos?categoria=Viaje" className="category-card travel">
              <div className="category-card-top">
                <span className="category-icon">
                  <IconMoto size={22} />
                </span>
                <span className="category-tag">Aventura</span>
              </div>
              <h3>Viaje y Turismo</h3>
              <p>
                Medias y altas cilindradas con estabilidad y torque para escapadas de fin
                de semana o recorridos largos.
              </p>
              <span className="card-link">
                Explorar motos de viaje <span aria-hidden="true">→</span>
              </span>
            </Link>

            <Link to="/motos?categoria=Uso%20diario" className="category-card daily">
              <div className="category-card-top">
                <span className="category-icon">
                  <IconKey size={22} />
                </span>
                <span className="category-tag">Ciudad</span>
              </div>
              <h3>Uso Diario</h3>
              <p>
                Scooters y urbanas económicas para moverte sin trancones, ahorrar gasolina
                y llegar puntual a cualquier punto.
              </p>
              <span className="card-link">
                Explorar motos urbanas <span aria-hidden="true">→</span>
              </span>
            </Link>

            <Link to="/motos?categoria=Trabajo" className="category-card work">
              <div className="category-card-top">
                <span className="category-icon">
                  <IconClock size={22} />
                </span>
                <span className="category-tag">Productividad</span>
              </div>
              <h3>Trabajo</h3>
              <p>
                Motocicletas confiables y de bajo mantenimiento pensadas para mensajería,
                domicilios o jornadas laborales completas.
              </p>
              <span className="card-link">
                Explorar motos de trabajo <span aria-hidden="true">→</span>
              </span>
            </Link>
          </div>
        </section>

        {/* 5. SECCIÓN PROPIETARIOS + CALCULADORA INTERACTIVA DE INGRESOS */}
        <section id="propietarios" className="section-owner-banner">
          <div className="owner-banner-inner">
            <div className="owner-layout">
              <div className="owner-intro">
                <span className="badge-highlight">PARA PROPIETARIOS · 85 % NETO</span>
                <h2>Tu moto estacionada puede pagarse sola</h2>
                <p>
                  Publica tu motocicleta gratis, define tu tarifa diaria y aprueba solo a
                  los conductores con los que te sientas cómodo. Cada renta queda
                  documentada con verificación KYC, contrato SHA-256 y actas fotográficas.
                </p>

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

        {/* 6. CÓMO FUNCIONA (4 PASOS REALES) */}
        <section id="como-funciona" className="how-it-works">
          <div className="section-header">
            <span className="section-eyebrow">DE LA SOLICITUD A LA RUTA</span>
            <h2>Cómo funciona MotoRent</h2>
            <p>Un proceso transparente, pensado para cuidar tanto al conductor como al propietario</p>
          </div>

          <div className="steps-grid">
            <div className="step">
              <div className="step-number mono">01</div>
              <h4>Solicita tu moto</h4>
              <p>
                Filtra el catálogo por categoría, cilindraje o tarifa y envía tu solicitud
                con las fechas exactas.
              </p>
            </div>

            <div className="step">
              <div className="step-number mono">02</div>
              <h4>Aprobación y contacto</h4>
              <p>
                El propietario revisa y aprueba tu solicitud; enseguida se habilita el
                WhatsApp directo para coordinar.
              </p>
            </div>

            <div className="step">
              <div className="step-number mono">03</div>
              <h4>Contrato y pago digital</h4>
              <p>
                Firmas el contrato con sello SHA-256 y realizas el pago digital por Wompi
                con PSE, Nequi o tarjeta.
              </p>
            </div>

            <div className="step">
              <div className="step-number mono">04</div>
              <h4>Entrega, viaje y reseña</h4>
              <p>
                Se registra el acta fotográfica al recibir y devolver, y ambos dejan su
                calificación doble ciego.
              </p>
            </div>
          </div>
        </section>

        {/* 7. PREGUNTAS FRECUENTES (ACORDEÓN) */}
        <section id="faq" className="section-faq">
          <div className="section-header">
            <span className="section-eyebrow">RESPUESTAS CLARAS</span>
            <h2>Preguntas frecuentes</h2>
            <p>Todo lo que necesitas saber antes de reservar o publicar tu motocicleta</p>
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
              <h2>¿Listo para rodar o monetizar tu moto?</h2>
              <p>
                Únete a la comunidad verificada de motociclistas en Colombia. Registro
                gratuito y sin costos ocultos.
              </p>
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
              <span>MOTO</span>RENT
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
