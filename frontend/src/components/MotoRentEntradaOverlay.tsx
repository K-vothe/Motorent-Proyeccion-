import { useCallback, useEffect, useRef } from "react";
import type { RefObject } from "react";
import { useLocation } from "react-router-dom";
import { MotoRentLogo } from "./MotoRentLogo";
import "./motorent-entrada.css";

const DAILY_KEY = "motorent:entrada:fecha";
const bogotaDate = new Intl.DateTimeFormat("es-CO", {
  timeZone: "America/Bogota",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const DURATION = 4120;
const DRAW_EASING = "cubic-bezier(.36,0,.64,1)";
const ARRIVAL_EASING = "cubic-bezier(.46,0,.18,1)";
const FILL_START = 1680;
const FILL_END = 2180;
const PAGE_REVEAL = 2580;
const PAGE_VISIBLE = 3220;
const DOCK_START = 3270;

function claimToday(storage: Pick<Storage, "getItem" | "setItem">, now = new Date()): boolean {
  const today = bogotaDate.format(now);
  if (storage.getItem(DAILY_KEY) === today) return false;
  storage.setItem(DAILY_KEY, today);
  return true;
}

type Props = {
  /** Referencia al logo real de la Navbar donde aterriza la firma. */
  targetRef: RefObject<HTMLElement | null>;
};

export function MotoRentEntradaOverlay({ targetRef }: Props) {
  const location = useLocation();
  const stage = useRef<HTMLDivElement>(null);
  const curtain = useRef<HTMLDivElement>(null);
  const flying = useRef<HTMLDivElement>(null);
  const active = useRef<{ finish: () => void } | null>(null);

  const play = useCallback(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const from = stage.current?.getBoundingClientRect();
    const target = targetRef.current;
    const to = target?.getBoundingClientRect();
    const artwork = flying.current;
    const backdrop = curtain.current;
    const outline = artwork?.querySelector<SVGSVGElement>(".mr-logo-outline");
    const filled = artwork?.querySelector<SVGSVGElement>(".mr-flying-logo");
    const word = filled?.querySelector<SVGGElement>("g");

    if (
      preference.matches ||
      document.hidden ||
      !from?.width ||
      !to?.width ||
      !target ||
      !artwork ||
      !backdrop ||
      !outline ||
      !filled ||
      !word
    ) {
      return false;
    }
    if (to.bottom < 0 || to.top > window.innerHeight) return false;

    const esOscuro = document.documentElement.getAttribute("data-theme") === "dark";
    const colorFinal = esOscuro ? "#F1F5F9" : "#111111";

    active.current?.finish();
    artwork.style.left = `${from.left}px`;
    artwork.style.top = `${from.top}px`;
    artwork.style.width = `${from.width}px`;
    target.style.opacity = "0";
    backdrop.style.visibility = "visible";
    artwork.style.visibility = "visible";

    const animations = [
      artwork.animate(
        [
          { transform: "translate(0,0) scale(1)" },
          {
            transform: "translate(0,0) scale(1)",
            offset: DOCK_START / DURATION,
            easing: ARRIVAL_EASING,
          },
          {
            transform: `translate(${to.left - from.left}px,${to.top - from.top}px) scale(${to.width / from.width})`,
          },
        ],
        { duration: DURATION, fill: "both" }
      ),
      backdrop.animate(
        [
          { opacity: 1 },
          { opacity: 1, offset: PAGE_REVEAL / DURATION, easing: DRAW_EASING },
          { opacity: 0, offset: PAGE_VISIBLE / DURATION },
          { opacity: 0 },
        ],
        { duration: DURATION, fill: "both" }
      ),
      outline.animate(
        [
          { opacity: 1 },
          { opacity: 1, offset: (FILL_START + 65) / DURATION, easing: DRAW_EASING },
          { opacity: 0, offset: FILL_END / DURATION },
          { opacity: 0 },
        ],
        { duration: DURATION, fill: "both" }
      ),
      filled.animate(
        [
          { opacity: 0 },
          { opacity: 0, offset: FILL_START / DURATION, easing: DRAW_EASING },
          { opacity: 1, offset: FILL_END / DURATION },
          { opacity: 1 },
        ],
        { duration: DURATION, fill: "both" }
      ),
      word.animate(
        [
          { fill: "#F6F4EF" },
          { fill: "#F6F4EF", offset: PAGE_REVEAL / DURATION, easing: DRAW_EASING },
          { fill: colorFinal, offset: PAGE_VISIBLE / DURATION },
          { fill: colorFinal },
        ],
        { duration: DURATION, fill: "both" }
      ),
    ];

    outline.querySelectorAll<SVGPathElement>("path").forEach((path, index) => {
      const length = path.getTotalLength();
      path.style.strokeDasharray = String(length);
      path.style.strokeDashoffset = String(length);
      const delay = index === 0 ? 40 : 240 + (index - 1) * 71;
      animations.push(
        path.animate(
          [{ strokeDashoffset: String(length) }, { strokeDashoffset: "0" }],
          {
            delay,
            duration: index === 0 ? 1440 : 990,
            easing: DRAW_EASING,
            fill: "both",
          }
        )
      );
    });

    let closed = false;
    const syncPlayback = () => {
      animations.forEach((animation) => {
        if (animation.playState === "finished") return;
        if (document.hidden) animation.pause();
        else if (animation.playState === "paused") animation.play();
      });
    };
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === "Escape") finish();
    };
    function finish() {
      if (closed) return;
      closed = true;
      artwork!.style.visibility = "hidden";
      backdrop!.style.visibility = "hidden";
      target!.style.opacity = "";
      preference.removeEventListener("change", finish);
      window.removeEventListener("resize", finish);
      window.removeEventListener("scroll", finish);
      document.removeEventListener("visibilitychange", syncPlayback);
      document.removeEventListener("keydown", keyboard);
      animations.forEach((animation) => animation.cancel());
      active.current = null;
    }

    active.current = { finish };
    preference.addEventListener("change", finish, { once: true });
    window.addEventListener("resize", finish, { once: true });
    window.addEventListener("scroll", finish, { once: true, passive: true });
    document.addEventListener("visibilitychange", syncPlayback);
    document.addEventListener("keydown", keyboard);
    void animations[0].finished.then(finish, () => {});
    return true;
  }, [targetRef]);

  useEffect(() => {
    // Solo se dispara en la landing pública (/) y máximo 1 vez por día (hora Bogotá)
    if (location.pathname !== "/") return;
    const frame = requestAnimationFrame(() => {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      try {
        if (claimToday(window.localStorage)) play();
      } catch {
        // Si el navegador bloquea storage, la landing sigue utilizable al instante.
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      active.current?.finish();
    };
  }, [location.pathname, play]);

  return (
    <>
      <div className="mr-curtain" ref={curtain} aria-hidden="true">
        <div className="mr-stage" ref={stage} />
      </div>
      <div className="mr-flying" ref={flying} aria-hidden="true">
        <MotoRentLogo className="mr-flying-logo" />
        <MotoRentLogo className="mr-logo-outline" />
      </div>
    </>
  );
}
