import { describe, expect, it } from "vitest";
import { avgKey, dayKey, isOptedIn, OPT_IN, readBoard, setOptIn } from "@/lib/ranking";
import type { Redis } from "@upstash/redis";

/** Just enough of Redis, in memory, for the board: sorted sets and one set. */
function fakeRedis() {
  const zsets = new Map<string, Map<string, number>>();
  const sets = new Map<string, Set<string>>();
  const zset = (k: string) => zsets.get(k) ?? zsets.set(k, new Map()).get(k)!;
  const set = (k: string) => sets.get(k) ?? sets.set(k, new Set()).get(k)!;
  const sorted = (k: string) => [...zset(k).entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? 1 : -1));
  const db = {
    add(key: string, member: string, score: number) {
      zset(key).set(member, score);
    },
    async zrange(key: string, a: number | string, b: number | string, opts: { rev?: boolean; withScores?: boolean; byScore?: boolean }) {
      const rows = sorted(key);
      if (opts.byScore) {
        // ("+inf", "(score") with rev: members strictly above the score
        const above = Number(String(b).replace("(", ""));
        return rows.filter(([, s]) => s > above).map(([m]) => m);
      }
      const slice = rows.slice(Number(a), Number(b) + 1);
      return opts.withScores ? slice.flatMap(([m, s]) => [m, s]) : slice.map(([m]) => m);
    },
    async zscore(key: string, member: string) {
      return zset(key).get(member) ?? null;
    },
    async smismember(key: string, members: string[]) {
      return members.map((m) => (set(key).has(m) ? 1 : 0));
    },
    async sismember(key: string, member: string) {
      return set(key).has(member) ? 1 : 0;
    },
    async sadd(key: string, member: string) {
      set(key).add(member);
      return 1;
    },
    async srem(key: string, member: string) {
      set(key).delete(member);
      return 1;
    },
  };
  return db as typeof db & Redis;
}

const KEY = dayKey("2026-12-03", "facil", "tom");

async function board(scores: Record<string, number>, optedIn: string[]) {
  const db = fakeRedis();
  for (const [u, s] of Object.entries(scores)) db.add(KEY, u, s);
  for (const u of optedIn) await setOptIn(db, u, true);
  return db;
}

describe("keys", () => {
  it("separate day, difficulty and game", () => {
    expect(dayKey("2026-12-03", "facil", "tom")).toBe("rk:day:2026-12-03:facil:tom");
    expect(dayKey("2026-12-03", "dificil", "all")).toBe("rk:day:2026-12-03:dificil:all");
    expect(avgKey("facil", "medida")).toBe("rk:avg:facil:medida");
    expect(OPT_IN).toBe("rk:optin");
  });
});

describe("readBoard", () => {
  it("shows only players who opted in, best first", async () => {
    const db = await board({ a: 480, b: 455, c: 430, d: 400 }, ["a", "c", "d"]);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => [r.userId, r.rank, r.score])).toEqual([
      ["a", 1, 480],
      ["c", 2, 430],
      ["d", 3, 400],
    ]);
  });

  it("gives equal scores the same place and skips the next (1, 2, 2, 4)", async () => {
    const db = await board({ a: 480, b: 455, c: 455, d: 400 }, ["a", "b", "c", "d"]);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("stops at the limit", async () => {
    const scores = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`u${i}`, 500 - i]));
    const db = await board(scores, Object.keys(scores));
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows).toHaveLength(50);
    expect(rows[49].rank).toBe(50);
  });

  it("shows a visible viewer their own row", async () => {
    const db = await board({ a: 480, me: 455 }, ["a", "me"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.viewerVisible).toBe(true);
    expect(r.me).toMatchObject({ userId: "me", rank: 2, score: 455 });
  });

  it("tells a hidden viewer where they would be, counting only visible players above", async () => {
    const db = await board({ a: 480, hidden: 470, b: 460, me: 455, c: 400 }, ["a", "b", "c"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.viewerVisible).toBe(false);
    expect(r.me).toMatchObject({ rank: 3, score: 455 });
    expect(r.rows.some((row) => row.userId === "me")).toBe(false);
  });

  it("finds a viewer further down than the board shows", async () => {
    const scores = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`u${i}`, 600 - i]));
    const db = await board({ ...scores, me: 100 }, [...Object.keys(scores), "me"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.rows).toHaveLength(50);
    expect(r.me).toMatchObject({ rank: 61, score: 100 });
  });

  it("has no row for a viewer who hasn't played", async () => {
    const db = await board({ a: 480 }, ["a"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.me).toBeNull();
  });

  it("is empty when nobody played", async () => {
    const db = fakeRedis();
    expect(await readBoard(db, KEY, 50, null)).toEqual({ rows: [], me: null, viewerVisible: false });
  });
});

describe("opting in and out", () => {
  it("takes effect at once", async () => {
    const db = await board({ a: 480, b: 455 }, ["a", "b"]);
    expect(await isOptedIn(db, "b")).toBe(true);
    await setOptIn(db, "a", false);
    expect(await isOptedIn(db, "a")).toBe(false);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => [r.userId, r.rank])).toEqual([["b", 1]]);
  });
});
