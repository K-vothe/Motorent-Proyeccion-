import "./Home.css";
import heroMotoPro from "../../assets/imagenes/hero-motorent-pro.jpg";
import { Link } from "react-router-dom";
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

function Home() {
  return (
    <div className="home">
      <main>
        {/* HERO FULL-BLEED EDITORIAL */}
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
                RENTING INTELIGENTE EN COLOMBIA
              </span>

              <h1>
                Alquila tu moto.
                <br />
                <span>Comienza el viaje.</span>
              </h1>

              <p className="hero-description">
                Muévete por la ciudad o sal de ruta sin ataduras. Alquila motocicletas
                verificadas por días o semanas, o publica la tuya y genera ingresos
                con respaldo legal y pago protegido.
              </p>

              <div className="hero-cta-group">
                <Link to="/motos" className="btn-primary-cta">
                  Ver motocicletas disponibles
                  <span aria-hidden="true">→</span>
                </Link>
                <a href="#propietarios" className="btn-secondary-cta">
                  Quiero rentar mi moto
                </a>
              </div>

              <div className="hero-stats">
                <div className="stat-item">
                  <strong>100% Verificadas</strong>
                  <span>SOAT, tecnomecánica y KYC</span>
                </div>
                <div className="stat-divider" aria-hidden="true" />
                <div className="stat-item">
                  <strong>Pago en custodia</strong>
                  <span>Escrow protegido con Wompi</span>
                </div>
                <div className="stat-divider" aria-hidden="true" />
                <div className="stat-item">
                  <strong>Tarifas claras</strong>
                  <span>Sin costos ocultos</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* BANDA DE CONFIANZA */}
        <section className="trust-strip" aria-label="Garantías de la plataforma">
          <div className="trust-strip-inner">
            <div className="trust-item">
              <span className="trust-icon">
                <IconShieldCheck size={18} />
              </span>
              <div>
                <strong>Identidad verificada</strong>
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
                <IconWallet size={18} />
              </span>
              <div>
                <strong>Custodia Wompi</strong>
                <span>85% al dueño tras devolución</span>
              </div>
            </div>

            <div className="trust-item">
              <span className="trust-icon">
                <IconCalendar size={18} />
              </span>
              <div>
                <strong>Aprobación directa</strong>
                <span>Coordina entrega con el propietario</span>
              </div>
            </div>
          </div>
        </section>

        {/* CATEGORÍAS */}
        <section className="section-categories">
          <div className="section-header">
            <span className="section-eyebrow">CATÁLOGO POR USO</span>
            <h2>Motos para cada momento</h2>
            <p>Elige el tipo de vehículo ideal según tu ruta, ciudad o jornada</p>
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
                Altas y medias cilindradas listas para carretera con potencia,
                estabilidad y comodidad en cada kilómetro.
              </p>
              <span className="card-link">
                Explorar categoría <span aria-hidden="true">→</span>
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
                Scooters y motos ágiles pensadas para esquivar el tráfico urbano,
                ahorrar combustible y moverte con libertad.
              </p>
              <span className="card-link">
                Explorar categoría <span aria-hidden="true">→</span>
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
                Motocicletas resistentes, económicas y confiables para mensajería,
                domicilios o jornadas laborales exigentes.
              </p>
              <span className="card-link">
                Explorar categoría <span aria-hidden="true">→</span>
              </span>
            </Link>
          </div>
        </section>

        {/* SECCIÓN PROPIETARIOS / DUEÑOS */}
        <section id="propietarios" className="section-owner-banner">
          <div className="owner-banner-inner">
            <div className="owner-layout">
              <div className="owner-intro">
                <span className="badge-highlight">GANA DINERO CON MOTORENT</span>
                <h2>¿Tienes una moto parada? Ponla a generar ingresos</h2>
                <p>
                  Conviértete en anfitrión en nuestra plataforma. Tú decides la tarifa
                  diaria y qué solicitudes aprobar. Nosotros verificamos a los
                  conductores y protegemos cada pago.
                </p>

                <div className="owner-metric-box">
                  <div className="owner-metric">
                    <strong>85%</strong>
                    <span>Neto por cada renta completada</span>
                  </div>
                  <div className="owner-metric-sep" aria-hidden="true" />
                  <div className="owner-metric">
                    <strong>100%</strong>
                    <span>Control sobre tus aprobaciones</span>
                  </div>
                </div>

                <div className="owner-cta-row">
                  <Link to="/register" className="btn-owner-cta">
                    Publicar mi moto gratis
                  </Link>
                  <span className="owner-reputation-note">
                    <IconCheckCircle size={16} /> Reputación bidireccional doble ciego
                  </span>
                </div>
              </div>

              <div className="owner-perks">
                <div className="perk">
                  <span className="perk-icon" aria-hidden="true">
                    <IconShieldCheck size={22} />
                  </span>
                  <div>
                    <h4>Conductores verificados</h4>
                    <p>
                      Validamos cédula, licencia A1/A2 y comprobante de domicilio
                      antes de habilitar solicitudes.
                    </p>
                  </div>
                </div>

                <div className="perk">
                  <span className="perk-icon" aria-hidden="true">
                    <IconDocument size={22} />
                  </span>
                  <div>
                    <h4>Contrato SHA-256 y actas PICKUP/RETURN</h4>
                    <p>
                      Cada renta queda respaldada con cláusulas inmutables y registro
                      fotográfico al entregar y devolver.
                    </p>
                  </div>
                </div>

                <div className="perk">
                  <span className="perk-icon" aria-hidden="true">
                    <IconWallet size={22} />
                  </span>
                  <div>
                    <h4>Control total y pagos claros</h4>
                    <p>
                      Aprueba solicitudes, coordina por contacto directo y recibe tu
                      85% neto al cerrar la devolución.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CÓMO FUNCIONA */}
        <section id="como-funciona" className="how-it-works">
          <div className="section-header">
            <span className="section-eyebrow">PROCESO SIMPLE Y SEGURO</span>
            <h2>Alquilar en MotoRent es así de fácil</h2>
            <p>De la reserva al camino en tres pasos claros y 100% digitales</p>
          </div>

          <div className="steps">
            <div className="step">
              <div className="step-number">01</div>
              <h4>Elige y solicita tu moto</h4>
              <p>
                Explora el catálogo, filtra por categoría o tarifa, selecciona tus
                fechas y espera la aprobación del dueño.
              </p>
            </div>

            <div className="step">
              <div className="step-number">02</div>
              <h4>Firma y paga con Wompi</h4>
              <p>
                Coordina con el propietario, firma el contrato digital SHA-256 y paga
                en custodia segura con PSE, Nequi o tarjeta.
              </p>
            </div>

            <div className="step">
              <div className="step-number">03</div>
              <h4>Recoge y rueda</h4>
              <p>
                Registra el acta de entrega con kilometraje y combustible, recibe la
                moto lista y disfruta del viaje.
              </p>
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
              La plataforma líder de alquiler y renting de motocicletas verificadas en
              Colombia.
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
            <a href="#propietarios">Poner moto en renta</a>
            <Link to="/register">Registrarme como Dueño</Link>
            <a href="#como-funciona">Comisiones y pagos</a>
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
