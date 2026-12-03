// What decides a score in each game, with no interface: how a round's target is drawn,
// what a player's answer looks like, and how the two make a score.
//
// The game in the browser and the server both use these, so they can never disagree:
// for the ranking, the server rebuilds the day's rounds from the date and scores the
// answers itself. Pure, deterministic code only (randomness comes from `rng`).

import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";

export interface Rules<T, A> {
  /** Builds round `index` from the seeded generator. Must only use `rng` for randomness. */
  makeTarget: (rng: Rng, difficulty: Difficulty, index: number) => T;
  /** The round's score, 0 to 10. */
  score: (target: T, answer: A, difficulty: Difficulty) => number;
  /** Checks an answer that came from outside; null when it isn't one this game could produce. */
  parse: (raw: unknown, difficulty: Difficulty) => A | null;
}

/** A field of a plain object, or undefined. */
export function field(raw: unknown, key: string): unknown {
  return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>)[key] : undefined;
}

/** A finite number within [min, max], or null. */
export function num(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max ? value : null;
}
