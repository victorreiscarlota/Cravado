import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface ChegadaTarget {
  /** How long the ball is in sight, then how long it travels behind the cover. */
  visibleMs: number;
  hiddenMs: number;
  /** Right to left instead of left to right. */
  reverse: boolean;
}

/** Milliseconds from the ball's arrival to the tap: negative is early. */
export interface ChegadaAnswer {
  delta: number;
}

export const CHEGADA_PARAMS: Record<
  Difficulty,
  { visible: [number, number]; hidden: [number, number]; reverse: number; half: number }
> = {
  facil: { visible: [1600, 2400], hidden: [500, 1100], reverse: 0, half: 18 },
  dificil: { visible: [700, 1200], hidden: [1100, 2400], reverse: 0.4, half: 16 },
};
/** A miss within 3% of the hidden stretch (30 ms in a 1-second one) counts as exact. */
export const CHEGADA_GRACE = 3;

/** Earliest and latest taps a round can produce, with room for a slow browser. */
const EARLIEST = -6000;
const LATEST = 4000;

const pick = (rng: Rng, [lo, hi]: [number, number]) => lo + rng() * (hi - lo);

/**
 * The miss as a share of the time spent hidden, so long stretches forgive more.
 * Under a second hidden it counts as a second: a short stretch is not a reason to be harsh.
 */
export const missPct = (deltaMs: number, hiddenMs: number) => (Math.abs(deltaMs) / Math.max(hiddenMs, 1000)) * 100;

/** With no tap, the round ends this late. */
export const lateLimit = (target: ChegadaTarget) => Math.max(1200, target.hiddenMs);

export const chegadaRules: Rules<ChegadaTarget, ChegadaAnswer> = {
  makeTarget(rng, difficulty) {
    const p = CHEGADA_PARAMS[difficulty];
    return {
      visibleMs: Math.round(pick(rng, p.visible)),
      hiddenMs: Math.round(pick(rng, p.hidden)),
      reverse: rng() < p.reverse,
    };
  },
  score: (target, answer, difficulty) =>
    closeness(missPct(answer.delta, target.hiddenMs), CHEGADA_PARAMS[difficulty].half, CHEGADA_GRACE),
  parse(raw) {
    const delta = num(field(raw, "delta"), EARLIEST, LATEST);
    return delta === null ? null : { delta };
  },
};
