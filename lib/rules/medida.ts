import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface Point {
  x: number;
  y: number;
}

export interface MedidaTarget {
  len: number;
  /** The line to memorize: its middle and its direction in degrees. */
  shown: Point;
  shownDeg: number;
  /** Where the answer starts and which way it runs. */
  anchor: Point;
  answerDeg: number;
}

/** How long the player drew the line, in plane units. */
export interface MedidaAnswer {
  len: number;
}

export const MEDIDA_PARAMS: Record<Difficulty, { showMs: number; len: [number, number]; turn: [number, number]; half: number }> = {
  facil: { showMs: 2000, len: [50, 150], turn: [0, 0], half: 10 },
  dificil: { showMs: 900, len: [45, 165], turn: [60, 120], half: 15 },
};
/**
 * A miss counts as exact within 1.5% of the length, or 2 plane units (an end cap's width)
 * on short lines, where a couple of pixels would otherwise be a big share.
 */
export const medidaGrace = (len: number) => Math.max(1.5, (2 / len) * 100);
/** The longest line the answer guide allows. */
export const MAX_LEN = 180;
export const MIN_LEN = 6;

export const dir = (deg: number): Point => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
const pick = (rng: Rng, [lo, hi]: [number, number]) => lo + rng() * (hi - lo);

export const medidaRules: Rules<MedidaTarget, MedidaAnswer> = {
  makeTarget(rng, difficulty) {
    const { len: range, turn } = MEDIDA_PARAMS[difficulty];
    const len = pick(rng, range);
    const shownDeg = rng() * 180;
    const d = dir(shownDeg);
    // The line to memorize sits somewhere on the plane, never where the answer starts.
    let shown = { x: 0, y: 0 };
    for (let i = 0; i < 100; i++) {
      const c = { x: pick(rng, [-50, 50]), y: pick(rng, [-50, 50]) };
      const ends = [c.x + (d.x * len) / 2, c.x - (d.x * len) / 2, c.y + (d.y * len) / 2, c.y - (d.y * len) / 2];
      if (ends.every((v) => Math.abs(v) <= 88)) {
        shown = c;
        break;
      }
    }
    // Hard mode turns the answer 60 to 120 degrees, either way.
    const sign = rng() < 0.5 ? -1 : 1;
    const answerDeg = shownDeg + sign * pick(rng, turn);
    const a = dir(answerDeg);
    // The answer runs from one side of the plane towards the other, nudged off the middle line.
    const off = pick(rng, [-14, 14]);
    const anchor = { x: -a.x * 88 - a.y * off, y: -a.y * 88 + a.x * off };
    return { len, shown, shownDeg, anchor, answerDeg };
  },
  score: (target, answer, difficulty) =>
    closeness(Math.log(answer.len / target.len) * 100, MEDIDA_PARAMS[difficulty].half, medidaGrace(target.len)),
  parse(raw) {
    const len = num(field(raw, "len"), MIN_LEN, MAX_LEN);
    return len === null ? null : { len };
  },
};
