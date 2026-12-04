import { describe, expect, it } from "vitest";
import { LAUNCH_DATE } from "@/lib/config";
import { addDays, dailyRng, dateKey, msUntilNextDay, mulberry32, puzzleNumber } from "@/lib/daily";

describe("dateKey: the day in Brasília", () => {
  it("is still the previous day until 03:00 UTC (midnight in Brasília)", () => {
    expect(dateKey(new Date("2026-12-04T02:59:59Z"))).toBe("2026-12-03");
    expect(dateKey(new Date("2026-12-04T03:00:00Z"))).toBe("2026-12-04");
  });

  it("crosses months and years", () => {
    expect(dateKey(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-31");
    expect(dateKey(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01-01");
  });
});

describe("addDays", () => {
  it.each([
    ["2026-12-31", 1, "2027-01-01"],
    ["2027-03-01", -1, "2027-02-28"],
    ["2028-02-28", 1, "2028-02-29"],
    ["2026-12-03", 0, "2026-12-03"],
    ["2026-12-03", -30, "2026-11-03"],
  ])("%s %+d = %s", (key, days, expected) => {
    expect(addDays(key, days as number)).toBe(expected);
  });
});

describe("puzzleNumber", () => {
  it("is 1 on launch day and counts up", () => {
    expect(puzzleNumber(LAUNCH_DATE)).toBe(1);
    expect(puzzleNumber(addDays(LAUNCH_DATE, 3))).toBe(4);
  });
});

describe("msUntilNextDay", () => {
  it("counts down to midnight in Brasília", () => {
    expect(msUntilNextDay(Date.parse("2026-12-04T02:59:00Z"))).toBe(60_000);
    expect(msUntilNextDay(Date.parse("2026-12-04T03:00:00Z"))).toBe(86_400_000);
  });
});

describe("seeded randomness", () => {
  it("mulberry32 repeats for the same seed and stays within [0, 1)", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("dailyRng differs by game, difficulty and day", () => {
    const first = (g: string, d: string, k: string) => dailyRng(g, d, k)();
    const base = first("tom", "facil", "2026-12-03");
    expect(first("tom", "facil", "2026-12-03")).toBe(base);
    expect(first("cor", "facil", "2026-12-03")).not.toBe(base);
    expect(first("tom", "dificil", "2026-12-03")).not.toBe(base);
    expect(first("tom", "facil", "2026-12-04")).not.toBe(base);
  });
});
