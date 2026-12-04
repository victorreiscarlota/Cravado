import type { Difficulty } from "@/lib/config";
import { clamp, closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface TomTarget {
  freq: number;
  start: number;
}

/** The pitch the player settled on, in hertz. */
export interface TomAnswer {
  freq: number;
}

export const TOM_PARAMS: Record<Difficulty, { lo: number; hi: number; seconds: number; replays: number; half: number }> = {
  facil: { lo: 220, hi: 660, seconds: 2.2, replays: 1, half: 160 },
  dificil: { lo: 130, hi: 1000, seconds: 1.2, replays: 0, half: 170 },
};
/** Closer than this, in cents, most ears can't tell two tones apart: it counts as exact. */
export const TOM_GRACE = 10;

// The player can tune anywhere in this range.
export const MIN_HZ = 110;
export const MAX_HZ = 1100;

export const cents = (a: number, b: number) => 1200 * Math.log2(a / b);
export const shift = (f: number, c: number) => clamp(f * Math.pow(2, c / 1200), MIN_HZ, MAX_HZ);

export const tomRules: Rules<TomTarget, TomAnswer> = {
  makeTarget(rng, difficulty) {
    const { lo, hi } = TOM_PARAMS[difficulty];
    const freq = lo * Math.pow(hi / lo, rng());
    let start = 150 * Math.pow(800 / 150, rng());
    // Never start within a perfect fourth of the answer.
    while (Math.abs(cents(start, freq)) < 500) start = 150 * Math.pow(800 / 150, rng());
    return { freq, start };
  },
  score: (target, answer, difficulty) =>
    closeness(cents(answer.freq, target.freq), TOM_PARAMS[difficulty].half, TOM_GRACE),
  parse(raw) {
    const freq = num(field(raw, "freq"), MIN_HZ, MAX_HZ);
    return freq === null ? null : { freq };
  },
};
