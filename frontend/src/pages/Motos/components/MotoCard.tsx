import { IconGauge, IconMoto, IconShieldCheck } from "../../../components/Icons";
import {
  clasificarCilindraje,
  formatearKilometraje,
  formatearPrecioCOP,
  inferirCategoria,
  type MotoCatalogo,
} from "../../../utils/moto.utils";
import "../MotoCatalogo.css";

interface MotoCardProps {
  moto: MotoCatalogo;
  fotoPortada: string;
  fotoRespaldo: string;
  onVerDetalle: (moto: MotoCatalogo) => void;
}

/**
 * Tarjeta compacta del catálogo: solo lo esencial para comparar rápido
 * (foto, cilindraje, kilometraje, licencia y precio). La información
 * completa y la galería se abren en la ficha de detalle.
 */
function MotoCard({ moto, fotoPortada, fotoRespaldo, onVerDetalle }: MotoCardProps) {
  const { segmento, licenciaRequerida } = clasificarCilindraje(moto.displacement);
  const categoria = inferirCategoria(moto);
  const titulo = `${moto.brand} ${moto.model}`;
  const claseCilindraje =
    segmento === "Urbana"
      ? "mc-spec-cc--baja"
      : segmento === "Media cilindrada"
        ? "mc-spec-cc--media"
        : "mc-spec-cc--alta";

  return (
    <article className="mc-card">
      <button
        type="button"
        className="mc-media"
        onClick={() => onVerDetalle(moto)}
        aria-label={`Ver detalles de ${titulo}`}
      >
        <img
          src={fotoPortada}
          alt={titulo}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={(evento) => {
            const img = evento.currentTarget;
            const intentos = Number(img.dataset.retries ?? "0");
            if (intentos < 2 && fotoPortada && img.src !== fotoRespaldo) {
              img.dataset.retries = String(intentos + 1);
              const esperaMs = (intentos + 1) * 700 + Math.floor(Math.random() * 500);
              window.setTimeout(() => {
                const sep = fotoPortada.includes("?") ? "&" : "?";
                img.src = `${fotoPortada}${sep}_r=${intentos + 1}`;
              }, esperaMs);
              return;
            }
            if (img.src !== fotoRespaldo) {
              img.src = fotoRespaldo;
            }
          }}
        />
        <span className="mc-category">{categoria}</span>
        <span className="mc-verified-pill" title="Motocicleta verificada con inspección PICKUP/RETURN">
          <IconShieldCheck size={12} />
          <span>Verificada</span>
        </span>
      </button>

      <div className="mc-body">
        <div className="mc-title-row">
          <h3>{titulo}</h3>
          <span className="mc-year">{moto.year}</span>
        </div>
        {moto.color && <p className="mc-subtitle">{moto.color}</p>}

        <ul className="mc-specs" aria-label="Especificaciones principales">
          <li className={`mc-spec-cc ${claseCilindraje}`} title={segmento}>
            <IconMoto size={15} />
            <span>{moto.displacement} cc</span>
          </li>
          <li>
            <IconGauge size={15} />
            <span>{formatearKilometraje(moto.KM)}</span>
          </li>
          <li>
            <IconShieldCheck size={15} />
            <span>Lic. {licenciaRequerida}</span>
          </li>
        </ul>

        <div className="mc-footer">
          <div>
            <span className="mc-price">{formatearPrecioCOP(moto.dailyRate)}</span>
            <span className="mc-price-unit"> / día</span>
          </div>
          <button type="button" className="mc-button" onClick={() => onVerDetalle(moto)}>
            Ver detalles
          </button>
        </div>
      </div>
    </article>
  );
}

export default MotoCard;
