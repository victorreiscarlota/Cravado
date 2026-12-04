import type { CSSProperties } from "react";
import type { GameSlug } from "@/lib/games";

// Simple line drawings, one per game. They inherit `currentColor`.
// Their parts carry class names so a hover can play a tiny version of the
// game (see "Glyph animations" in globals.css): the wave travels, the colour
// circles swap, the hand sweeps, the dots flash, the bars bounce, the hourglass turns,
// the arc draws, the ruler stretches, the ball rolls and the weight is let down.

const DOTS: [number, number][] = [
  [22, 30], [38, 22], [54, 34], [70, 24], [30, 48], [46, 52],
  [62, 46], [78, 44], [24, 66], [40, 72], [58, 66], [74, 70],
];

const BARS: [number, number][] = [
  [18, 40],
  [36, 54],
  [54, 28],
  [72, 54],
  [90, 40],
];

const i = (n: number) => ({ "--i": n }) as CSSProperties;

export function GameGlyph({ slug, size = 96, className = "" }: { slug: GameSlug; size?: number; className?: string }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 100 100",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className: `glyph glyph-${slug} ${className}`,
  };

  switch (slug) {
    case "tom":
      return (
        <svg {...common}>
          <path className="gl-wave" d="M8 50c7-26 14-26 21 0s14 26 21 0 14-26 21 0 14 26 21 0" />
        </svg>
      );
    case "cor":
      return (
        <svg {...common} strokeWidth={4}>
          <circle className="gl-c gl-c1" cx="38" cy="40" r="22" fill="currentColor" fillOpacity="0.9" stroke="none" />
          <circle className="gl-c gl-c2" cx="62" cy="40" r="22" />
          <circle className="gl-c gl-c3" cx="50" cy="62" r="22" />
        </svg>
      );
    case "angulo":
      return (
        <svg {...common}>
          <circle cx="50" cy="50" r="38" />
          <path className="gl-hand" d="M50 50 76 26" />
          <circle cx="50" cy="50" r="4" fill="currentColor" />
        </svg>
      );
    case "quantos":
      return (
        <svg {...common} stroke="none">
          {DOTS.map(([x, y], n) => (
            <circle key={`${x}-${y}`} className="gl-dot" style={i(n)} cx={x} cy={y} r={3.2} fill="currentColor" />
          ))}
        </svg>
      );
    case "ritmo":
      return (
        <svg {...common}>
          {BARS.map(([x, top], n) => (
            <path key={x} className="gl-bar" style={i(n)} d={`M${x} 70V${top}`} />
          ))}
        </svg>
      );
    case "tempo":
      return (
        <svg {...common}>
          <g className="gl-glass">
            <path d="M26 12h48M26 88h48M32 12c0 22 36 24 36 38S32 66 32 88M68 12c0 22-36 24-36 38s36 16 36 38" />
            <path className="gl-sand" d="M40 82h20L50 70Z" fill="currentColor" stroke="none" />
          </g>
        </svg>
      );
    case "centro":
      return (
        <svg {...common}>
          <path className="gl-arc" d="M20 69.6A34 34 0 0 1 69 28.6" />
          <path className="gl-center" d="M46 58h12M52 52v12" strokeWidth={4} />
        </svg>
      );
    case "medida":
      return (
        <svg {...common}>
          <g className="gl-span">
            <path d="M14 50h72M14 36v28M86 36v28" />
            <path d="M32 50v-8M50 50v-12M68 50v-8" strokeWidth={4} />
          </g>
        </svg>
      );
    case "chegada":
      return (
        <svg {...common}>
          <path d="M10 70h80" strokeWidth={4} strokeDasharray="2 9" />
          <path d="M80 24v62" />
          <circle className="gl-ball" cx="28" cy="52" r="11" fill="currentColor" stroke="none" />
        </svg>
      );
    case "raro":
      // A lead weight let down on a marked line below the surface
      return (
        <svg {...common}>
          <path d="M14 24h72" strokeWidth={4} />
          <path d="M50 16v44" strokeWidth={4} />
          <path d="M40 34h10M44 46h6" strokeWidth={3} />
          <path className="gl-pearl" d="M45 60h10l5 16q0 8-10 8q-10 0-10-8z" fill="currentColor" stroke="none" />
        </svg>
      );
  }
}
