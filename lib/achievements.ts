// Medals and prestige badges for the stats page and ranking, worked out from the same
// numbers the profile shows. Nothing is stored: each one is earned again from the stats
// whenever they load. Plain data and pure functions, safe on server and client.

import type { CloudStats, ComboKey, ProfileView } from "./cloud";
import { DIFFICULTIES } from "./config";
import { GAMES } from "./games";

export type AchievementRarity = "comum" | "raro" | "epico" | "lendario";

export const RARITY_ORDER: readonly AchievementRarity[] = ["comum", "raro", "epico", "lendario"];

export const RARITY_META: Record<AchievementRarity, { label: string; rank: number }> = {
  comum: { label: "Comum", rank: 0 },
  raro: { label: "Raro", rank: 1 },
  epico: { label: "Épico", rank: 2 },
  lendario: { label: "Lendário", rank: 3 },
};

/** Maximum badges a player can pin to their profile & ranking collection. */
export const MAX_SHOWCASE_BADGES = 4;

export type AchievementId =
  | "primeiro"
  | "dez"
  | "cinquenta"
  | "cem"
  | "duzentos"
  | "seq3"
  | "seq7"
  | "seq30"
  | "seq100"
  | "ecletico"
  | "dez-de-dez"
  | "sem-rodinhas"
  | "casca-grossa"
  | "dia-cheio"
  | "maratona"
  | "afiado"
  | "cirurgico"
  | "precisao-bruta"
  | "quase-perfeito"
  | "perfeicao"
  | "cravou"
  | "constante"
  | "mestre-dificil"
  | "lenda";

export interface Achievement {
  id: AchievementId;
  title: string;
  /** What it takes, in a few words. */
  goalText: string;
  rarity: AchievementRarity;
  earned: boolean;
  /** Where the player is now, capped at `goal`, for the progress bar. */
  progress: number;
  goal: number;
}

interface Def {
  id: AchievementId;
  title: string;
  goalText: string;
  rarity: AchievementRarity;
  goal: number;
  value: (m: Metrics) => number;
  /** Optional extra gate (e.g. minimum plays before an average medal counts). */
  ready?: (m: Metrics) => boolean;
}

interface Metrics {
  plays: number;
  average: number;
  bestStreak: number;
  gamesPlayed: number;
  hardGames: number;
  busiestDay: number;
  bestTotal: number;
  bestHardTotal: number;
  hard45Games: number;
  ace: number;
}

const DEFS: Def[] = [
  // ---------- Comum ----------
  { id: "primeiro", title: "Primeiro passo", goalText: "Termine um desafio", rarity: "comum", goal: 1, value: (m) => m.plays },
  { id: "dez", title: "Pegando o jeito", goalText: "10 desafios", rarity: "comum", goal: 10, value: (m) => m.plays },
  { id: "seq3", title: "Três seguidos", goalText: "3 dias de sequência", rarity: "comum", goal: 3, value: (m) => m.bestStreak },
  { id: "ecletico", title: "Eclético", goalText: "Jogue 6 jogos diferentes", rarity: "comum", goal: 6, value: (m) => m.gamesPlayed },
  { id: "afiado", title: "Afiado", goalText: "40 pontos num desafio", rarity: "comum", goal: 40, value: (m) => m.bestTotal },

  // ---------- Raro ----------
  { id: "cinquenta", title: "Frequentador", goalText: "50 desafios", rarity: "raro", goal: 50, value: (m) => m.plays },
  { id: "seq7", title: "Uma semana", goalText: "7 dias de sequência", rarity: "raro", goal: 7, value: (m) => m.bestStreak },
  { id: "sem-rodinhas", title: "Sem rodinhas", goalText: "6 jogos diferentes no difícil", rarity: "raro", goal: 6, value: (m) => m.hardGames },
  { id: "dia-cheio", title: "Dia cheio", goalText: "12 desafios num dia", rarity: "raro", goal: 12, value: (m) => m.busiestDay },
  { id: "cirurgico", title: "Cirúrgico", goalText: "45 pontos num desafio", rarity: "raro", goal: 45, value: (m) => m.bestTotal },
  { id: "cravou", title: "Cravou", goalText: "Uma rodada nota 10", rarity: "raro", goal: 1, value: (m) => m.ace },

  // ---------- Épico ----------
  { id: "cem", title: "Veterano", goalText: "100 desafios", rarity: "epico", goal: 100, value: (m) => m.plays },
  { id: "seq30", title: "Um mês inteiro", goalText: "30 dias de sequência", rarity: "epico", goal: 30, value: (m) => m.bestStreak },
  { id: "dez-de-dez", title: "Colecionador", goalText: "Jogue todos os 10 jogos", rarity: "epico", goal: 10, value: (m) => m.gamesPlayed },
  { id: "casca-grossa", title: "Casca-grossa", goalText: "Todos os 10 jogos no difícil", rarity: "epico", goal: 10, value: (m) => m.hardGames },
  { id: "maratona", title: "Dia perfeito", goalText: "Todos os 20 desafios num dia", rarity: "epico", goal: 20, value: (m) => m.busiestDay },
  { id: "precisao-bruta", title: "Precisão bruta", goalText: "47 pontos no difícil", rarity: "epico", goal: 47, value: (m) => m.bestHardTotal },
  {
    id: "constante",
    title: "Mão firme",
    goalText: "Média 40+ em 20 desafios",
    rarity: "epico",
    goal: 20,
    value: (m) => (m.average >= 40 ? m.plays : 0),
    ready: (m) => m.plays >= 20 && m.average >= 40,
  },

  // ---------- Lendário ----------
  { id: "duzentos", title: "Incansável", goalText: "250 desafios", rarity: "lendario", goal: 250, value: (m) => m.plays },
  { id: "seq100", title: "Centenário", goalText: "100 dias de sequência", rarity: "lendario", goal: 100, value: (m) => m.bestStreak },
  { id: "mestre-dificil", title: "Mestre do difícil", goalText: "45+ em 5 jogos no difícil", rarity: "lendario", goal: 5, value: (m) => m.hard45Games },
  { id: "quase-perfeito", title: "Quase perfeito", goalText: "49 pontos num desafio", rarity: "lendario", goal: 49, value: (m) => m.bestTotal },
  { id: "perfeicao", title: "Perfeição absoluta", goalText: "50 pontos num desafio", rarity: "lendario", goal: 50, value: (m) => m.bestTotal },
  {
    id: "lenda",
    title: "Lenda viva",
    goalText: "Média 44+ em 50 desafios",
    rarity: "lendario",
    goal: 50,
    value: (m) => (m.average >= 44 ? m.plays : 0),
    ready: (m) => m.plays >= 50 && m.average >= 44,
  },
];

export const ACHIEVEMENT_IDS: readonly AchievementId[] = DEFS.map((d) => d.id);

export const isAchievementId = (value: unknown): value is AchievementId =>
  typeof value === "string" && ACHIEVEMENT_IDS.includes(value as AchievementId);

function metrics(stats: CloudStats, view: ProfileView): Metrics {
  const combo = (key: string) => view.byCombo[key as ComboKey];
  const played = (key: string) => (combo(key)?.plays ?? 0) > 0;
  const hardCombos = GAMES.map((g) => combo(`${g.slug}.dificil`)).filter(Boolean);
  return {
    plays: view.plays,
    average: view.average,
    bestStreak: view.bestStreak,
    gamesPlayed: GAMES.filter((g) => DIFFICULTIES.some((d) => played(`${g.slug}.${d.id}`))).length,
    hardGames: GAMES.filter((g) => played(`${g.slug}.dificil`)).length,
    busiestDay: view.busiestDay,
    bestTotal: Math.max(0, ...Object.values(view.byCombo).map((c) => c.best)),
    bestHardTotal: Math.max(0, ...hardCombos.map((c) => c.best)),
    hard45Games: hardCombos.filter((c) => c.best >= 45).length,
    ace: stats.ace ? 1 : 0,
  };
}

/** Every medal: earned ones first (rarest first, then list order), then locked by closeness. */
export function achievements(stats: CloudStats, view: ProfileView): Achievement[] {
  const m = metrics(stats, view);
  const list = DEFS.map((d) => {
    const value = d.value(m);
    const earned = d.ready ? d.ready(m) : value >= d.goal;
    return {
      id: d.id,
      title: d.title,
      goalText: d.goalText,
      rarity: d.rarity,
      earned,
      progress: Math.min(Math.floor(value), d.goal),
      goal: d.goal,
    };
  });
  const earned = list
    .filter((a) => a.earned)
    .sort((a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank);
  const locked = list
    .filter((a) => !a.earned)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal || RARITY_META[a.rarity].rank - RARITY_META[b.rarity].rank);
  return [...earned, ...locked];
}

/** Earned rare, epic and legendary badges (rarest first), for a player's badge collection. */
export function prestigeBadges(medals: readonly Achievement[]): Achievement[] {
  return medals
    .filter((m) => m.earned && m.rarity !== "comum")
    .sort((a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank);
}

/**
 * The badges displayed next to a player's name (on `/perfil` and `/ranking`):
 * their pinned choices when set, otherwise up to `max` of their rarest earned prestige badges.
 */
export function showcaseBadges(
  medals: readonly Achievement[],
  pinned: readonly AchievementId[],
  max = MAX_SHOWCASE_BADGES,
): Achievement[] {
  const earnedById = new Map(medals.filter((m) => m.earned).map((m) => [m.id, m]));
  if (pinned.length) {
    const picked: Achievement[] = [];
    for (const id of pinned) {
      const m = earnedById.get(id);
      if (m && !picked.some((p) => p.id === m.id)) picked.push(m);
      if (picked.length >= max) break;
    }
    if (picked.length) return picked;
  }
  return prestigeBadges(medals).slice(0, max);
}
