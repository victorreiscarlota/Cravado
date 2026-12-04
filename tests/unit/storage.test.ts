// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  anyStreak,
  bestDaily,
  dailyEntry,
  gameStreak,
  lastGame,
  markDailySent,
  preferredDifficulty,
  recordPractice,
  saveDailyRounds,
  setLastGame,
  setPreferredDifficulty,
  type Store,
} from "@/lib/storage";

const KEY = "cravado:v2";
/** What's saved, with the same defaults the app fills in when it reads. */
const read = (): Store => ({ daily: {}, practice: {}, prefs: {}, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") });

beforeEach(() => localStorage.clear());

describe("daily results", () => {
  it("saves rounds and answers together, done after five", () => {
    saveDailyRounds("centro", "facil", "2026-12-03", [9, 8], [{ x: 1, y: 2 }, { x: 3, y: 4 }]);
    let e = dailyEntry(read(), "centro", "facil", "2026-12-03");
    expect(e).toEqual({ rounds: [9, 8], done: false, answers: [{ x: 1, y: 2 }, { x: 3, y: 4 }] });
    saveDailyRounds("centro", "facil", "2026-12-03", [9, 8, 7, 6, 5], [1, 2, 3, 4, 5]);
    e = dailyEntry(read(), "centro", "facil", "2026-12-03");
    expect(e?.done).toBe(true);
    expect(e?.answers).toHaveLength(5);
  });

  it("keeps working without answers (saves from before the ranking)", () => {
    saveDailyRounds("tom", "facil", "2026-12-03", [9, 9, 9, 9, 9]);
    expect(dailyEntry(read(), "tom", "facil", "2026-12-03")).toEqual({ rounds: [9, 9, 9, 9, 9], done: true });
  });

  it("marks a sent challenge once, and leaves missing ones alone", () => {
    saveDailyRounds("tom", "facil", "2026-12-03", [9, 9, 9, 9, 9], [1, 2, 3, 4, 5]);
    markDailySent("tom", "facil", "2026-12-03");
    expect(dailyEntry(read(), "tom", "facil", "2026-12-03")?.sent).toBe(true);
    markDailySent("cor", "facil", "2026-12-03");
    expect(dailyEntry(read(), "cor", "facil", "2026-12-03")).toBeUndefined();
  });

  it("finds streaks and the best day", () => {
    for (const day of ["2026-12-01", "2026-12-02", "2026-12-03"]) saveDailyRounds("tom", "facil", day, [8, 8, 8, 8, 8]);
    saveDailyRounds("tom", "dificil", "2026-12-02", [9, 9, 9, 9, 9]);
    const store = read();
    expect(gameStreak(store, "tom", "2026-12-03")).toBe(3);
    expect(anyStreak(store, "2026-12-04")).toBe(3);
    expect(gameStreak(store, "tom", "2026-12-05")).toBe(0);
    expect(bestDaily(store, "tom", "dificil")).toBe(45);
  });
});

describe("preferences and practice", () => {
  it("remembers difficulty and last game", () => {
    expect(preferredDifficulty(read())).toBe("facil");
    setPreferredDifficulty("dificil");
    setLastGame("medida");
    expect(preferredDifficulty(read())).toBe("dificil");
    expect(lastGame(read())).toBe("medida");
  });

  it("ignores an unknown last game", () => {
    localStorage.setItem(KEY, JSON.stringify({ daily: {}, practice: {}, prefs: { lastGame: "xadrez" } }));
    expect(lastGame(read())).toBeNull();
  });

  it("counts practice plays and keeps the best", () => {
    recordPractice("cor", "facil", 30);
    recordPractice("cor", "facil", 42);
    recordPractice("cor", "facil", 35);
    expect(read().practice.cor?.facil).toEqual({ plays: 3, best: 42 });
  });

  it("survives corrupted storage", () => {
    localStorage.setItem(KEY, "{not json");
    setPreferredDifficulty("dificil");
    expect(preferredDifficulty(read())).toBe("dificil");
  });
});
