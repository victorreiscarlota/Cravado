"use client";

import { useMemo, useSyncExternalStore } from "react";
import { DIFFICULTIES, ROUNDS, type Difficulty } from "./config";
import { addDays } from "./daily";
import { GAMES, type GameSlug } from "./games";

// Everything lives in this browser's localStorage: no accounts, no server.

const KEY = "cravado:v2";

export interface DailyEntry {
  rounds: number[];
  done: boolean;
  /** Each round's answer, for the ranking's server to score again. Missing in saves from before it. */
  answers?: unknown[];
  /** The finished challenge reached the ranking (or was turned away for good): don't send it again. */
  sent?: boolean;
}

export interface PracticeEntry {
  plays: number;
  best: number;
}

type ByDifficulty<T> = Partial<Record<Difficulty, T>>;

export interface Store {
  /** daily[game][difficulty][YYYY-MM-DD] */
  daily: Partial<Record<GameSlug, ByDifficulty<Record<string, DailyEntry>>>>;
  practice: Partial<Record<GameSlug, ByDifficulty<PracticeEntry>>>;
  prefs: { difficulty?: Difficulty; lastGame?: GameSlug };
}

const empty = (): Store => ({ daily: {}, practice: {}, prefs: {} });

function parse(raw: string): Store {
  if (!raw) return empty();
  try {
    const data = JSON.parse(raw) as Partial<Store>;
    return { daily: data.daily ?? {}, practice: data.practice ?? {}, prefs: data.prefs ?? {} };
  } catch {
    return empty();
  }
}

function readRaw(): string {
  try {
    return localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

const listeners = new Set<() => void>();

function write(store: Store) {
  try {
    localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    // Private mode or storage disabled: the game still works, it just won't remember.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** The saved progress, or `null` during server render / before hydration. */
export function useStore(): Store | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null);
  return useMemo(() => (raw === null ? null : parse(raw)), [raw]);
}

export function preferredDifficulty(store: Store | null): Difficulty {
  return store?.prefs.difficulty ?? "facil";
}

export function setPreferredDifficulty(difficulty: Difficulty) {
  const store = parse(readRaw());
  store.prefs.difficulty = difficulty;
  write(store);
}

/** The game this browser opened most recently, or `null` before the first one. */
export function lastGame(store: Store | null): GameSlug | null {
  const slug = store?.prefs.lastGame;
  return slug && GAMES.some((g) => g.slug === slug) ? slug : null;
}

export function setLastGame(slug: GameSlug) {
  const store = parse(readRaw());
  if (store.prefs.lastGame === slug) return;
  store.prefs.lastGame = slug;
  write(store);
}

export function saveDailyRounds(
  slug: GameSlug,
  difficulty: Difficulty,
  key: string,
  rounds: number[],
  answers?: unknown[],
) {
  const store = parse(readRaw());
  const game = store.daily[slug] ?? {};
  const byDay = game[difficulty] ?? {};
  byDay[key] = { rounds, done: rounds.length >= ROUNDS, ...(answers ? { answers } : {}) };
  game[difficulty] = byDay;
  store.daily[slug] = game;
  write(store);
}

/** Marks a finished daily as handled by the ranking, so it isn't sent again. */
export function markDailySent(slug: GameSlug, difficulty: Difficulty, key: string) {
  const store = parse(readRaw());
  const entry = store.daily[slug]?.[difficulty]?.[key];
  if (!entry || entry.sent) return;
  entry.sent = true;
  write(store);
}

export function recordPractice(slug: GameSlug, difficulty: Difficulty, total: number) {
  const store = parse(readRaw());
  const game = store.practice[slug] ?? {};
  const prev = game[difficulty] ?? { plays: 0, best: 0 };
  game[difficulty] = { plays: prev.plays + 1, best: Math.max(prev.best, total) };
  store.practice[slug] = game;
  write(store);
}

// ---------- Derived stats ----------

export function dailyEntry(
  store: Store | null,
  slug: GameSlug,
  difficulty: Difficulty,
  key: string | null,
): DailyEntry | undefined {
  if (!store || !key) return undefined;
  return store.daily[slug]?.[difficulty]?.[key];
}

const doneOn = (store: Store, slug: GameSlug, key: string) =>
  DIFFICULTIES.some((d) => store.daily[slug]?.[d.id]?.[key]?.done === true);

function countBack(today: string, playedOn: (key: string) => boolean): number {
  // A streak survives until the end of today: if today isn't played yet, count from yesterday.
  let day = playedOn(today) ? today : addDays(today, -1);
  let streak = 0;
  while (playedOn(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}

/** Days in a row this game was finished (either difficulty). */
export function gameStreak(store: Store, slug: GameSlug, today: string): number {
  return countBack(today, (key) => doneOn(store, slug, key));
}

/** Days in a row with at least one finished game. */
export function anyStreak(store: Store, today: string): number {
  return countBack(today, (key) => (Object.keys(store.daily) as GameSlug[]).some((slug) => doneOn(store, slug, key)));
}

export function bestDaily(store: Store, slug: GameSlug, difficulty: Difficulty): number {
  let best = 0;
  for (const entry of Object.values(store.daily[slug]?.[difficulty] ?? {})) {
    if (entry.done) best = Math.max(best, entry.rounds.reduce((a, b) => a + b, 0));
  }
  return Math.round(best * 10) / 10;
}
