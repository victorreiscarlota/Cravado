// Medals for the stats page, worked out from the same numbers the page shows.
// Nothing is stored: each one is earned again from the stats whenever they load.
// Plain data and pure functions, safe on server and client.

import type { CloudStats, ComboKey, ProfileView } from "./cloud";
import { DIFFICULTIES } from "./config";
import { GAMES } from "./games";

export type AchievementId =
  | "primeiro"
  | "dez"
  | "cinquenta"
  | "cem"
  | "seq3"
  | "seq7"
  | "seq30"
  | "ecletico"
  | "sem-rodinhas"
  | "dia-cheio"
  | "afiado"
  | "cirurgico"
  | "cravou";

export interface Achievement {
  id: AchievementId;
  title: string;
  /** What it takes, in a few words. */
  goalText: string;
  earned: boolean;
  /** Where the player is now, capped at `goal`, for the progress bar. */
  progress: number;
  goal: number;
}

interface Def {
  id: AchievementId;
  title: string;
  goalText: string;
  goal: number;
  value: (m: Metrics) => number;
}

interface Metrics {
  plays: number;
  bestStreak: number;
  gamesPlayed: number;
  hardGames: number;
  busiestDay: number;
  bestTotal: number;
  ace: number;
}

const DEFS: Def[] = [
  { id: "primeiro", title: "Primeiro passo", goalText: "Termine um desafio", goal: 1, value: (m) => m.plays },
  { id: "dez", title: "Pegando o jeito", goalText: "10 desafios", goal: 10, value: (m) => m.plays },
  { id: "cinquenta", title: "Frequentador", goalText: "50 desafios", goal: 50, value: (m) => m.plays },
  { id: "cem", title: "Veterano", goalText: "100 desafios", goal: 100, value: (m) => m.plays },
  { id: "seq3", title: "Três seguidos", goalText: "3 dias de sequência", goal: 3, value: (m) => m.bestStreak },
  { id: "seq7", title: "Uma semana", goalText: "7 dias de sequência", goal: 7, value: (m) => m.bestStreak },
  { id: "seq30", title: "Um mês inteiro", goalText: "30 dias de sequência", goal: 30, value: (m) => m.bestStreak },
  { id: "ecletico", title: "Eclético", goalText: "Jogue 6 jogos diferentes", goal: 6, value: (m) => m.gamesPlayed },
  { id: "sem-rodinhas", title: "Sem rodinhas", goalText: "6 jogos diferentes no difícil", goal: 6, value: (m) => m.hardGames },
  { id: "dia-cheio", title: "Dia cheio", goalText: "12 desafios num dia", goal: 12, value: (m) => m.busiestDay },
  { id: "afiado", title: "Afiado", goalText: "40 pontos num desafio", goal: 40, value: (m) => m.bestTotal },
  { id: "cirurgico", title: "Cirúrgico", goalText: "45 pontos num desafio", goal: 45, value: (m) => m.bestTotal },
  { id: "cravou", title: "Cravou", goalText: "Uma rodada nota 10", goal: 1, value: (m) => m.ace },
];

export const ACHIEVEMENT_IDS = DEFS.map((d) => d.id);

function metrics(stats: CloudStats, view: ProfileView): Metrics {
  const played = (key: string) => view.byCombo[key as ComboKey]?.plays > 0;
  return {
    plays: view.plays,
    bestStreak: view.bestStreak,
    gamesPlayed: GAMES.filter((g) => DIFFICULTIES.some((d) => played(`${g.slug}.${d.id}`))).length,
    hardGames: GAMES.filter((g) => played(`${g.slug}.dificil`)).length,
    busiestDay: view.busiestDay,
    bestTotal: Math.max(0, ...Object.values(view.byCombo).map((c) => c.best)),
    ace: stats.ace ? 1 : 0,
  };
}

/** Every medal, earned ones first in list order, then the rest by how close they are. */
export function achievements(stats: CloudStats, view: ProfileView): Achievement[] {
  const m = metrics(stats, view);
  const list = DEFS.map((d) => {
    const value = d.value(m);
    return {
      id: d.id,
      title: d.title,
      goalText: d.goalText,
      earned: value >= d.goal,
      progress: Math.min(value, d.goal),
      goal: d.goal,
    };
  });
  const earned = list.filter((a) => a.earned);
  const locked = list.filter((a) => !a.earned).sort((a, b) => b.progress / b.goal - a.progress / a.goal);
  return [...earned, ...locked];
}
