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
/** ΔE (CIEDE2000) at which a round is worth 5 points. */
export const COR_HALF: Record<Difficulty, number> = { facil: 14, dificil: 16 };
/** One ΔE is about the smallest colour difference an eye can see: closer counts as exact. */
export const COR_GRACE = 1;

type Lab = [number, number, number];

// HSL → sRGB → CIELAB, then CIEDE2000: the colour difference made to track what the eye sees.
function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function toLab(color: Hsl): Lab {
  const [r, g, b] = hslToRgb(color).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/**
 * CIEDE2000 (Sharma, Wu & Dalal's formulation). Plain distance in CIELAB (CIE76) swells in
 * saturated colours, so a blue looked further off than an equally good grey; this evens it out.
 */
export function ciede2000([L1, a1, b1]: Lab, [L2, a2, b2]: Lab): number {
  const rad = Math.PI / 180;
  const p7 = (c: number) => c ** 7 / (c ** 7 + 25 ** 7);
  const G = 0.5 * (1 - Math.sqrt(p7((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2)));
  const a1p = (1 + G) * a1;
  const a2p = (1 + G) * a2;
  const C1 = Math.hypot(a1p, b1);
  const C2 = Math.hypot(a2p, b2);
  const hue = (b: number, a: number) => (b === 0 && a === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1 = hue(b1, a1p);
  const h2 = hue(b2, a2p);
  const chromatic = C1 * C2 !== 0;

  let dh = chromatic ? h2 - h1 : 0;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dL = L2 - L1;
  const dC = C2 - C1;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin((dh / 2) * rad);

  const L = (L1 + L2) / 2;
  const C = (C1 + C2) / 2;
  let h = h1 + h2;
  if (chromatic) {
    if (Math.abs(h1 - h2) > 180) h += h < 360 ? 360 : -360;
    h /= 2;
  }
  const T =
    1 -
    0.17 * Math.cos((h - 30) * rad) +
    0.24 * Math.cos(2 * h * rad) +
    0.32 * Math.cos((3 * h + 6) * rad) -
    0.2 * Math.cos((4 * h - 63) * rad);
  const sL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2);
  const sC = 1 + 0.045 * C;
  const sH = 1 + 0.015 * C * T;
  const rT = -Math.sin(2 * 30 * Math.exp(-(((h - 275) / 25) ** 2)) * rad) * 2 * Math.sqrt(p7(C));
  return Math.sqrt((dL / sL) ** 2 + (dC / sC) ** 2 + (dH / sH) ** 2 + rT * (dC / sC) * (dH / sH));
}

/** How different two colours look: ΔE in CIEDE2000, where about 1 is the smallest visible step. */
export function deltaE(a: Hsl, b: Hsl) {
  return ciede2000(toLab(a), toLab(b));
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
  score: (target, answer, difficulty) => closeness(deltaE(target, answer), COR_HALF[difficulty], COR_GRACE),
  parse(raw) {
    const h = num(field(raw, "h"), 0, 360);
    const s = num(field(raw, "s"), 0, 100);
    const l = num(field(raw, "l"), 0, 100);
    return h === null || s === null || l === null ? null : { h, s, l };
  },
};
