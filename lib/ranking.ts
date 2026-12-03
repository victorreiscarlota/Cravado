// The ranking's storage, on Upstash Redis. Server only.
//
// Only finished daily challenges count, scored by the server itself (lib/rules), one entry
// per player, game, difficulty and day. Totals are kept in tenths of a point, like the
// profile. Everyone's results are stored; only players who opted in are shown.
//
//   rk:day:{day}:{difficulty}:{game}   sorted set: today's total for each player (0–500)
//   rk:day:{day}:{difficulty}:all      sorted set: the day's totals summed over games
//   rk:avg:{difficulty}:{game}         sorted set: average daily total, once played MIN_GAME_DAYS
//   rk:avg:{difficulty}:all            sorted set: average over every daily, once MIN_ALL_DAYS
//   rk:u:{user}                        hash: count (.n) and sum (.t) behind each average
//   rk:optin                           set: players who chose to appear

import "server-only";
import { Redis } from "@upstash/redis";
import type { Difficulty } from "./config";
import type { GameSlug } from "./games";

/** Days a game needs before its all-time average is ranked, so one lucky day can't top it. */
export const MIN_GAME_DAYS = 5;
/** Daily challenges, over all games, before the overall average is ranked. */
export const MIN_ALL_DAYS = 10;
/** Day boards are kept this long. */
const DAY_TTL_SECONDS = 45 * 86_400;

export type Board = GameSlug | "all";
export type Scope = "day" | "avg";

let client: Redis | null = null;

/** The Redis client, or null where the database isn't configured (local builds, previews without it). */
export function redis(): Redis | null {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  client ??= new Redis({ url, token });
  return client;
}

export const dayKey = (day: string, difficulty: Difficulty, board: Board) => `rk:day:${day}:${difficulty}:${board}`;
export const avgKey = (difficulty: Difficulty, board: Board) => `rk:avg:${difficulty}:${board}`;
const userKey = (userId: string) => `rk:u:${userId}`;
export const OPT_IN = "rk:optin";

// One atomic step, so a challenge can never count twice and the averages always match
// their counts. Returns [1, total] when recorded, or [0, earlier total] if already there.
const RECORD = `
local added = redis.call('ZADD', KEYS[1], 'NX', ARGV[2], ARGV[1])
if added == 0 then
  return {0, redis.call('ZSCORE', KEYS[1], ARGV[1])}
end
redis.call('EXPIRE', KEYS[1], ARGV[7])
redis.call('ZINCRBY', KEYS[2], ARGV[2], ARGV[1])
redis.call('EXPIRE', KEYS[2], ARGV[7])
local n = redis.call('HINCRBY', KEYS[3], ARGV[3] .. '.n', 1)
local t = redis.call('HINCRBY', KEYS[3], ARGV[3] .. '.t', ARGV[2])
if n >= tonumber(ARGV[5]) then redis.call('ZADD', KEYS[4], t / n, ARGV[1]) end
local an = redis.call('HINCRBY', KEYS[3], ARGV[4] .. '.n', 1)
local at = redis.call('HINCRBY', KEYS[3], ARGV[4] .. '.t', ARGV[2])
if an >= tonumber(ARGV[6]) then redis.call('ZADD', KEYS[5], at / an, ARGV[1]) end
return {1, ARGV[2]}
`;

/** Records a finished, server-scored daily. `added` is false if this one was already in. */
export async function recordDaily(
  db: Redis,
  userId: string,
  slug: GameSlug,
  difficulty: Difficulty,
  day: string,
  total: number,
): Promise<{ added: boolean; total: number }> {
  const [added, stored] = (await db.eval(
    RECORD,
    [dayKey(day, difficulty, slug), dayKey(day, difficulty, "all"), userKey(userId), avgKey(difficulty, slug), avgKey(difficulty, "all")],
    [userId, String(total), `${difficulty}.${slug}`, `${difficulty}.all`, String(MIN_GAME_DAYS), String(MIN_ALL_DAYS), String(DAY_TTL_SECONDS)],
  )) as [number, string | number];
  return { added: added === 1, total: Number(stored) };
}

export interface Entry {
  userId: string;
  /** Tenths of a point: a total for day boards, an average for all-time ones. */
  score: number;
  rank: number;
}

/** How many of the best results are looked at to fill a board with players who opted in. */
const SCAN = 300;

/** Competition ranking: equal scores share a place, the next place skips (1, 2, 2, 4). */
function ranked(rows: { userId: string; score: number }[], offset = 0): Entry[] {
  return rows.map((r, i) => {
    let first = i;
    while (first > 0 && rows[first - 1].score === r.score) first--;
    return { ...r, rank: offset + first + 1 };
  });
}

/** The best results on a board among players who opted in, plus where the viewer stands. */
export async function readBoard(
  db: Redis,
  key: string,
  limit: number,
  viewer: string | null,
): Promise<{ rows: Entry[]; me: Entry | null; viewerVisible: boolean }> {
  const raw = await db.zrange<(string | number)[]>(key, 0, SCAN - 1, { rev: true, withScores: true });
  const all: { userId: string; score: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) all.push({ userId: String(raw[i]), score: Number(raw[i + 1]) });

  const flags = all.length ? ((await db.smismember(OPT_IN, all.map((r) => r.userId))) as number[]) : [];
  const visible = all.filter((_, i) => flags[i] === 1);
  const rows = ranked(visible).slice(0, limit);

  if (!viewer) return { rows, me: null, viewerVisible: false };
  const viewerVisible = (await db.sismember(OPT_IN, viewer)) === 1;
  const mine = await db.zscore(key, viewer);
  if (mine === null) return { rows, me: null, viewerVisible };
  const score = Number(mine);
  // Already on the board: the same row. Further down: count the visible players above.
  const shown = ranked(visible).find((r) => r.userId === viewer);
  if (shown) return { rows, me: shown, viewerVisible };
  const above = await db.zrange<string[]>(key, "+inf", `(${score}`, { byScore: true, rev: true });
  const aboveFlags = above.length ? ((await db.smismember(OPT_IN, above)) as number[]) : [];
  const rank = aboveFlags.filter((f) => f === 1).length + 1;
  return { rows, me: { userId: viewer, score, rank }, viewerVisible };
}

export async function setOptIn(db: Redis, userId: string, on: boolean) {
  if (on) await db.sadd(OPT_IN, userId);
  else await db.srem(OPT_IN, userId);
}

export async function isOptedIn(db: Redis, userId: string) {
  return (await db.sismember(OPT_IN, userId)) === 1;
}
