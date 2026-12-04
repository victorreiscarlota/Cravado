import { describe, expect, it } from "vitest";
import { clamp, closeness, fmt1, round1, sum, tier, verdict } from "@/lib/format";
import { totalTenths } from "@/lib/rules";

describe("closeness: points for a round", () => {
  it("is 10 when exact, 5 at the half error, 8 at half of that", () => {
    expect(closeness(0, 10)).toBe(10);
    expect(closeness(10, 10)).toBe(5);
    expect(closeness(5, 10)).toBe(8);
  });

  it("falls as the error grows and never goes below 0", () => {
    let prev = 10;
    for (let e = 0; e <= 1000; e += 7) {
      const s = closeness(e, 12);
      expect(s).toBeLessThanOrEqual(prev);
      expect(s).toBeGreaterThanOrEqual(0);
      prev = s;
    }
  });

  it("treats errors in either direction alike", () => {
    expect(closeness(-6, 10)).toBe(closeness(6, 10));
    expect(closeness(-6, 10, 1)).toBe(closeness(6, 10, 1));
  });

  it("counts a miss inside the margin as exact, and takes the margin off bigger ones", () => {
    expect(closeness(0.9, 10, 1)).toBe(10);
    expect(closeness(-1, 10, 1)).toBe(10);
    expect(closeness(6, 10, 1)).toBe(closeness(5, 10));
    expect(closeness(11, 10, 1)).toBe(5);
  });
});

describe("number helpers", () => {
  it("round1, sum and totalTenths agree with the profile's tenths", () => {
    expect(round1(4.25)).toBe(4.3);
    expect(sum([9.9, 9.9, 9.9, 9.9, 9.9])).toBe(49.5);
    expect(totalTenths([9.9, 9.9, 9.9, 9.9, 9.9])).toBe(495);
    expect(totalTenths([0.1, 0.2])).toBe(3);
  });

  it("clamp keeps within bounds", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it("fmt1 writes Brazilian decimals", () => {
    expect(fmt1(48.25)).toMatch(/^48,[23]$/);
    expect(fmt1(0)).toBe("0,0");
  });

  it("tier and verdict cover the whole range", () => {
    expect(tier(10)).toBe("great");
    expect(tier(6)).toBe("good");
    expect(tier(3)).toBe("meh");
    expect(tier(0)).toBe("bad");
    for (let t = 0; t <= 50; t += 0.5) expect(verdict(t)).toBeTruthy();
  });
});
