"use client";

import { useEffect, useRef } from "react";
import { fmt0 } from "@/lib/format";
import type { RaroMatch, RaroSet } from "@/lib/rules/raro";

// Raro's sounding chart. Rarity is depth: the answer is a lead weight on a marked line,
// let down through the five ocean zones, drawn the way a nautical chart draws a sounding.
// Common answers barely get wet; only the rarest reach the floor. One motion, then still.

/** The deepest point: about the bottom of the Mariana Trench. */
export const MAX_METERS = 11000;
/** How long the weight takes to reach its depth, in milliseconds: longer the deeper. */
export const sinkMs = (share: number) => Math.round(500 + 1900 * share);
/** Depth for a share of the set (0 most common, 1 rarest), squared so only the rarest reach the trenches. */
export const metersFor = (f: number) => Math.round((MAX_METERS * f * f) / 10) * 10;

export const ZONES = [
  { from: 0, name: "Zona iluminada" },
  { from: 200, name: "Zona crepuscular" },
  { from: 1000, name: "Zona da meia-noite" },
  { from: 4000, name: "Zona abissal" },
  { from: 6000, name: "Zona hadal" },
];
export const zoneAt = (meters: number) => ZONES.filter((z) => meters >= z.from).at(-1)!.name;

// Chart geometry, in viewBox units. Each zone gets one equal band, like a chart's depth tints.
const W = 320;
const H = 280;
const SURFACE = 36;
const FLOOR = 256;
const BAND = (FLOOR - SURFACE) / ZONES.length;
const LINE_X = 176;

/** Share of the way down the chart (0 surface, 1 floor) for a depth in metres. */
export function shareOfMeters(m: number) {
  const i = Math.max(0, ZONES.findLastIndex((z) => m >= z.from));
  const to = ZONES[i + 1]?.from ?? MAX_METERS;
  return Math.min(1, (i + (m - ZONES[i].from) / (to - ZONES[i].from)) / ZONES.length);
}

/** Depth in metres at a share of the way down the chart (clamped to the chart). */
export function metersAtShare(share: number) {
  const s = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
  const i = Math.min(ZONES.length - 1, Math.floor(s * ZONES.length));
  const to = ZONES[i + 1]?.from ?? MAX_METERS;
  return ZONES[i].from + (s * ZONES.length - i) * (to - ZONES[i].from);
}

const yAt = (share: number) => SURFACE + share * (FLOOR - SURFACE);
const pct = (y: number) => `${(y / H) * 100}%`;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const metres = (m: number) => `${fmt0(Math.round(m / 10) * 10)} m`;

// Marks on the line: a small one every 8 units, a long one at each zone
const TICKS = Array.from({ length: Math.floor((FLOOR - SURFACE) / 8) }, (_, k) => SURFACE + 8 * (k + 1));

/**
 * The result: the weight is let down to the answer's depth while the metres count, then
 * the answer is written beside it like a sounding. A miss stays on the surface. The most
 * common and the rarest answers mark the surface and the floor (when the set is known).
 */
export function Sounding({ set, hit, none = "Ficou na superfície" }: { set: RaroSet | null; hit: RaroMatch | null; none?: string }) {
  const meters = hit ? metersFor(hit.depth) : 0;
  const target = shareOfMeters(meters);
  const stage = useRef<HTMLDivElement>(null);
  const lead = useRef<SVGGElement>(null);
  const paid = useRef<SVGRectElement>(null);
  const tag = useRef<HTMLParagraphElement>(null);
  const readout = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const place = (share: number) => {
      const y = yAt(share);
      lead.current?.setAttribute("transform", `translate(${LINE_X} ${y.toFixed(2)})`);
      paid.current?.setAttribute("height", Math.max(0, y - SURFACE + 8).toFixed(2));
      if (tag.current) {
        // Beside the weight, but never past the chart's edge: deep answers sit on the floor
        const half = tag.current.offsetHeight / 2;
        const mid = Math.min(Math.max((y / H) * el.clientHeight, half + 4), el.clientHeight - half - 4);
        tag.current.style.transform = `translateY(${mid.toFixed(1)}px) translateY(-50%)`;
      }
      if (readout.current) readout.current.textContent = metres(metersAtShare(share));
    };
    const settle = () => {
      place(target);
      if (readout.current) readout.current.textContent = metres(meters);
      el.setAttribute("data-settled", "");
    };
    place(0);
    if (!hit || target === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      settle();
      return;
    }
    const duration = sinkMs(target);
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      // A frame's timestamp can come from just before `start`: never let progress go below 0
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      place(target * easeOut(t));
      if (t < 1) raf = requestAnimationFrame(step);
      else settle();
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [hit, target, meters]);

  // Not where the answer itself is written
  const common = set?.entries[0];
  const rarest = set?.entries.at(-1);
  const showTop = common && (!hit || hit.depth > 0);
  const showFloor = rarest && (!hit || hit.depth < 1);
  return (
    <figure className="sounding" data-miss={hit ? undefined : ""}>
      <div className="sounding-stage" ref={stage}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <defs>
            <pattern id="sounding-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="6" className="sounding-hatch" />
            </pattern>
            <clipPath id="sounding-paid">
              <rect ref={paid} x={LINE_X - 12} y={SURFACE - 8} width="24" height="0" />
            </clipPath>
          </defs>

          {/* The zones, one tint deeper each */}
          {ZONES.map((z, i) => (
            <rect key={z.from} x="0" y={SURFACE + i * BAND} width={W} height={BAND} className={`sounding-band sounding-band-${i}`} />
          ))}
          {ZONES.slice(1).map((z, i) => (
            <line key={z.from} x1="0" x2={W} y1={SURFACE + (i + 1) * BAND} y2={SURFACE + (i + 1) * BAND} className="sounding-rule" />
          ))}
          <line x1="0" x2={W} y1={SURFACE} y2={SURFACE} className="sounding-surface" />
          <rect x="0" y={FLOOR} width={W} height={H - FLOOR} fill="url(#sounding-hatch)" />
          <path d={`M0 ${FLOOR} L48 ${FLOOR - 3} L104 ${FLOOR + 2} L160 ${FLOOR - 2} L224 ${FLOOR + 3} L276 ${FLOOR - 1} L${W} ${FLOOR + 1}`} className="sounding-floor" />

          {/* The boom it hangs from, and the line paid out as it sinks */}
          <path d={`M${LINE_X - 12} ${SURFACE - 16} H${LINE_X + 4} M${LINE_X} ${SURFACE - 16} V${SURFACE - 8}`} className="sounding-boom" />
          <g clipPath="url(#sounding-paid)">
            <line x1={LINE_X} x2={LINE_X} y1={SURFACE - 8} y2={FLOOR} className="sounding-line" />
            {TICKS.map((y) => {
              const zone = Math.abs(((y - SURFACE) / BAND) % 1) < 0.01;
              return <line key={y} x1={LINE_X - (zone ? 8 : 4)} x2={LINE_X} y1={y} y2={y} className="sounding-tick" />;
            })}
          </g>

          {/* The weight: a lead sinker in the game's colour */}
          <g ref={lead} transform={`translate(${LINE_X} ${SURFACE})`}>
            <circle cx="0" cy="-10" r="2" className="sounding-eye" />
            <path d="M-3 -8 H3 L6 5 Q6 9 0 9 Q-6 9 -6 5 Z" className="sounding-lead" />
          </g>
        </svg>

        {/* Text over the chart is real text, so it grows with the page's text size */}
        <div className="sounding-labels" aria-hidden>
          {ZONES.map((z, i) => (
            <span key={z.from} className="sounding-zone" style={{ top: pct(SURFACE + i * BAND) }}>
              <span className="num">{metres(z.from)}</span> {z.name.replace("Zona ", "").replace("da ", "")}
            </span>
          ))}
          {showTop && (
            <span className="sounding-ref" style={{ top: pct(SURFACE) }}>
              {common.name}
            </span>
          )}
          {showFloor && (
            <span className="sounding-ref sounding-ref-floor" style={{ top: pct(FLOOR) }}>
              <span className="num">{metres(MAX_METERS)}</span> {rarest.name}
            </span>
          )}
        </div>
        <p className="sounding-tag" ref={tag} style={{ left: `${((LINE_X + 14) / W) * 100}%` }}>
          <span className="sounding-tag-name">{hit ? hit.name : none}</span>
          {hit && (
            <span className="sounding-tag-depth num" ref={readout}>
              0 m
            </span>
          )}
          {hit && <span className="sounding-tag-zone">{zoneAt(meters)}</span>}
        </p>
      </div>
    </figure>
  );
}
