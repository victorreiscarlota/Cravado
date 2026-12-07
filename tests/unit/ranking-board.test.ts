import { describe, expect, it } from "vitest";
import { anonName, avgKey, dayKey, isOptedIn, OPT_IN, readBoard, setOptIn } from "@/lib/ranking";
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
    async zcount(key: string, min: string, max: string) {
      // ("(score", "+inf"): members strictly above the score
      expect(max).toBe("+inf");
      const above = Number(String(min).replace("(", ""));
      return sorted(key).filter(([, s]) => s > above).length;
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

async function board(scores: Record<string, number>, named: string[]) {
  const db = fakeRedis();
  for (const [u, s] of Object.entries(scores)) db.add(KEY, u, s);
  for (const u of named) await setOptIn(db, u, true);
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
  it("shows everyone who played, best first, marking who chose to show their name", async () => {
    const db = await board({ a: 480, b: 455, c: 430, d: 400 }, ["a", "c"]);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => [r.userId, r.rank, r.score, r.named])).toEqual([
      ["a", 1, 480, true],
      ["b", 2, 455, false],
      ["c", 3, 430, true],
      ["d", 4, 400, false],
    ]);
  });

  it("gives equal scores the same place and skips the next (1, 2, 2, 4)", async () => {
    const db = await board({ a: 480, b: 455, c: 455, d: 400 }, []);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 2, 4]);
  });

  it("stops at the limit", async () => {
    const scores = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`u${i}`, 500 - i]));
    const db = await board(scores, []);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows).toHaveLength(50);
    expect(rows[49].rank).toBe(50);
  });

  it("shows a new player their own row at once, under a neutral name until they choose theirs", async () => {
    const db = await board({ a: 480, me: 455 }, ["a"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.viewerNamed).toBe(false);
    expect(r.me).toMatchObject({ userId: "me", rank: 2, score: 455, named: false });
    expect(r.rows.map((row) => row.userId)).toEqual(["a", "me"]);
  });

  it("knows when the viewer shows their name", async () => {
    const db = await board({ a: 480, me: 455 }, ["me"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.viewerNamed).toBe(true);
    expect(r.me).toMatchObject({ rank: 2, named: true });
  });

  it("finds a viewer further down than the board shows, counting everyone above", async () => {
    const scores = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`u${i}`, 600 - i]));
    const db = await board({ ...scores, me: 100 }, ["u0", "u7"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.rows).toHaveLength(50);
    expect(r.me).toMatchObject({ rank: 61, score: 100, named: false });
  });

  it("has no row for a viewer who hasn't played", async () => {
    const db = await board({ a: 480 }, ["a"]);
    const r = await readBoard(db, KEY, 50, "me");
    expect(r.me).toBeNull();
  });

  it("is empty when nobody played", async () => {
    const db = fakeRedis();
    expect(await readBoard(db, KEY, 50, null)).toEqual({ rows: [], me: null, viewerNamed: false });
  });
});

describe("the neutral name", () => {
  it("is Jogador and four digits, the same every time for a player", () => {
    expect(anonName("user_2abc")).toMatch(/^Jogador \d{4}$/);
    expect(anonName("user_2abc")).toBe(anonName("user_2abc"));
  });

  it("tells players apart and says nothing about the account", () => {
    const names = new Set(Array.from({ length: 200 }, (_, i) => anonName(`user_${i}`)));
    expect(names.size).toBeGreaterThan(190);
    expect(anonName("user_2abc")).not.toContain("2abc");
  });
});

describe("showing a name", () => {
  it("takes effect at once, and a player who hides it stays on the board", async () => {
    const db = await board({ a: 480, b: 455 }, ["a", "b"]);
    expect(await isOptedIn(db, "b")).toBe(true);
    await setOptIn(db, "a", false);
    expect(await isOptedIn(db, "a")).toBe(false);
    const { rows } = await readBoard(db, KEY, 50, null);
    expect(rows.map((r) => [r.userId, r.rank, r.named])).toEqual([
      ["a", 1, false],
      ["b", 2, true],
    ]);
  });
});
