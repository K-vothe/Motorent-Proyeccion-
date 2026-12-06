import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import { MotoRentLogo } from "./MotoRentLogo";
import "./motorent-auth.css";

const variants = {
  login: { title: "Sesión iniciada", duration: 570, dock: 0.46 },
  logout: { title: "Sesión cerrada", duration: 620, dock: 0.51 },
  signup: { title: "Bienvenido a MotoRent", duration: 3930, dock: 0.76 },
} as const;

export type MotoRentAuthEvent = {
  kind: keyof typeof variants;
  /** Assign a new ID to every auth confirmation you want to animate. */
  id: string | number;
};

type Props = {
  event: MotoRentAuthEvent | null;
  /** Points to the real logo wrapper in the destination header. */
  targetRef: RefObject<HTMLElement | null>;
};

export function MotoRentAuthMotion({ event, targetRef }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const flying = useRef<HTMLDivElement>(null);
  const caption = useRef<HTMLDivElement>(null);
  const kind = event?.kind;
  const id = event?.id;
  const title = kind ? variants[kind].title : "";

  useEffect(() => {
    if (!kind || id === undefined) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const overlay = layer.current;
    const mark = flying.current;
    const message = caption.current;
    let closed = false;
    let activeAnimations: Animation[] = [];
    let hiddenBefore = "";
    let activeTarget: HTMLElement | null = null;

    function finish() {
      if (closed) return;
      closed = true;
      if (overlay) overlay.style.visibility = "hidden";
      if (mark) mark.style.visibility = "hidden";
      if (message) message.style.visibility = "hidden";
      if (activeTarget) activeTarget.style.opacity = hiddenBefore;
      activeAnimations.forEach((animation) => animation.cancel());
      preference.removeEventListener("change", finish);
      window.removeEventListener("resize", finish);
    }

    const frameId = requestAnimationFrame(() => {
      if (closed) return;
      const target = targetRef.current;
      if (preference.matches || !overlay || !mark || !message || !target) return;

      const start = mark.getBoundingClientRect();
      const end = target.getBoundingClientRect();
      if (!start.width || !end.width || end.bottom < 0 || end.top > window.innerHeight) return;

      const symbol = mark.querySelector<SVGPathElement>(".mra-outline > path");
      if (!symbol) return;
      const full = mark.querySelector<SVGSVGElement>(".mra-filled");
      if (!full) return;

      const timing = variants[kind];
      const isSignup = kind === "signup";
      const isLogout = kind === "logout";
      const esOscuro = document.documentElement.getAttribute("data-theme") === "dark";
      const colorDestinoTexto = esOscuro ? "#F1F5F9" : "#111111";
      const ease = "cubic-bezier(.42,0,.18,1)";
      const length = symbol.getTotalLength();
      symbol.style.strokeDasharray = String(length);
      symbol.style.strokeDashoffset = String(length);
      const dock = `translate(${end.left - start.left}px,${end.top - start.top}px) scale(${end.width / start.width})`;
      const frames: KeyframeAnimationOptions = { duration: timing.duration, fill: "both" };
      activeTarget = target;
      hiddenBefore = target.style.opacity;
      target.style.opacity = "0";

      const animations = [
        mark.animate(
          [
            { transform: "none" },
            { transform: "none", offset: timing.dock, easing: ease },
            { transform: dock },
          ],
          frames
        ),
        overlay.animate(
          [
            { opacity: 0 },
            { opacity: 1, offset: isSignup ? 0.14 : 0.18 },
            { opacity: 1, offset: isSignup ? 0.61 : 0.32, easing: ease },
            { opacity: 0, offset: isSignup ? 0.75 : 0.52 },
            { opacity: 0 },
          ],
          frames
        ),
        message.animate(
          [
            { opacity: 0, transform: "translateY(4px)" },
            { opacity: 1, transform: "translateY(0)", offset: isSignup ? 0.37 : 0.18 },
            { opacity: 1, transform: "translateY(0)", offset: isSignup ? 0.67 : 0.53 },
            { opacity: 0, transform: "translateY(0)", offset: isSignup ? 0.77 : 0.86 },
            { opacity: 0 },
          ],
          frames
        ),
        symbol.animate(
          [
            { strokeDashoffset: isLogout ? "0" : String(length), opacity: 1 },
            { strokeDashoffset: "0", opacity: 1, offset: isSignup ? 0.31 : 0.26, easing: ease },
            { strokeDashoffset: isLogout ? String(-length * 0.42) : "0", opacity: 0, offset: isSignup ? 0.49 : 0.42 },
            { strokeDashoffset: "0", opacity: 0 },
          ],
          frames
        ),
        full.animate(
          [
            { opacity: isLogout ? 0.75 : 0 },
            { opacity: isLogout ? 0.75 : 0, offset: isSignup ? 0.26 : 0.12, easing: ease },
            { opacity: 1, offset: isSignup ? 0.45 : 0.4 },
            { opacity: 1 },
          ],
          frames
        ),
      ];

      const word = full.querySelector<SVGGElement>("g");
      if (isSignup && word) {
        animations.push(
          word.animate(
            [
              { fill: "#FAF6F0" },
              { fill: "#FAF6F0", offset: 0.61, easing: ease },
              { fill: colorDestinoTexto, offset: 0.75 },
              { fill: colorDestinoTexto },
            ],
            frames
          )
        );
        overlay.querySelectorAll<SVGPathElement>(".mra-route").forEach((path, index) => {
          const startOffset = 0.03 + index * 0.055;
          animations.push(
            path.animate(
              [
                { strokeDashoffset: "1", opacity: 0 },
                { strokeDashoffset: "1", opacity: 0.8, offset: startOffset, easing: ease },
                { strokeDashoffset: "0", opacity: 0.75, offset: startOffset + 0.3 },
                { strokeDashoffset: "0", opacity: 0.65, offset: 0.62 },
                { strokeDashoffset: "0", opacity: 0, offset: 0.75 },
                { strokeDashoffset: "0", opacity: 0 },
              ],
              frames
            )
          );
        });
        overlay.querySelectorAll<SVGCircleElement>(".mra-route-stop").forEach((stop, index) => {
          const reached = 0.27 + index * 0.045;
          animations.push(
            stop.animate(
              [
                { opacity: 0, transform: "scale(.65)" },
                { opacity: 0, transform: "scale(.65)", offset: reached, easing: ease },
                { opacity: 1, transform: "scale(1)", offset: reached + 0.12 },
                { opacity: 0.65, transform: "scale(1)", offset: 0.62 },
                { opacity: 0, transform: "scale(.9)", offset: 0.74 },
                { opacity: 0, transform: "scale(.9)" },
              ],
              frames
            )
          );
        });
        mark.querySelectorAll<SVGPathElement>(".mra-outline g path").forEach((path, index) => {
          const pathLen = path.getTotalLength();
          const startOffset = 0.12 + index * 0.022;
          path.style.strokeDasharray = String(pathLen);
          animations.push(
            path.animate(
              [
                { strokeDashoffset: String(pathLen), opacity: 0 },
                { strokeDashoffset: String(pathLen), opacity: 1, offset: startOffset, easing: ease },
                { strokeDashoffset: "0", opacity: 0.9, offset: startOffset + 0.19 },
                { strokeDashoffset: "0", opacity: 0, offset: 0.5 },
                { strokeDashoffset: "0", opacity: 0 },
              ],
              frames
            )
          );
        });
        const waypoint = overlay.querySelector(".mra-waypoint");
        const ring = overlay.querySelector(".mra-arrival-ring");
        const terrain = overlay.querySelector(".mra-terrain");
        const detail = message.querySelector(".mra-caption-detail");
        if (waypoint && ring && terrain && detail) {
          animations.push(
            terrain.animate(
              [
                { opacity: 0 },
                { opacity: 0.7, offset: 0.26 },
                { opacity: 0.7, offset: 0.62 },
                { opacity: 0, offset: 0.75 },
                { opacity: 0 },
              ],
              frames
            ),
            waypoint.animate(
              [
                { opacity: 0, scale: ".75" },
                { opacity: 0, scale: ".75", offset: 0.33, easing: ease },
                { opacity: 1, scale: "1", offset: 0.46 },
                { opacity: 1, scale: "1", offset: 0.64 },
                { opacity: 0, scale: "1.03", offset: 0.74 },
                { opacity: 0 },
              ],
              frames
            ),
            ring.animate(
              [
                { opacity: 0, scale: ".7" },
                { opacity: 0.8, scale: ".7", offset: 0.42, easing: ease },
                { opacity: 0, scale: "1.85", offset: 0.61 },
                { opacity: 0, scale: "1.85" },
              ],
              frames
            ),
            detail.animate(
              [
                { opacity: 0, transform: "translateY(5px)" },
                { opacity: 0, transform: "translateY(5px)", offset: 0.45, easing: ease },
                { opacity: 1, transform: "translateY(0)", offset: 0.55 },
                { opacity: 1, transform: "translateY(0)" },
              ],
              frames
            )
          );
        }
      } else if (word && esOscuro) {
        word.style.fill = "#F1F5F9";
      }

      activeAnimations = animations;
      overlay.style.visibility = "visible";
      mark.style.visibility = "visible";
      message.style.visibility = "visible";

      preference.addEventListener("change", finish, { once: true });
      window.addEventListener("resize", finish, { once: true });
      void animations[0].finished.then(finish, () => {});
    });

    return () => {
      cancelAnimationFrame(frameId);
      finish();
    };
  }, [id, kind, targetRef]);

  return (
    <>
      <div className="mra-status" role="status">
        {title}
      </div>
      {kind && (
        <div className={`mra-motion mra-motion--${kind}`} aria-hidden="true">
          <div className="mra-overlay" ref={layer}>
            {kind === "signup" && (
              <>
                <svg className="mra-route-map" viewBox="0 0 960 640" preserveAspectRatio="none">
                  <g className="mra-terrain">
                    <path d="M-25 163C34 156 77 96 133 80S238 84 258 114C273 138 258 154 218 156S143 153 107 185 41 228-19 222M-22 124C42 115 62 69 117 52 193 30 271 58 291 103 318 163 251 185 225 180S140 185 118 208 43 251-19 248M-6 87C61 67 75 25 137 18 220 8 310 51 323 102" />
                    <path d="M984 417C898 415 875 369 812 380S745 433 775 453C813 476 858 449 896 482S938 546 975 552M978 389C911 394 884 344 810 352S705 426 744 465C781 502 838 474 873 501 916 534 900 582 975 584M978 360C909 367 879 323 823 323 741 323 688 384 705 442" />
                  </g>
                  <path
                    className="mra-route mra-route--accent"
                    pathLength={1}
                    d="M-16 543C83 543 103 478 186 475S252 424 300 422C353 419 357 456 407 455C439 454 461 437 480 428"
                  />
                  <path
                    className="mra-route"
                    pathLength={1}
                    d="M978 126C871 126 823 201 755 197S698 158 636 163C590 168 571 202 526 203Q497 203 480 218"
                  />
                  <path
                    className="mra-route"
                    pathLength={1}
                    d="M-18 191C95 194 134 102 208 108S277 180 337 172C378 168 390 142 427 149S451 207 480 218"
                  />
                  <path
                    className="mra-route mra-route--accent"
                    pathLength={1}
                    d="M977 526C886 521 846 464 777 464S719 493 662 489C613 484 587 461 553 462"
                  />
                  <circle className="mra-route-stop" cx="480" cy="428" r="4" />
                  <circle className="mra-route-stop" cx="526" cy="203" r="3" />
                  <circle className="mra-route-stop" cx="427" cy="141" r="3" />
                  <circle className="mra-route-stop" cx="553" cy="462" r="4" />
                </svg>
                <svg className="mra-waypoint" viewBox="0 0 44 44">
                  <circle className="mra-arrival-ring" cx="22" cy="22" r="13" />
                  <circle className="mra-waypoint-face" cx="22" cy="22" r="12" />
                  <path className="mra-waypoint-needle" d="m26.5 17.5-2.6 6.4-6.4 2.6 2.6-6.4z" />
                </svg>
              </>
            )}
          </div>
          <div className="mra-flying" ref={flying}>
            <MotoRentLogo className="mra-filled" />
            <MotoRentLogo className="mra-outline" />
          </div>
          <div className="mra-caption" ref={caption}>
            {title}
            {kind === "signup" && (
              <span className="mra-caption-detail">Tu primera ruta empieza aquí.</span>
            )}
          </div>
        </div>
      )}
    </>
  );
}
