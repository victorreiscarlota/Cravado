// The ranking's storage, on Upstash Redis. Server only.
//
// Only finished daily challenges count, scored by the server itself (lib/rules), one entry
// per player, game, difficulty and day. Totals are kept in tenths of a point, like the
// profile. Everyone who plays signed in is on the board: under a neutral name ("Jogador 4821",
// no photo) until they choose to show the name and photo of their profile.
//
//   rk:day:{day}:{difficulty}:{game}   sorted set: today's total for each player (0–500)
//   rk:day:{day}:{difficulty}:all      sorted set: the day's totals summed over games
//   rk:avg:{difficulty}:{game}         sorted set: average daily total, once played MIN_GAME_DAYS
//   rk:avg:{difficulty}:all            sorted set: average over every daily, once MIN_ALL_DAYS
//   rk:u:{user}                        hash: count (.n) and sum (.t) behind each average
//   rk:optin                           set: players who chose to show their name and photo

import "server-only";
import { Redis } from "@upstash/redis";
import type { Difficulty } from "./config";
import { hash32 } from "./daily";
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
  /** The player chose to show their profile's name and photo; otherwise they show as `anonName`. */
  named: boolean;
}

/**
 * The name a player shows under until they choose their own: "Jogador" and four digits from
 * their account id, the same on every board and every day, and nothing that says who they are.
 */
export const anonName = (userId: string) => `Jogador ${1000 + (hash32(`cravado/jogador/${userId}`) % 9000)}`;

/** Competition ranking: equal scores share a place, the next place skips (1, 2, 2, 4). */
function ranked(rows: { userId: string; score: number }[]): Omit<Entry, "named">[] {
  return rows.map((r, i) => {
    let first = i;
    while (first > 0 && rows[first - 1].score === r.score) first--;
    return { ...r, rank: first + 1 };
  });
}

/** A board's best results (everyone who played), plus where the viewer stands. */
export async function readBoard(
  db: Redis,
  key: string,
  limit: number,
  viewer: string | null,
): Promise<{ rows: Entry[]; me: Entry | null; viewerNamed: boolean }> {
  const raw = await db.zrange<(string | number)[]>(key, 0, limit - 1, { rev: true, withScores: true });
  const top: { userId: string; score: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) top.push({ userId: String(raw[i]), score: Number(raw[i + 1]) });

  const ids = [...top.map((r) => r.userId), ...(viewer ? [viewer] : [])];
  const flags = ids.length ? ((await db.smismember(OPT_IN, ids)) as number[]) : [];
  const named = new Map(ids.map((id, i) => [id, flags[i] === 1]));
  const rows = ranked(top).map((r) => ({ ...r, named: named.get(r.userId) === true }));

  if (!viewer) return { rows, me: null, viewerNamed: false };
  const viewerNamed = named.get(viewer) === true;
  const shown = rows.find((r) => r.userId === viewer);
  if (shown) return { rows, me: shown, viewerNamed };
  const mine = await db.zscore(key, viewer);
  if (mine === null) return { rows, me: null, viewerNamed };
  // Further down than the board shows: one place after everyone with a higher score
  const score = Number(mine);
  const above = await db.zcount(key, `(${score}`, "+inf");
  return { rows, me: { userId: viewer, score, rank: above + 1, named: viewerNamed }, viewerNamed };
}

export async function setOptIn(db: Redis, userId: string, on: boolean) {
  if (on) await db.sadd(OPT_IN, userId);
  else await db.srem(OPT_IN, userId);
}

export async function isOptedIn(db: Redis, userId: string) {
  return (await db.sismember(OPT_IN, userId)) === 1;
}
