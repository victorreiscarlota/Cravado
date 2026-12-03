import type { Difficulty } from "@/lib/config";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export interface CorTarget extends Hsl {
  start: Hsl;
}

/** The colour the player mixed. */
export type CorAnswer = Hsl;

export const SHOW_MS: Record<Difficulty, number> = { facil: 4000, dificil: 2000 };

// HSL → sRGB → CIELAB, then CIE76 ΔE: a simple, perceptual-enough color distance.
function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function toLab(color: Hsl): [number, number, number] {
  const [r, g, b] = hslToRgb(color).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

export function deltaE(a: Hsl, b: Hsl) {
  const [l1, a1, b1] = toLab(a);
  const [l2, a2, b2] = toLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

export const corRules: Rules<CorTarget, CorAnswer> = {
  makeTarget(rng, difficulty) {
    const h = rng() * 360;
    const s = 40 + rng() * 50;
    const l = 35 + rng() * 35;
    const startS = 25 + rng() * 60;
    return {
      h,
      s,
      l,
      // Sliders start somewhere clearly different from the answer.
      // Easy mode locks saturation to the right value, leaving two controls.
      start: { h: (h + 90 + rng() * 180) % 360, s: difficulty === "facil" ? s : startS, l: 28 + rng() * 48 },
    };
  },
  score: (target, answer) => closeness(deltaE(target, answer), 18),
  parse(raw) {
    const h = num(field(raw, "h"), 0, 360);
    const s = num(field(raw, "s"), 0, 100);
    const l = num(field(raw, "l"), 0, 100);
    return h === null || s === null || l === null ? null : { h, s, l };
  },
};
