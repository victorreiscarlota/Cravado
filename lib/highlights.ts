// Derived real-data player highlights shared by the account menu and profile page.
// Plain data and pure functions, safe on server and client.

import { RARITY_META, type Achievement } from "./achievements";
import type { ComboKey, ProfileView } from "./cloud";
import { DIFFICULTIES } from "./config";
import { GAMES, type GameMeta, type GameSlug } from "./games";

/** Precision titles grounded in each game's sense — used for the player's strongest game. */
export const GAME_PRECISION_TITLES: Record<GameSlug, string> = {
  tom: "Ouvido fino",
  cor: "Olho clínico",
  angulo: "Esquadro vivo",
  quantos: "Olhar certeiro",
  ritmo: "Pulso firme",
  tempo: "Relógio interno",
  centro: "Compasso exato",
  medida: "Régua no olho",
  chegada: "Leitura de trajeto",
  raro: "Mente fora da curva",
};

export interface BestGameHighlight {
  game: GameMeta;
  average: number;
  best: number;
  plays: number;
  title: string;
}

/** Finds the game with the highest weighted average across modes (only among games played). */
export function bestGameHighlight(view: ProfileView): BestGameHighlight | null {
  let winner: BestGameHighlight | null = null;
  for (const game of GAMES) {
    let plays = 0;
    let weightedSum = 0;
    let best = 0;
    for (const d of DIFFICULTIES) {
      const c = view.byCombo[`${game.slug}.${d.id}` as ComboKey];
      if (!c || c.plays <= 0) continue;
      plays += c.plays;
      weightedSum += c.plays * c.average;
      best = Math.max(best, c.best);
    }
    if (plays === 0) continue;
    const average = weightedSum / plays;
    const candidate: BestGameHighlight = {
      game,
      average,
      best,
      plays,
      title: GAME_PRECISION_TITLES[game.slug],
    };
    if (
      !winner ||
      candidate.average > winner.average ||
      (candidate.average === winner.average && candidate.plays > winner.plays) ||
      (candidate.average === winner.average && candidate.plays === winner.plays && candidate.best > winner.best)
    ) {
      winner = candidate;
    }
  }
  return winner;
}

/** Picks the closest unearned achievement to surface as the next concrete target. */
export function nextAchievementHighlight(medals: readonly Achievement[]): Achievement | null {
  const locked = medals.filter((m) => !m.earned);
  if (!locked.length) return null;

  const started = locked.filter((m) => m.progress > 0 && m.goal > 0);
  if (started.length > 0) {
    return [...started].sort((a, b) => {
      const ratioDiff = b.progress / b.goal - a.progress / a.goal;
      if (Math.abs(ratioDiff) > 1e-6) return ratioDiff;
      const remDiff = a.goal - a.progress - (b.goal - b.progress);
      if (remDiff !== 0) return remDiff;
      return RARITY_META[a.rarity].rank - RARITY_META[b.rarity].rank;
    })[0];
  }

  return [...locked].sort((a, b) => {
    const rankDiff = RARITY_META[a.rarity].rank - RARITY_META[b.rarity].rank;
    if (rankDiff !== 0) return rankDiff;
    return a.goal - b.goal;
  })[0];
}

/** First daily game not yet finished today, or null once all 10 are complete. */
export function nextDailyChallenge(view: ProfileView): GameMeta | null {
  return GAMES.find((g) => view.todayByGame[g.slug] === undefined) ?? null;
}

/** Number of distinct games finished today (0 to GAMES.length). */
export function todayPlayedCount(view: ProfileView): number {
  return GAMES.reduce((count, g) => count + (view.todayByGame[g.slug] !== undefined ? 1 : 0), 0);
}
