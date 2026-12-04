import type { CSSProperties } from "react";
import type { GameSlug } from "@/lib/games";
import { mulberry32 } from "@/lib/daily";

// Small pictures of each game for the home cards. They draw with the card's
// game colour (--g) and the theme's ink, so they work in every theme. Each one
// plays a short animation of its game when the card is hovered (or, on phones,
// while it's on screen): see "Card previews" in globals.css.

const W = 320;
const H = 200;

// Rounded so the server and the browser print identical attributes.
const r2 = (n: number) => Math.round(n * 100) / 100;
const vars = (v: Record<string, string | number>) => v as CSSProperties;

function wave(cycles: number, amp: number, phase: number) {
  const pts: string[] = [];
  const x0 = 20;
  const x1 = W - 20;
  for (let i = 0; i <= 160; i++) {
    const t = i / 160;
    const env = Math.sin(Math.PI * t) ** 1.4;
    const y = H / 2 - Math.sin(2 * Math.PI * cycles * t + phase) * amp * env;
    pts.push(`${(x0 + (x1 - x0) * t).toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
}

const WAVE_MAIN = wave(3.5, 54, 0);
const WAVE_MID = wave(3.5, 40, 0.7);
const WAVE_BACK = wave(3.5, 26, 1.4);
const WAVE_FILL = `${WAVE_MAIN} L${W - 20} ${H / 2} L20 ${H / 2} Z`;

// Paint chips stepping through hue, fanned out from one pivot. The game's own colour sits in front.
const CHIPS = [
  { color: "#4f8fb0", angle: -26 },
  { color: "#7fa877", angle: -13 },
  { color: "#d9b24a", angle: 13 },
  { color: "#c7577f", angle: 26 },
  { color: "var(--g)", angle: 0 },
];

// Dots for Quantos, placed once with a fixed seed and a minimum spacing.
const DOTS: [number, number][] = (() => {
  const rng = mulberry32(20261130);
  const out: [number, number][] = [];
  let guard = 0;
  while (out.length < 46 && guard++ < 4000) {
    const x = 98 + rng() * 124;
    const y = 30 + rng() * 140;
    if (out.every(([a, b]) => (a - x) ** 2 + (b - y) ** 2 > 13 ** 2)) out.push([r2(x), r2(y)]);
  }
  return out;
})();

// A short phrase for Ritmo: position on an 8-step bar and pitch step.
const NOTES: [number, number][] = [
  [0, 2],
  [1.5, 3],
  [2, 1],
  [3.5, 4],
  [5, 2],
  [6, 3],
];

/** One pass of the Ritmo playhead, in seconds. */
const SWEEP = 2;

function polar(deg: number, r: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: r2(160 + Math.cos(a) * r), y: r2(100 + Math.sin(a) * r) };
}

export function GamePreview({ slug }: { slug: GameSlug }) {
  const common = {
    viewBox: `0 0 ${W} ${H}`,
    className: `preview-art pv-${slug}`,
    "aria-hidden": true,
    preserveAspectRatio: "xMidYMid meet",
  } as const;

  switch (slug) {
    case "tom":
      return (
        <svg {...common}>
          <line x1="20" x2={W - 20} y1={H / 2} y2={H / 2} className="pv-hair" />
          <path d={WAVE_FILL} className="pv-wash pv-wave pv-wave-1" />
          <path d={WAVE_BACK} className="pv-line pv-faint pv-wave pv-wave-3" />
          <path d={WAVE_MID} className="pv-line pv-soft pv-wave pv-wave-2" />
          <path d={WAVE_MAIN} className="pv-line pv-wave pv-wave-1" />
        </svg>
      );

    case "cor":
      return (
        <svg {...common}>
          {CHIPS.map(({ color, angle }, i) => (
            <g key={angle} className={`pv-chip-g ${angle === 0 ? "is-front" : ""}`} style={vars({ "--a": `${angle}deg`, "--i": i })}>
              <rect x="124" y="28" width="72" height="128" rx="8" className="pv-chip" />
              <rect x="130" y="34" width="60" height="84" rx="4" style={{ fill: color }} />
              <line x1="134" x2="170" y1="132" y2="132" className="pv-hair" />
              <line x1="134" x2="156" y1="142" y2="142" className="pv-hair" />
            </g>
          ))}
        </svg>
      );

    case "angulo": {
      const target = 128;
      const guess = 150;
      const a = polar(target, 70);
      const b = polar(guess, 70);
      return (
        <svg {...common}>
          <circle cx="160" cy="100" r="84" className="pv-face" />
          {Array.from({ length: 12 }, (_, i) => {
            const major = i % 3 === 0;
            const p = polar(i * 30, 76);
            const q = polar(i * 30, major ? 64 : 70);
            return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={major ? "pv-tick-major" : "pv-tick"} />;
          })}
          <path d={`M160 100 L${a.x} ${a.y} A70 70 0 0 1 ${b.x} ${b.y} Z`} className="pv-wash-strong pv-wedge" />
          <line x1="160" y1="100" x2="160" y2="30" className="pv-hand-ink pv-hand-rot" style={vars({ "--deg": `${target}deg` })} />
          <line
            x1="160"
            y1="100"
            x2="160"
            y2="30"
            className="pv-hand pv-hand-rot pv-hand-guess"
            style={vars({ "--deg": `${guess}deg`, "--to": `${target}deg` })}
          />
          <circle cx="160" cy="100" r="5" className="pv-pin" />
        </svg>
      );
    }

    case "quantos":
      return (
        <svg {...common}>
          <rect x="88" y="20" width="144" height="160" rx="10" className="pv-face" />
          {DOTS.map(([x, y], i) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" className="pv-dot" style={vars({ "--i": i })} />
          ))}
        </svg>
      );

    case "ritmo": {
      const x0 = 40;
      const x1 = 280;
      const step = (x1 - x0) / 8;
      const base = 160;
      return (
        <svg {...common} style={vars({ "--sweep": `${SWEEP}s`, "--span": `${x1 - x0}px` })}>
          <line x1={x0} x2={x1} y1={base} y2={base} className="pv-hair-strong" />
          {Array.from({ length: 9 }, (_, i) => (
            <line
              key={i}
              x1={x0 + i * step}
              x2={x0 + i * step}
              y1={base}
              y2={base + (i % 2 === 0 ? 10 : 5)}
              className={i % 2 === 0 ? "pv-tick-major" : "pv-tick"}
            />
          ))}
          {NOTES.map(([pos, pitch]) => {
            const x = x0 + pos * step;
            const y = base - 28 - pitch * 18;
            return (
              <g key={pos} className="pv-note-g" style={vars({ "--d": `${r2((pos / 8) * SWEEP)}s` })}>
                <line x1={x} x2={x} y1={y} y2={base} className="pv-stem" />
                <circle cx={x} cy={y} r="8" className="pv-note" />
              </g>
            );
          })}
          <line
            x1={x0}
            x2={x0}
            y1="24"
            y2={base}
            className="pv-playhead"
            style={vars({ "--x": `${r2(4.2 * step)}px` })}
          />
        </svg>
      );
    }

    case "tempo": {
      const x0 = 40;
      const x1 = 280;
      const sec = (x1 - x0) / 8;
      const base = 156;
      const target = 5.4 * sec;
      const guess = 4.3 * sec;
      return (
        <svg {...common}>
          <rect x={x0} y="62" width={target} height="20" rx="6" className="pv-bar-ink" />
          <rect
            x={x0}
            y="98"
            width={target}
            height="20"
            rx="6"
            className="pv-bar pv-bar-guess"
            style={vars({ "--s": r2(guess / target) })}
          />
          <line x1={x0 + target} x2={x0 + target} y1="50" y2={base} className="pv-target-line" />
          <line x1={x0} x2={x1} y1={base} y2={base} className="pv-hair-strong" />
          {Array.from({ length: 17 }, (_, i) => (
            <line
              key={i}
              x1={x0 + (i * sec) / 2}
              x2={x0 + (i * sec) / 2}
              y1={base}
              y2={base + (i % 2 === 0 ? 10 : 5)}
              className={i % 2 === 0 ? "pv-tick-major" : "pv-tick"}
            />
          ))}
        </svg>
      );
    }
    case "centro": {
      // An arc of a circle, the rest of it dashed, and a guess that slides onto the centre.
      const c = { x: 166, y: 104 };
      const rad = 72;
      const pt = (deg: number) => {
        const a = (deg * Math.PI) / 180;
        return { x: r2(c.x + Math.sin(a) * rad), y: r2(c.y - Math.cos(a) * rad) };
      };
      const a = pt(225);
      const b = pt(25);
      return (
        <svg {...common}>
          <circle cx={c.x} cy={c.y} r={rad} className="pv-ghost" />
          <path d={`M${a.x} ${a.y} A${rad} ${rad} 0 0 1 ${b.x} ${b.y}`} className="pv-arc" />
          <circle cx={c.x} cy={c.y} r="4" className="pv-pin" />
          <g className="pv-cross" style={vars({ "--dx": "-22px", "--dy": "18px" })}>
            <line x1={c.x - 22} x2={c.x + 22} y1={c.y} y2={c.y} />
            <line x1={c.x} x2={c.x} y1={c.y - 22} y2={c.y + 22} />
            <circle cx={c.x} cy={c.y} r="9" />
          </g>
        </svg>
      );
    }

    case "medida": {
      // The line to match, and yours stretching to the same length.
      const x0 = 60;
      const len = 200;
      const span = (y: number) => (
        <>
          <line x1={x0} x2={x0 + len} y1={y} y2={y} vectorEffect="non-scaling-stroke" />
          <line x1={x0} x2={x0} y1={y - 12} y2={y + 12} vectorEffect="non-scaling-stroke" />
          <line x1={x0 + len} x2={x0 + len} y1={y - 12} y2={y + 12} vectorEffect="non-scaling-stroke" />
        </>
      );
      return (
        <svg {...common}>
          <g className="pv-span pv-span-ink">{span(76)}</g>
          <g className="pv-span pv-span-g pv-span-grow" style={vars({ "--s": 0.72 })}>
            {span(124)}
          </g>
          <line x1={x0 + len} x2={x0 + len} y1="52" y2="148" className="pv-target-line" />
        </svg>
      );
    }

    case "chegada": {
      // A ball rolling into a covered stretch of lane, towards the finish line.
      const lane = 112;
      const cover = 186;
      const finish = 266;
      return (
        <svg {...common}>
          <defs>
            <pattern id="pv-hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="10" height="10" className="pv-cover-bg" />
              <line x1="0" x2="0" y1="0" y2="10" className="pv-hatch" />
            </pattern>
          </defs>
          <line x1="40" x2={W - 30} y1={lane} y2={lane} className="pv-lane" />
          <line x1="40" x2="40" y1={lane - 22} y2={lane + 22} className="pv-tick-major" />
          <circle cx="64" cy={lane} r="13" className="pv-ball" style={vars({ "--run": `${finish - 64}px` })} />
          <rect x={cover} y={lane - 46} width={W - 30 - cover} height="92" rx="10" className="pv-cover" />
          <line x1={finish} x2={finish} y1={lane - 54} y2={lane + 54} className="pv-finish" />
        </svg>
      );
    }

    case "raro": {
      // A sounding chart, small: depth bands, a marked line, the weight let down on hover.
      const top = 44;
      const band = 32;
      const depth = top + 3 * band + 12;
      return (
        <svg {...common}>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x="28" y={top + i * band} width={W - 56} height={band} className={`pv-band-${i}`} />
          ))}
          {[1, 2, 3].map((i) => (
            <line key={i} x1="28" x2={W - 28} y1={top + i * band} y2={top + i * band} className="pv-chart-rule" />
          ))}
          <line x1="28" x2={W - 28} y1={top} y2={top} className="pv-chart-surface" />
          <line x1="196" x2="196" y1={top - 16} y2={depth} className="pv-chart-line" />
          <g className="pv-sink" style={vars({ "--from": `${top - depth}px` })}>
            <path d={`M193 ${depth} h6 l5 16 q0 7 -8 7 q-8 0 -8 -7 z`} className="pv-lead" />
          </g>
        </svg>
      );
    }
  }
}
