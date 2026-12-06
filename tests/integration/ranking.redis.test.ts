// The ranking's Redis script against a real database: run with `pnpm test:redis`.
// Skipped otherwise, so builds and the normal test run never touch the live data.
// Writes only on a fake day in the year 2000, with test-only players, and removes them.
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Redis } from "@upstash/redis";

// On with `pnpm test:redis` (pnpm names the running script) or RUN_REDIS_TESTS=1
const enabled = process.env.RUN_REDIS_TESTS === "1" || process.env.npm_lifecycle_event === "test:redis";

if (enabled && !process.env.KV_REST_API_URL) {
  // Local runs read the keys from .env.local; never printed
  try {
    for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = line.match(/^(KV_REST_API_URL|KV_REST_API_TOKEN)=(.*)$/);
      if (m) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
    }
  } catch {
    // No .env.local: the keys must come from the environment
  }
}

describe.skipIf(!enabled)("ranking on Redis", async () => {
  const lib = await import("@/lib/ranking");
  const { avgKey, dayKey, MIN_ALL_DAYS, MIN_GAME_DAYS, OPT_IN, readBoard, recordDaily, setOptIn } = lib;
  const PLAYERS = ["test_rk_alice", "test_rk_bob", "test_rk_carol"] as const;
  const [A, B, C] = PLAYERS;
  const day0 = "2000-01-01";
  const days = Array.from({ length: 12 }, (_, i) => `2000-01-${String(i + 1).padStart(2, "0")}`);
  const GAMES = ["tom", "cor", "medida", "chegada", "all"] as const;
  let db: Redis;

  const cleanup = async () => {
    await db.del(
      ...days.flatMap((d) => GAMES.map((g) => dayKey(d, "facil", g))),
      ...PLAYERS.map((u) => `rk:u:${u}`),
    );
    for (const g of GAMES) await db.zrem(avgKey("facil", g), ...PLAYERS);
    await db.srem(OPT_IN, ...PLAYERS);
  };

  beforeAll(async () => {
    const client = lib.redis();
    if (!client) throw new Error("RUN_REDIS_TESTS is set but KV_REST_API_URL / KV_REST_API_TOKEN are missing");
    db = client;
    await cleanup();
  });
  afterAll(async () => {
    await cleanup();
    expect(await db.keys("rk:*test_rk*")).toEqual([]);
  });

  it("records a challenge once per player and day", async () => {
    expect(await recordDaily(db, A, "tom", "facil", day0, 412)).toEqual({ added: true, total: 412 });
    expect(await recordDaily(db, A, "tom", "facil", day0, 499)).toEqual({ added: false, total: 412 });
  });

  it("sums the day's games on the overall board", async () => {
    await recordDaily(db, A, "cor", "facil", day0, 300);
    expect(Number(await db.zscore(dayKey(day0, "facil", "all"), A))).toBe(712);
  });

  it("shows everyone who played, ties sharing a place, names only where chosen", async () => {
    await recordDaily(db, B, "tom", "facil", day0, 455);
    await recordDaily(db, C, "tom", "facil", day0, 455);
    await setOptIn(db, B, true);
    const r = await readBoard(db, dayKey(day0, "facil", "tom"), 50, A);
    expect(r.rows.map((x) => x.rank)).toEqual([1, 1, 3]);
    expect(r.rows.filter((x) => x.named).map((x) => x.userId)).toEqual([B]);
    expect(r.me).toMatchObject({ rank: 3, score: 412, named: false });
    expect(r.viewerNamed).toBe(false);
  });

  it("ranks a game's average only after enough days", async () => {
    for (let i = 0; i < MIN_GAME_DAYS - 1; i++) await recordDaily(db, C, "medida", "facil", days[i], 400 + i * 10);
    expect(await db.zscore(avgKey("facil", "medida"), C)).toBeNull();
    await recordDaily(db, C, "medida", "facil", days[MIN_GAME_DAYS - 1], 400 + (MIN_GAME_DAYS - 1) * 10);
    expect(Number(await db.zscore(avgKey("facil", "medida"), C))).toBeCloseTo(420, 9);
  });

  it("ranks the overall average only after enough challenges", async () => {
    // C so far: 1 (tom) + 5 (medida)
    expect(await db.zscore(avgKey("facil", "all"), C)).toBeNull();
    for (let i = 0; i < MIN_ALL_DAYS - 6; i++) await recordDaily(db, C, "chegada", "facil", days[i], 300);
    const expected = (455 + 400 + 410 + 420 + 430 + 440 + 300 * (MIN_ALL_DAYS - 6)) / MIN_ALL_DAYS;
    expect(Number(await db.zscore(avgKey("facil", "all"), C))).toBeCloseTo(expected, 9);
  });

  it("keeps day boards only for a while", async () => {
    const ttl = await db.ttl(dayKey(day0, "facil", "tom"));
    expect(ttl).toBeGreaterThan(40 * 86_400);
    expect(ttl).toBeLessThanOrEqual(45 * 86_400);
  });
});
