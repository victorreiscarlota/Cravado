import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/daily";
import { HISTORY_DAYS, mergeStats, profileView, readCloud, sameStats, type CloudStats } from "@/lib/cloud";
import type { Store } from "@/lib/storage";

const today = "2026-12-03";

function storeWith(days: Record<string, number[]>, game: "tom" | "cor" = "tom"): Store {
  return {
    daily: { [game]: { facil: Object.fromEntries(Object.entries(days).map(([k, r]) => [k, { rounds: r, done: r.length >= 5 }])) } },
    practice: {},
    prefs: {},
  };
}

const five = (s: number) => [s, s, s, s, s];

describe("mergeStats", () => {
  it("adds the whole local history on a first sign-in", () => {
    const merged = mergeStats(null, storeWith({ "2026-12-01": five(8), "2026-12-02": five(9) }), today);
    expect(merged.totals["tom.facil"]).toMatchObject({ n: 2, b: 450, t: 400 + 450 });
  });

  it("never counts a day twice, however often it merges", () => {
    const store = storeWith({ "2026-12-01": five(8), "2026-12-02": five(9) });
    const once = mergeStats(null, store, today);
    const twice = mergeStats(once, store, today);
    const thrice = mergeStats(twice, store, today);
    expect(thrice.totals["tom.facil"]).toEqual(once.totals["tom.facil"]);
    expect(sameStats(once, thrice)).toBe(true);
  });

  it("counts a new day once, and a day played on another device too", () => {
    const first = mergeStats(null, storeWith({ "2026-12-01": five(8) }), today);
    const later = mergeStats(first, storeWith({ "2026-12-01": five(8), "2026-12-03": five(6) }), today);
    expect(later.totals["tom.facil"]).toMatchObject({ n: 2, t: 400 + 300, b: 400 });
    // A fresh browser that only has today: the earlier day stays counted from the cloud
    const otherDevice = mergeStats(later, storeWith({ "2026-12-03": five(6) }), today);
    expect(otherDevice.totals["tom.facil"]).toEqual(later.totals["tom.facil"]);
  });

  it("ignores unfinished days", () => {
    const merged = mergeStats(null, storeWith({ "2026-12-02": [9, 9] }), today);
    expect(merged.totals["tom.facil"]).toBeUndefined();
  });

  it("keeps all-time totals but drops old days from the recent history", () => {
    const old = addDays(today, -HISTORY_DAYS - 5);
    const merged = mergeStats(null, storeWith({ [old]: five(7), [today]: five(9) }), today);
    expect(merged.totals["tom.facil"]?.n).toBe(2);
    expect(merged.recent["tom.facil"]?.split(",")).toHaveLength(1);
  });

  it("remembers a perfect round and the longest streak", () => {
    const merged = mergeStats(
      null,
      storeWith({ "2026-12-01": [10, 5, 5, 5, 5], "2026-12-02": five(5), "2026-12-03": five(5) }),
      today,
    );
    expect(merged.ace).toBe(true);
    expect(merged.bestStreak).toBe(3);
  });
});

describe("readCloud", () => {
  it.each([undefined, null, {}, { cravado: 1 }, { cravado: { v: 2, totals: {}, recent: {} } }, { cravado: { v: 1, totals: 3, recent: {} } }])(
    "rejects %j",
    (meta) => {
      expect(readCloud(meta as never)).toBeNull();
    },
  );

  it("reads a valid copy and fills a missing streak", () => {
    const c = readCloud({ cravado: { v: 1, totals: {}, recent: {} } });
    expect(c).toEqual({ v: 1, totals: {}, recent: {}, bestStreak: 0 });
  });
});

describe("sameStats", () => {
  it("ignores key order", () => {
    const a: CloudStats = { v: 1, totals: {}, recent: { "tom.facil": "1:400", "cor.facil": "1:300" }, bestStreak: 1 };
    const b: CloudStats = { v: 1, recent: { "cor.facil": "1:300", "tom.facil": "1:400" }, totals: {}, bestStreak: 1 };
    expect(sameStats(a, b)).toBe(true);
    expect(sameStats(null, b)).toBe(false);
  });
});

describe("profileView", () => {
  it("averages, counts and finds the current streak", () => {
    const stats = mergeStats(null, storeWith({ "2026-12-01": five(8), "2026-12-02": five(9), "2026-12-03": five(7) }), today);
    const view = profileView(stats, today, 7);
    expect(view.plays).toBe(3);
    expect(view.average).toBeCloseTo((40 + 45 + 35) / 3, 5);
    expect(view.streak).toBe(3);
    expect(view.daily).toHaveLength(7);
    expect(view.daily.at(-1)).toMatchObject({ key: today, count: 1, average: 35 });
  });

  it("keeps a streak alive until today is over", () => {
    const stats = mergeStats(null, storeWith({ "2026-12-01": five(8), "2026-12-02": five(9) }), today);
    expect(profileView(stats, today).streak).toBe(2);
    expect(profileView(stats, addDays(today, 1)).streak).toBe(0);
  });
});
