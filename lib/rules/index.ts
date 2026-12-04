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
import type { Rules } from "./types";

/**
 * The registry forgets each game's own target and answer types. That is safe because a
 * game's score only ever receives that same game's target and its own parsed answer.
 */
interface AnyRules {
  makeTarget: Rules<unknown, unknown>["makeTarget"];
  score: (target: never, answer: never, difficulty: Difficulty) => number;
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
 */
export function scoreDaily(
  slug: GameSlug,
  difficulty: Difficulty,
  day: string,
  answers: unknown,
): { scores: number[]; total: number } | null {
  if (!Array.isArray(answers) || answers.length !== ROUNDS) return null;
  const rules = RULES[slug];
  const rng = dailyRng(slug, difficulty, day);
  const scores: number[] = [];
  for (let i = 0; i < ROUNDS; i++) {
    // Rounds are drawn in order from one generator, as GameShell does
    const target = rules.makeTarget(rng, difficulty, i);
    const answer = rules.parse(answers[i], difficulty);
    if (answer === null) return null;
    scores.push(rules.score(target as never, answer as never, difficulty));
  }
  return { scores, total: totalTenths(scores) };
}
