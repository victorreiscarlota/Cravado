import type { Difficulty } from "@/lib/config";
import { clamp, closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface RitmoTarget {
  bpm: number;
  /** Grid positions of each note; the first is always 0. */
  steps: number[];
  /** Length of one grid step, in beats. */
  stepBeats: number;
  notes: number[];
}

/** When each tap came, in milliseconds after the first one (so the first is 0). */
export interface RitmoAnswer {
  taps: number[];
}

// C major pentatonic, C4 to E5: any order sounds pleasant.
export const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
export const BAR_BEATS = 4;

export const RITMO_PARAMS: Record<
  Difficulty,
  { hits: number; grid: number; stepBeats: number; bpm: [number, number]; normalize: boolean; replays: number; half: number }
> = {
  // Eighth-note grid, tempo ignored when scoring.
  facil: { hits: 4, grid: 8, stepBeats: 0.5, bpm: [84, 100], normalize: true, replays: 1, half: 110 },
  // Sixteenth-note grid, absolute timing.
  dificil: { hits: 6, grid: 16, stepBeats: 0.25, bpm: [92, 112], normalize: false, replays: 0, half: 110 },
};
/** Fingers and touch screens wobble by about this many milliseconds: a mean miss this small counts as exact. */
export const RITMO_GRACE = 15;

/** Longest tapped phrase the server accepts, in milliseconds. */
const MAX_SPAN = 30_000;

const evenlySpaced = (steps: number[]) => steps.every((s, i) => i < 2 || s - steps[i - 1] === steps[1] - steps[0]);

/** Where each note should land, in milliseconds after the first. */
export const targetTimes = (target: RitmoTarget) =>
  target.steps.map((s) => s * target.stepBeats * (60 / target.bpm) * 1000);

/** The score, plus what the result screen draws: the taps as compared, and the mean miss. */
export function ritmoResult(target: RitmoTarget, taps: number[], difficulty: Difficulty) {
  const params = RITMO_PARAMS[difficulty];
  const n = target.steps.length;
  const targetMs = targetTimes(target);
  const span = taps[n - 1];
  const compared = params.normalize && span > 30 ? taps.map((r) => (r * targetMs[n - 1]) / span) : taps;
  // In easy mode the last note is pinned by the rescale, so only the inner notes count.
  const errors = compared.slice(1, params.normalize ? n - 1 : n).map((c, i) => Math.abs(c - targetMs[i + 1]));
  const meanError = span > 30 ? errors.reduce((a, b) => a + b, 0) / errors.length : 999;
  return { score: closeness(meanError, params.half, RITMO_GRACE), compared, meanError };
}

export const ritmoRules: Rules<RitmoTarget, RitmoAnswer> = {
  makeTarget(rng, difficulty) {
    const p = RITMO_PARAMS[difficulty];
    let steps: number[];
    do {
      const set = new Set([0]);
      while (set.size < p.hits) set.add(1 + Math.floor(rng() * (p.grid - 1)));
      steps = [...set].sort((a, b) => a - b);
    } while (evenlySpaced(steps));

    // A gentle random walk through the scale.
    let idx = 2 + Math.floor(rng() * 3);
    const notes = steps.map((_, i) => {
      if (i > 0) idx = clamp(idx + [-2, -1, 1, 2][Math.floor(rng() * 4)], 0, SCALE.length - 1);
      return SCALE[idx];
    });

    const bpm = Math.round((p.bpm[0] + rng() * (p.bpm[1] - p.bpm[0])) * 10) / 10;
    return { bpm, steps, stepBeats: p.stepBeats, notes };
  },
  score: (target, answer, difficulty) => ritmoResult(target, answer.taps, difficulty).score,
  parse(raw, difficulty) {
    const taps = field(raw, "taps");
    if (!Array.isArray(taps) || taps.length !== RITMO_PARAMS[difficulty].hits) return null;
    const out: number[] = [];
    for (const t of taps) {
      const v = num(t, 0, MAX_SPAN);
      // In order, starting at 0
      if (v === null || (out.length === 0 ? v !== 0 : v < out[out.length - 1])) return null;
      out.push(v);
    }
    return { taps: out };
  },
};
