import { useEffect, useMemo, useRef } from "react";

type RevealMode = "chars" | "words";
type RevealTag = "h2" | "h3" | "p" | "span";

interface RevealEntry {
  el: HTMLElement;
  units: HTMLElement[];
  mode: RevealMode;
}

const entries = new Set<RevealEntry>();
let rafId: number | null = null;
let listenersBound = false;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function renderAllEntries() {
  rafId = null;
  const reduced =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const viewportHeight = typeof window !== "undefined" ? window.innerHeight || 1 : 1;

  for (const entry of entries) {
    const { el, units, mode } = entry;
    const total = units.length;
    if (total === 0) continue;

    if (reduced) {
      for (let i = 0; i < total; i += 1) {
        units[i].style.opacity = "1";
        units[i].style.transform = "none";
      }
      continue;
    }

    const rect = el.getBoundingClientRect();
    const start = viewportHeight * 0.92;
    const travel = Math.min(
      viewportHeight * 0.63,
      Math.max(145, rect.height * 0.68 + 110)
    );
    const progress = clamp((start - rect.top) / travel, 0, 1);

    const minOpacity = mode === "chars" ? 0.33 : 0.54;
    const maxShift = mode === "chars" ? 8 : 4;
    const denom = Math.max(1, total - 1);

    for (let index = 0; index < total; index += 1) {
      const offset = (0.79 * index) / denom;
      const t = clamp((progress - offset) / 0.21, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const opacity = minOpacity + (1 - minOpacity) * ease;
      const shift = maxShift * (1 - ease);
      units[index].style.opacity = opacity.toFixed(3);
      units[index].style.transform = `translate3d(0, ${shift.toFixed(2)}px, 0)`;
    }
  }
}

function scheduleUpdate() {
  if (rafId !== null) return;
  rafId = window.requestAnimationFrame(renderAllEntries);
}

function bindGlobalListeners() {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
  window.addEventListener("resize", scheduleUpdate, { passive: true });
}

function unbindGlobalListenersIfEmpty() {
  if (!listenersBound || entries.size > 0 || typeof window === "undefined") return;
  listenersBound = false;
  window.removeEventListener("scroll", scheduleUpdate);
  window.removeEventListener("resize", scheduleUpdate);
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
}

interface Props {
  as?: RevealTag;
  mode: RevealMode;
  text: string;
  className?: string;
}

export function ScrollRevealText({ as = "h2", mode, text, className }: Props) {
  const containerRef = useRef<HTMLElement | null>(null);

  // Partimos preservando espacios para que los saltos de línea ocurran solo entre palabras
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const units = Array.from(el.querySelectorAll<HTMLElement>("[data-sr-unit]"));
    const entry: RevealEntry = { el, units, mode };
    entries.add(entry);
    bindGlobalListeners();
    scheduleUpdate();

    const mql =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    mql?.addEventListener("change", scheduleUpdate);

    return () => {
      entries.delete(entry);
      mql?.removeEventListener("change", scheduleUpdate);
      unbindGlobalListenersIfEmpty();
    };
  }, [mode, text]);

  const Tag = as;

  return (
    <Tag
      ref={containerRef as never}
      className={className ? `sr-reveal-block ${className}` : "sr-reveal-block"}
    >
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {mode === "chars"
          ? tokens.map((token, tokenIdx) => {
              if (/^\s+$/.test(token)) {
                return <span key={`sp-${tokenIdx}`}>{token}</span>;
              }
              return (
                <span key={`w-${tokenIdx}`} className="sr-word">
                  {Array.from(token).map((char, charIdx) => (
                    <span
                      key={`c-${tokenIdx}-${charIdx}`}
                      className="sr-unit"
                      data-sr-unit=""
                    >
                      {char}
                    </span>
                  ))}
                </span>
              );
            })
          : tokens.map((token, tokenIdx) => {
              if (/^\s+$/.test(token)) {
                return <span key={`sp-${tokenIdx}`}>{token}</span>;
              }
              return (
                <span key={`w-${tokenIdx}`} className="sr-unit" data-sr-unit="">
                  {token}
                </span>
              );
            })}
      </span>
    </Tag>
  );
}
