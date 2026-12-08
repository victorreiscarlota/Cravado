// Stats that follow a signed-in player across devices.
//
// The full history (every round) stays in this browser's localStorage. A compact
// copy goes into the player's Clerk account (`unsafeMetadata.cravado`), which is
// limited to a few KB, so it keeps:
//   - all-time totals per game and difficulty (plays, best, sum), and
//   - the daily totals of the last HISTORY_DAYS days, for the chart and streaks.
// Plain data and pure functions, safe on server and client.

import { DIFFICULTIES, LAUNCH_DATE, type Difficulty } from "./config";
import { addDays } from "./daily";
import { GAMES, type GameSlug } from "./games";
import type { Store } from "./storage";

export const HISTORY_DAYS = 60;

export type ComboKey = `${GameSlug}.${Difficulty}`;

/** All-time numbers for one game and difficulty. Scores are stored in tenths of a point. */
export interface ComboTotals {
  /** Challenges finished. */
  n: number;
  /** Best total, in tenths. */
  b: number;
  /** Sum of totals, in tenths. */
  t: number;
  /** Last day index counted into these totals. */
  last: number;
}

export interface CloudStats {
  v: 1;
  totals: Partial<Record<ComboKey, ComboTotals>>;
  /** Recent daily totals per combo, "day:tenths" pairs joined by commas. */
  recent: Partial<Record<ComboKey, string>>;
  /** Longest streak seen, in days. */
  bestStreak: number;
  /** Whether any round, on any device, ever scored a perfect 10. Once true, stays true. */
  ace?: boolean;
}

export const COMBOS: ComboKey[] = GAMES.flatMap((g) => DIFFICULTIES.map((d) => `${g.slug}.${d.id}` as ComboKey));

const MS_PER_DAY = 86_400_000;
const LAUNCH = Date.parse(`${LAUNCH_DATE}T00:00:00Z`);

/** Days since launch: 0 on launch day. */
export const dayIndex = (key: string) => Math.round((Date.parse(`${key}T00:00:00Z`) - LAUNCH) / MS_PER_DAY);
export const dayKey = (index: number) => addDays(LAUNCH_DATE, index);

type History = Map<ComboKey, Map<number, number>>;

function parseRecent(value: string | undefined): Map<number, number> {
  const out = new Map<number, number>();
  for (const pair of (value ?? "").split(",")) {
    const [d, t] = pair.split(":").map(Number);
    if (Number.isInteger(d) && Number.isFinite(t)) out.set(d, t);
  }
  return out;
}

const formatRecent = (days: Map<number, number>) =>
  [...days.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([d, t]) => `${d}:${t}`)
    .join(",");

/** Reads the cloud copy from a Clerk user's metadata, tolerating anything malformed. */
export function readCloud(metadata: Record<string, unknown> | undefined | null): CloudStats | null {
  const raw = metadata?.cravado as Partial<CloudStats> | undefined;
  if (!raw || raw.v !== 1 || typeof raw.totals !== "object" || typeof raw.recent !== "object") return null;
  return {
    v: 1,
    totals: raw.totals ?? {},
    recent: raw.recent ?? {},
    bestStreak: typeof raw.bestStreak === "number" ? raw.bestStreak : 0,
    ...(raw.ace === true ? { ace: true } : {}),
  };
}

/** A perfect round in this browser: 10 points, the most a round can give. */
function localAce(store: Store | null): boolean {
  if (!store) return false;
  for (const byDifficulty of Object.values(store.daily)) {
    for (const byDay of Object.values(byDifficulty ?? {})) {
      for (const entry of Object.values(byDay ?? {})) {
        if (entry.rounds.some((r) => r >= 10)) return true;
      }
    }
  }
  return false;
}

/** Finished daily totals in this browser, in tenths, by combo and day. */
function localHistory(store: Store | null): History {
  const out: History = new Map();
  if (!store) return out;
  for (const combo of COMBOS) {
    const [slug, difficulty] = combo.split(".") as [GameSlug, Difficulty];
    const days = new Map<number, number>();
    for (const [key, entry] of Object.entries(store.daily[slug]?.[difficulty] ?? {})) {
      if (!entry.done) continue;
      days.set(dayIndex(key), Math.round(entry.rounds.reduce((a, b) => a + b, 0) * 10));
    }
    if (days.size) out.set(combo, days);
  }
  return out;
}

function longestRun(days: Set<number>): number {
  let best = 0;
  for (const d of days) {
    if (days.has(d - 1)) continue;
    let run = 1;
    while (days.has(d + run)) run++;
    best = Math.max(best, run);
  }
  return best;
}

/**
 * Combines the cloud copy with this browser's results. Days already counted in the cloud
 * totals are never counted twice; on a first sign-in, the whole local history is added.
 */
export function mergeStats(cloud: CloudStats | null, store: Store | null, today: string): CloudStats {
  const local = localHistory(store);
  const oldest = dayIndex(today) - HISTORY_DAYS + 1;
  const totals: CloudStats["totals"] = {};
  const recent: CloudStats["recent"] = {};
  const playedDays = new Set<number>();

  for (const combo of COMBOS) {
    const days = parseRecent(cloud?.recent[combo]);
    for (const [d, t] of local.get(combo) ?? []) if (!days.has(d)) days.set(d, t);

    // A combo the cloud has never seen counts every local day, however old.
    const prev = cloud?.totals[combo] ?? { n: 0, b: 0, t: 0, last: -1_000_000 };
    const next = { ...prev };
    for (const [d, t] of [...days.entries()].sort((a, b) => a[0] - b[0])) {
      if (d <= prev.last) continue;
      next.n += 1;
      next.t += t;
      next.b = Math.max(next.b, t);
      next.last = d;
    }
    if (next.n > 0) totals[combo] = next;

    const kept = new Map([...days].filter(([d]) => d >= oldest));
    kept.forEach((_, d) => playedDays.add(d));
    if (kept.size) recent[combo] = formatRecent(kept);
  }

  const ace = cloud?.ace === true || localAce(store);
  return {
    v: 1,
    totals,
    recent,
    bestStreak: Math.max(cloud?.bestStreak ?? 0, longestRun(playedDays)),
    ...(ace ? { ace: true } : {}),
  };
}

/** JSON with object keys sorted, so two copies compare equal whatever order the server returns keys in. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined && v !== null);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export const sameStats = (a: CloudStats | null, b: CloudStats) => a !== null && stable(a) === stable(b);

// ---------- What the profile shows ----------

export interface ComboView {
  plays: number;
  best: number;
  average: number;
}

export interface ProfileView {
  plays: number;
  average: number;
  streak: number;
  bestStreak: number;
  daysPlayed: number;
  /** Most challenges finished on a single day, within the recent history. */
  busiestDay: number;
  byCombo: Record<ComboKey, ComboView>;
  /** Best finished score today (out of MAX_SCORE) per game, across difficulties. */
  todayByGame: Partial<Record<GameSlug, number>>;
  /** Oldest first: the last `days` days, with the average total of the challenges finished that day. */
  daily: { key: string; count: number; average: number | null }[];
}

export function profileView(stats: CloudStats, today: string, days = 30): ProfileView {
  const byCombo = {} as Record<ComboKey, ComboView>;
  let plays = 0;
  let sum = 0;
  const perDay = new Map<number, { count: number; sum: number }>();
  const todayIndex = dayIndex(today);
  const todayByGame: Partial<Record<GameSlug, number>> = {};

  for (const combo of COMBOS) {
    const slug = combo.split(".")[0] as GameSlug;
    const t = stats.totals[combo];
    byCombo[combo] = t ? { plays: t.n, best: t.b / 10, average: t.t / t.n / 10 } : { plays: 0, best: 0, average: 0 };
    plays += t?.n ?? 0;
    sum += t?.t ?? 0;
    for (const [d, v] of parseRecent(stats.recent[combo])) {
      const cur = perDay.get(d) ?? { count: 0, sum: 0 };
      perDay.set(d, { count: cur.count + 1, sum: cur.sum + v });
      if (d === todayIndex) {
        const score = v / 10;
        const prev = todayByGame[slug];
        if (prev === undefined || score > prev) todayByGame[slug] = score;
      }
    }
  }

  let start = perDay.has(todayIndex) ? todayIndex : todayIndex - 1;
  let streak = 0;
  while (perDay.has(start)) {
    streak++;
    start--;
  }

  const daily = Array.from({ length: days }, (_, i) => {
    const d = todayIndex - (days - 1) + i;
    const entry = perDay.get(d);
    return { key: dayKey(d), count: entry?.count ?? 0, average: entry ? entry.sum / entry.count / 10 : null };
  });

  return {
    plays,
    average: plays ? sum / plays / 10 : 0,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    daysPlayed: perDay.size,
    busiestDay: Math.max(0, ...[...perDay.values()].map((d) => d.count)),
    byCombo,
    todayByGame,
    daily,
  };
}
