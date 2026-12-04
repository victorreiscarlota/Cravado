import type { Difficulty } from "@/lib/config";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface TempoTarget {
  /** The duration to reproduce, in milliseconds. */
  ms: number;
  /** Pitch of the tone that fills it (easy mode). */
  freq: number;
}

/** How long the player held, in whole milliseconds. */
export interface TempoAnswer {
  ms: number;
}

export const TEMPO_PARAMS: Record<Difficulty, { lo: number; hi: number; filled: boolean; replays: number; half: number }> = {
  // A continuous tone you can hear again once.
  facil: { lo: 1000, hi: 4000, filled: true, replays: 1, half: 18 },
  // Only a click at each end, and you hold in silence.
  dificil: { lo: 600, hi: 9000, filled: false, replays: 0, half: 21 },
};
/** Within 2% nobody can feel the difference between two durations: it counts as exact. */
export const TEMPO_GRACE = 2;

// Warm notes, one per round.
export const NOTES = [220, 246.94, 261.63, 293.66, 329.63, 392];
/** Holds shorter than this are treated as a slip of the finger. */
export const MIN_HOLD = 120;
/** Holds stop by themselves after this long. */
export const MAX_HOLD = 20000;

export const tempoRules: Rules<TempoTarget, TempoAnswer> = {
  makeTarget(rng, difficulty) {
    const { lo, hi } = TEMPO_PARAMS[difficulty];
    const ms = Math.round((lo * Math.pow(hi / lo, rng())) / 10) * 10;
    const freq = NOTES[Math.floor(rng() * NOTES.length)];
    return { ms, freq };
  },
  score: (target, answer, difficulty) =>
    closeness((answer.ms / target.ms - 1) * 100, TEMPO_PARAMS[difficulty].half, TEMPO_GRACE),
  parse(raw) {
    // A hold stops itself at MAX_HOLD; a busy browser may fire that a little late.
    const ms = num(field(raw, "ms"), MIN_HOLD, MAX_HOLD + 1000);
    return ms === null || !Number.isInteger(ms) ? null : { ms };
  },
};
