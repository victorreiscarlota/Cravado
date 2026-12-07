// What decides a score in each game, with no interface: how a round's target is drawn,
// what a player's answer looks like, and how the two make a score.
//
// The game in the browser and the server both use these, so they can never disagree:
// for the ranking, the server rebuilds the day's rounds from the date and scores the
// answers itself. Pure, deterministic code only (randomness comes from `rng`).

import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import type { RaroSet } from "./raro";

/**
 * What scoring needs beyond the seed, fetched before the rounds are scored. Only Raro uses
 * it: a question's answers are the set pinned for that day (lib/raro/source.ts on the server).
 */
export interface ScoreContext {
  raroSet: (category: string, day: string) => Promise<RaroSet>;
}

export interface Rules<T, A, C = undefined> {
  /**
   * Builds round `index` from the seeded generator. Must only use `rng` for randomness.
   * `day` is the daily challenge's date; practice rounds have none.
   */
  makeTarget: (rng: Rng, difficulty: Difficulty, index: number, day?: string) => T;
  /** Fetches what `score` needs for a round of `day`, when a game needs more than the target. */
  load?: (target: T, day: string, context: ScoreContext) => Promise<C>;
  /** The round's score, 0 to 10. `context` is what `load` fetched, for the games that have it. */
  score: (target: T, answer: A, difficulty: Difficulty, context?: C) => number;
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
