// Every game's rules in one place, and the scoring the server trusts for the ranking.

import { ROUNDS, type Difficulty } from "@/lib/config";
import { dailyRng } from "@/lib/daily";
import { sum } from "@/lib/format";
import type { GameSlug } from "@/lib/games";
import { anguloRules } from "./angulo";
import { centroRules } from "./centro";
import { chegadaRules } from "./chegada";
import { corRules } from "./cor";
import { medidaRules } from "./medida";
import { quantosRules } from "./quantos";
import { raroRules } from "./raro";
import { ritmoRules } from "./ritmo";
import { tempoRules } from "./tempo";
import { tomRules } from "./tom";
import type { Rules, ScoreContext } from "./types";

export type { ScoreContext };

/**
 * The registry forgets each game's own target and answer types. That is safe because a
 * game's score only ever receives that same game's target and its own parsed answer.
 */
interface AnyRules {
  makeTarget: Rules<unknown, unknown>["makeTarget"];
  load?: (target: never, day: string, context: ScoreContext) => Promise<unknown>;
  score: (target: never, answer: never, difficulty: Difficulty, context?: never) => number;
  parse: Rules<unknown, unknown>["parse"];
}

export const RULES: Record<GameSlug, AnyRules> = {
  tom: tomRules,
  cor: corRules,
  angulo: anguloRules,
  quantos: quantosRules,
  ritmo: ritmoRules,
  tempo: tempoRules,
  centro: centroRules,
  medida: medidaRules,
  chegada: chegadaRules,
  raro: raroRules,
};

/** A finished challenge's total, in tenths of a point, as the profile and ranking keep it. */
export const totalTenths = (scores: number[]) => Math.round(sum(scores) * 10);

/**
 * Rebuilds a day's rounds from the date and scores the player's answers, exactly as the
 * game did in the browser. Null when the answers aren't ones this game could produce.
 * `context` fetches what a game needs beyond the date (Raro's answers for the day); it is
 * only called for games that need it.
 */
export async function scoreDaily(
  slug: GameSlug,
  difficulty: Difficulty,
  day: string,
  answers: unknown,
  context?: ScoreContext,
): Promise<{ scores: number[]; total: number } | null> {
  if (!Array.isArray(answers) || answers.length !== ROUNDS) return null;
  const rules = RULES[slug];
  const rng = dailyRng(slug, difficulty, day);
  const rounds: { target: unknown; answer: unknown }[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    // Rounds are drawn in order from one generator, as GameShell does
    const target = rules.makeTarget(rng, difficulty, i, day);
    const answer = rules.parse(answers[i], difficulty);
    if (answer === null) return null;
    rounds.push({ target, answer });
  }
  const { load } = rules;
  if (load && !context) throw new Error(`Scoring ${slug} needs a context`);
  // What the rounds need, fetched together
  const extras = load ? await Promise.all(rounds.map(({ target }) => load(target as never, day, context!))) : [];
  const scores = rounds.map(({ target, answer }, i) => rules.score(target as never, answer as never, difficulty, extras[i] as never));
  return { scores, total: totalTenths(scores) };
}
