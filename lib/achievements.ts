// Medals and prestige badges for the stats page and ranking, worked out from the same
// numbers the profile shows. Nothing is stored: each one is earned again from the stats
// whenever they load. Plain data and pure functions, safe on server and client.

import type { CloudStats, ComboKey, ProfileView } from "./cloud";
import { DIFFICULTIES } from "./config";
import { GAMES, type GameSlug } from "./games";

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

export type GlobalAchievementId =
  // Volume (11)
  | "primeiro"
  | "cinco"
  | "dez"
  | "vinte-cinco"
  | "cinquenta"
  | "cem"
  | "duzentos"
  | "quinhentos"
  | "mil"
  | "especialista-25"
  | "devoto-100"
  // Streaks (10)
  | "seq2"
  | "seq3"
  | "seq5"
  | "seq7"
  | "seq14"
  | "seq30"
  | "seq60"
  | "seq100"
  | "seq180"
  | "seq365"
  // Variety & exploration (10)
  | "curioso"
  | "ecletico"
  | "dez-de-dez"
  | "facil-todos"
  | "dupla-face"
  | "todos-modos"
  | "polivalente-5"
  | "polivalente-10"
  | "veterano-todos"
  | "primeiro-dificil"
  // Hard mode (9)
  | "dificil-3"
  | "sem-rodinhas"
  | "casca-grossa"
  | "dificil-10"
  | "dificil-50"
  | "dificil-150"
  | "dificil-40"
  | "dificil-44"
  | "precisao-bruta"
  // Precision & scores (12)
  | "boa-marca"
  | "afiado"
  | "cirurgico"
  | "quase-la"
  | "quase-perfeito"
  | "perfeicao"
  | "perfeicao-dificil"
  | "cravou"
  | "multi-40"
  | "todos-40"
  | "todos-45"
  | "mestre-dificil"
  // Consistency & daily grind (8)
  | "tarde-cheia"
  | "oito-no-dia"
  | "dia-cheio"
  | "maratona"
  | "constante"
  | "regular-dificil"
  | "lenda"
  | "deus-do-dificil";

export type GameAchievementSuffix = "5" | "44" | "d45" | "d48";
export type GameAchievementId = `${GameSlug}-${GameAchievementSuffix}`;
export type AchievementId = GlobalAchievementId | GameAchievementId;

export interface Achievement {
  id: AchievementId;
  title: string;
  /** What it takes, in a few words. */
  goalText: string;
  rarity: AchievementRarity;
  /** Present on per-game mastery achievements so UI can render the game's glyph and filter by game. */
  game?: GameSlug;
  earned: boolean;
  /** Where the player is now, capped at `goal`, for the progress bar. */
  progress: number;
  goal: number;
}

interface GameMetrics {
  plays: number;
  hardPlays: number;
  best: number;
  hardBest: number;
}

interface Metrics {
  plays: number;
  average: number;
  bestStreak: number;
  gamesPlayed: number;
  easyGames: number;
  hardGames: number;
  dualGames: number;
  combosPlayed: number;
  hardPlays: number;
  hardAverage: number;
  bestGamePlays: number;
  gamesWith5Plays: number;
  gamesWith20Plays: number;
  busiestDay: number;
  bestTotal: number;
  bestHardTotal: number;
  gamesAt40: number;
  gamesAt45: number;
  hard45Games: number;
  ace: number;
  byGame: Record<GameSlug, GameMetrics>;
}

interface Def {
  id: AchievementId;
  title: string;
  goalText: string;
  rarity: AchievementRarity;
  game?: GameSlug;
  goal: number;
  value: (m: Metrics) => number;
  /** Optional extra gate (e.g. minimum plays before an average medal counts). */
  ready?: (m: Metrics) => boolean;
}

const GLOBAL_DEFS: Def[] = [
  // ---------- Volume (11) ----------
  { id: "primeiro", title: "Primeiro passo", goalText: "Termine um desafio", rarity: "comum", goal: 1, value: (m) => m.plays },
  { id: "cinco", title: "Aquecendo", goalText: "5 desafios", rarity: "comum", goal: 5, value: (m) => m.plays },
  { id: "dez", title: "Pegando o jeito", goalText: "10 desafios", rarity: "comum", goal: 10, value: (m) => m.plays },
  { id: "vinte-cinco", title: "Em ritmo", goalText: "25 desafios", rarity: "comum", goal: 25, value: (m) => m.plays },
  { id: "cinquenta", title: "Frequentador", goalText: "50 desafios", rarity: "raro", goal: 50, value: (m) => m.plays },
  { id: "cem", title: "Veterano", goalText: "100 desafios", rarity: "epico", goal: 100, value: (m) => m.plays },
  { id: "duzentos", title: "Incansável", goalText: "250 desafios", rarity: "lendario", goal: 250, value: (m) => m.plays },
  { id: "quinhentos", title: "Meio milhar", goalText: "500 desafios", rarity: "lendario", goal: 500, value: (m) => m.plays },
  { id: "mil", title: "Milênio", goalText: "1.000 desafios", rarity: "lendario", goal: 1000, value: (m) => m.plays },
  { id: "especialista-25", title: "Especialista", goalText: "25 desafios num mesmo jogo", rarity: "raro", goal: 25, value: (m) => m.bestGamePlays },
  { id: "devoto-100", title: "Devoto", goalText: "100 desafios num mesmo jogo", rarity: "lendario", goal: 100, value: (m) => m.bestGamePlays },

  // ---------- Sequências (10) ----------
  { id: "seq2", title: "Voltou amanhã", goalText: "2 dias de sequência", rarity: "comum", goal: 2, value: (m) => m.bestStreak },
  { id: "seq3", title: "Três seguidos", goalText: "3 dias de sequência", rarity: "comum", goal: 3, value: (m) => m.bestStreak },
  { id: "seq5", title: "Semana útil", goalText: "5 dias de sequência", rarity: "comum", goal: 5, value: (m) => m.bestStreak },
  { id: "seq7", title: "Uma semana", goalText: "7 dias de sequência", rarity: "raro", goal: 7, value: (m) => m.bestStreak },
  { id: "seq14", title: "Quinzena", goalText: "14 dias de sequência", rarity: "raro", goal: 14, value: (m) => m.bestStreak },
  { id: "seq30", title: "Um mês inteiro", goalText: "30 dias de sequência", rarity: "epico", goal: 30, value: (m) => m.bestStreak },
  { id: "seq60", title: "Dois meses", goalText: "60 dias de sequência", rarity: "epico", goal: 60, value: (m) => m.bestStreak },
  { id: "seq100", title: "Centenário", goalText: "100 dias de sequência", rarity: "lendario", goal: 100, value: (m) => m.bestStreak },
  { id: "seq180", title: "Meio ano", goalText: "180 dias de sequência", rarity: "lendario", goal: 180, value: (m) => m.bestStreak },
  { id: "seq365", title: "Ano inteiro", goalText: "365 dias de sequência", rarity: "lendario", goal: 365, value: (m) => m.bestStreak },

  // ---------- Variedade & exploração (10) ----------
  { id: "curioso", title: "Curioso", goalText: "Jogue 3 jogos diferentes", rarity: "comum", goal: 3, value: (m) => m.gamesPlayed },
  { id: "ecletico", title: "Eclético", goalText: "Jogue 6 jogos diferentes", rarity: "comum", goal: 6, value: (m) => m.gamesPlayed },
  { id: "dez-de-dez", title: "Colecionador", goalText: "Jogue todos os 10 jogos", rarity: "epico", goal: 10, value: (m) => m.gamesPlayed },
  { id: "facil-todos", title: "Tour completo", goalText: "Todos os 10 jogos no fácil", rarity: "raro", goal: 10, value: (m) => m.easyGames },
  { id: "dupla-face", title: "Dupla face", goalText: "Fácil e difícil num mesmo jogo", rarity: "comum", goal: 1, value: (m) => m.dualGames },
  { id: "todos-modos", title: "Domínio total", goalText: "Jogue todos os 20 modos", rarity: "epico", goal: 20, value: (m) => m.combosPlayed },
  { id: "polivalente-5", title: "Polivalente", goalText: "5 desafios em 5 jogos diferentes", rarity: "raro", goal: 5, value: (m) => m.gamesWith5Plays },
  { id: "polivalente-10", title: "Decatleta", goalText: "5 desafios em todos os 10 jogos", rarity: "epico", goal: 10, value: (m) => m.gamesWith5Plays },
  { id: "veterano-todos", title: "Clube dos dez", goalText: "20 desafios em todos os 10 jogos", rarity: "lendario", goal: 10, value: (m) => m.gamesWith20Plays },
  { id: "primeiro-dificil", title: "Sem medo", goalText: "Termine um desafio no difícil", rarity: "comum", goal: 1, value: (m) => m.hardPlays },

  // ---------- Modo difícil (9) ----------
  { id: "dificil-3", title: "Subindo o nível", goalText: "3 jogos diferentes no difícil", rarity: "comum", goal: 3, value: (m) => m.hardGames },
  { id: "sem-rodinhas", title: "Sem rodinhas", goalText: "6 jogos diferentes no difícil", rarity: "raro", goal: 6, value: (m) => m.hardGames },
  { id: "casca-grossa", title: "Casca-grossa", goalText: "Todos os 10 jogos no difícil", rarity: "epico", goal: 10, value: (m) => m.hardGames },
  { id: "dificil-10", title: "Gosta de sofrer", goalText: "10 desafios no difícil", rarity: "raro", goal: 10, value: (m) => m.hardPlays },
  { id: "dificil-50", title: "Sobrevivente", goalText: "50 desafios no difícil", rarity: "epico", goal: 50, value: (m) => m.hardPlays },
  { id: "dificil-150", title: "Indestrutível", goalText: "150 desafios no difícil", rarity: "lendario", goal: 150, value: (m) => m.hardPlays },
  { id: "dificil-40", title: "Firme no difícil", goalText: "40 pontos no difícil", rarity: "raro", goal: 40, value: (m) => m.bestHardTotal },
  { id: "dificil-44", title: "Sangue frio", goalText: "44 pontos no difícil", rarity: "raro", goal: 44, value: (m) => m.bestHardTotal },
  { id: "precisao-bruta", title: "Precisão bruta", goalText: "47 pontos no difícil", rarity: "epico", goal: 47, value: (m) => m.bestHardTotal },

  // ---------- Precisão & pontuações (12) ----------
  { id: "boa-marca", title: "Boa marca", goalText: "35 pontos num desafio", rarity: "comum", goal: 35, value: (m) => m.bestTotal },
  { id: "afiado", title: "Afiado", goalText: "40 pontos num desafio", rarity: "comum", goal: 40, value: (m) => m.bestTotal },
  { id: "cirurgico", title: "Cirúrgico", goalText: "45 pontos num desafio", rarity: "raro", goal: 45, value: (m) => m.bestTotal },
  { id: "quase-la", title: "Por um fio", goalText: "48 pontos num desafio", rarity: "epico", goal: 48, value: (m) => m.bestTotal },
  { id: "quase-perfeito", title: "Quase perfeito", goalText: "49 pontos num desafio", rarity: "lendario", goal: 49, value: (m) => m.bestTotal },
  { id: "perfeicao", title: "Perfeição absoluta", goalText: "50 pontos num desafio", rarity: "lendario", goal: 50, value: (m) => m.bestTotal },
  { id: "perfeicao-dificil", title: "Impossível", goalText: "50 pontos no difícil", rarity: "lendario", goal: 50, value: (m) => m.bestHardTotal },
  { id: "cravou", title: "Cravou", goalText: "Uma rodada nota 10", rarity: "raro", goal: 1, value: (m) => m.ace },
  { id: "multi-40", title: "Bom em tudo", goalText: "40+ em 5 jogos diferentes", rarity: "raro", goal: 5, value: (m) => m.gamesAt40 },
  { id: "todos-40", title: "Dez de quarenta", goalText: "40+ em todos os 10 jogos", rarity: "epico", goal: 10, value: (m) => m.gamesAt40 },
  { id: "todos-45", title: "Perito geral", goalText: "45+ em todos os 10 jogos", rarity: "lendario", goal: 10, value: (m) => m.gamesAt45 },
  { id: "mestre-dificil", title: "Mestre do difícil", goalText: "45+ em 5 jogos no difícil", rarity: "lendario", goal: 5, value: (m) => m.hard45Games },

  // ---------- Consistência & maratonas diárias (8) ----------
  { id: "tarde-cheia", title: "Sessão dupla", goalText: "4 desafios num dia", rarity: "comum", goal: 4, value: (m) => m.busiestDay },
  { id: "oito-no-dia", title: "Embalado", goalText: "8 desafios num dia", rarity: "raro", goal: 8, value: (m) => m.busiestDay },
  { id: "dia-cheio", title: "Dia cheio", goalText: "12 desafios num dia", rarity: "raro", goal: 12, value: (m) => m.busiestDay },
  { id: "maratona", title: "Dia perfeito", goalText: "Todos os 20 desafios num dia", rarity: "epico", goal: 20, value: (m) => m.busiestDay },
  {
    id: "constante",
    title: "Mão firme",
    goalText: "Média 40+ em 20 desafios",
    rarity: "epico",
    goal: 20,
    value: (m) => (m.average >= 40 ? m.plays : 0),
    ready: (m) => m.plays >= 20 && m.average >= 40,
  },
  {
    id: "regular-dificil",
    title: "Estável no caos",
    goalText: "Média 38+ em 20 no difícil",
    rarity: "epico",
    goal: 20,
    value: (m) => (m.hardAverage >= 38 ? m.hardPlays : 0),
    ready: (m) => m.hardPlays >= 20 && m.hardAverage >= 38,
  },
  {
    id: "lenda",
    title: "Lenda viva",
    goalText: "Média 44+ em 50 desafios",
    rarity: "lendario",
    goal: 50,
    value: (m) => (m.average >= 44 ? m.plays : 0),
    ready: (m) => m.plays >= 50 && m.average >= 44,
  },
  { id: "deus-do-dificil", title: "Supremo", goalText: "45+ em todos os 10 no difícil", rarity: "lendario", goal: 10, value: (m) => m.hard45Games },
];

const GAME_TITLES: Record<GameSlug, readonly [string, string, string, string]> = {
  tom: ["Ouvido curioso", "Afinado", "Diapasão", "Ouvido absoluto"],
  cor: ["Paleta aberta", "Olho de pintor", "Cromático", "Tetracromata"],
  angulo: ["Bússola nova", "Transferidor", "Azimute", "Sextante humano"],
  quantos: ["No olhômetro", "Censo relâmpago", "Olho de águia", "Contador quântico"],
  ritmo: ["No compasso", "Metrônomo", "Síncope", "Relógio suíço"],
  tempo: ["Segundos contados", "Cronômetro", "Ampulheta", "Relógio atômico"],
  centro: ["Mira calibrada", "Compasso firme", "Geômetra", "Euclides"],
  medida: ["Régua no olho", "Paquímetro", "Milimétrico", "Laser óptico"],
  chegada: ["Olho na pista", "Antecipação", "Photo finish", "Sexto sentido"],
  raro: ["Fora do óbvio", "Enciclopédia", "Mente lateral", "Oráculo raro"],
};

const GAME_DEFS: Def[] = GAMES.flatMap((g) => {
  const [t5, t44, td45, td48] = GAME_TITLES[g.slug];
  return [
    {
      id: `${g.slug}-5` as GameAchievementId,
      title: t5,
      goalText: `5 desafios em ${g.name}`,
      rarity: "comum" as const,
      game: g.slug,
      goal: 5,
      value: (m: Metrics) => m.byGame[g.slug].plays,
    },
    {
      id: `${g.slug}-44` as GameAchievementId,
      title: t44,
      goalText: `44 pontos em ${g.name}`,
      rarity: "raro" as const,
      game: g.slug,
      goal: 44,
      value: (m: Metrics) => m.byGame[g.slug].best,
    },
    {
      id: `${g.slug}-d45` as GameAchievementId,
      title: td45,
      goalText: `45 no difícil em ${g.name}`,
      rarity: "epico" as const,
      game: g.slug,
      goal: 45,
      value: (m: Metrics) => m.byGame[g.slug].hardBest,
    },
    {
      id: `${g.slug}-d48` as GameAchievementId,
      title: td48,
      goalText: `48 no difícil em ${g.name}`,
      rarity: "lendario" as const,
      game: g.slug,
      goal: 48,
      value: (m: Metrics) => m.byGame[g.slug].hardBest,
    },
  ];
});

const DEFS: Def[] = [...GLOBAL_DEFS, ...GAME_DEFS];
const DEF_BY_ID = new Map<AchievementId, Def>(DEFS.map((d) => [d.id, d]));

export const ACHIEVEMENT_IDS: readonly AchievementId[] = DEFS.map((d) => d.id);

export const isAchievementId = (value: unknown): value is AchievementId =>
  typeof value === "string" && DEF_BY_ID.has(value as AchievementId);

/** Returns the game slug for per-game achievements, or null for global ones. */
export const achievementGame = (id: AchievementId): GameSlug | null => DEF_BY_ID.get(id)?.game ?? null;

function metrics(stats: CloudStats, view: ProfileView): Metrics {
  const combo = (key: string) => view.byCombo[key as ComboKey];
  const byGame = {} as Record<GameSlug, GameMetrics>;
  let easyGames = 0;
  let hardGames = 0;
  let dualGames = 0;
  let hardPlays = 0;
  let hardWeightedSum = 0;
  let gamesAt40 = 0;
  let gamesAt45 = 0;
  let hard45Games = 0;
  let gamesWith5Plays = 0;
  let gamesWith20Plays = 0;
  let bestGamePlays = 0;

  for (const g of GAMES) {
    const easy = combo(`${g.slug}.facil`);
    const hard = combo(`${g.slug}.dificil`);
    const gPlays = easy.plays + hard.plays;
    const gBest = Math.max(easy.best, hard.best);
    byGame[g.slug] = { plays: gPlays, hardPlays: hard.plays, best: gBest, hardBest: hard.best };
    if (easy.plays > 0) easyGames++;
    if (hard.plays > 0) hardGames++;
    if (easy.plays > 0 && hard.plays > 0) dualGames++;
    hardPlays += hard.plays;
    hardWeightedSum += hard.average * hard.plays;
    if (gBest >= 40) gamesAt40++;
    if (gBest >= 45) gamesAt45++;
    if (hard.best >= 45) hard45Games++;
    if (gPlays >= 5) gamesWith5Plays++;
    if (gPlays >= 20) gamesWith20Plays++;
    if (gPlays > bestGamePlays) bestGamePlays = gPlays;
  }

  const allCombos = Object.values(view.byCombo);
  const hardCombos = GAMES.map((g) => combo(`${g.slug}.dificil`));

  return {
    plays: view.plays,
    average: view.average,
    bestStreak: view.bestStreak,
    gamesPlayed: GAMES.filter((g) => DIFFICULTIES.some((d) => combo(`${g.slug}.${d.id}`).plays > 0)).length,
    easyGames,
    hardGames,
    dualGames,
    combosPlayed: allCombos.filter((c) => c.plays > 0).length,
    hardPlays,
    hardAverage: hardPlays ? hardWeightedSum / hardPlays : 0,
    bestGamePlays,
    gamesWith5Plays,
    gamesWith20Plays,
    busiestDay: view.busiestDay,
    bestTotal: Math.max(0, ...allCombos.map((c) => c.best)),
    bestHardTotal: Math.max(0, ...hardCombos.map((c) => c.best)),
    gamesAt40,
    gamesAt45,
    hard45Games,
    ace: stats.ace ? 1 : 0,
    byGame,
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
      ...(d.game ? { game: d.game } : {}),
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
