import type { Difficulty } from "@/lib/config";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface QuantosTarget {
  n: number;
  dots: [number, number][];
}

/** How many dots the player said they saw. */
export interface QuantosAnswer {
  n: number;
}

export const QUANTOS_PARAMS: Record<Difficulty, { showMs: number; min: number; max: number; half: number }> = {
  facil: { showMs: 1800, min: 8, max: 80, half: 0.3 },
  dificil: { showMs: 850, min: 30, max: 400, half: 0.38 },
};
/** Within about 3% the eye can't tell two quantities apart: it counts as exact. */
export const QUANTOS_GRACE = 0.03;
export const INPUT_MAX = 600;
/** The largest number the answer box accepts. */
export const TYPED_MAX = INPUT_MAX * 10;

export const quantosRules: Rules<QuantosTarget, QuantosAnswer> = {
  makeTarget(rng, difficulty) {
    const { min, max } = QUANTOS_PARAMS[difficulty];
    const n = Math.round(min * Math.pow(max / min, rng()));
    // Scatter dots inside a 100×100 box, keeping them from touching.
    const minDist = Math.min(9, 0.72 * Math.sqrt(8100 / n));
    const dots: [number, number][] = [];
    let tries = 0;
    while (dots.length < n) {
      const x = 5 + rng() * 90;
      const y = 5 + rng() * 90;
      tries++;
      if (tries < 20000 && dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < minDist)) continue;
      dots.push([x, y]);
    }
    return { n, dots };
  },
  score: (target, answer, difficulty) =>
    closeness(Math.log(answer.n / target.n), QUANTOS_PARAMS[difficulty].half, QUANTOS_GRACE),
  parse(raw) {
    const n = num(field(raw, "n"), 1, TYPED_MAX);
    return n === null || !Number.isInteger(n) ? null : { n };
  },
};
