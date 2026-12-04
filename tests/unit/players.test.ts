import { describe, expect, it } from "vitest";
import { SIMULATED_PEAK, simulatedPlaying } from "@/lib/players";

// The local-development "playing now" curve: believable through the day, never above the peak.
const at = (hourInBrasilia: number, minute = 0) => new Date(Date.UTC(2026, 11, 4, (hourInBrasilia + 3) % 24, minute));

describe("simulated players (local development only)", () => {
  it("peaks at 200 in the evening and never goes above it", () => {
    const day = Array.from({ length: 24 * 60 }, (_, m) => simulatedPlaying(at(Math.floor(m / 60), m % 60)));
    expect(Math.max(...day)).toBeLessThanOrEqual(SIMULATED_PEAK);
    expect(Math.max(...day)).toBeGreaterThanOrEqual(190);
    expect(simulatedPlaying(at(21))).toBeGreaterThanOrEqual(185);
  });

  it("is quiet before dawn and busier at lunch and after school", () => {
    expect(simulatedPlaying(at(4))).toBeLessThan(25);
    expect(simulatedPlaying(at(12, 30))).toBeGreaterThan(simulatedPlaying(at(9)));
    expect(simulatedPlaying(at(17))).toBeGreaterThan(simulatedPlaying(at(12, 30)));
    expect(simulatedPlaying(at(21))).toBeGreaterThan(simulatedPlaying(at(17)));
  });

  it("moves a little minute to minute, never jumping", () => {
    for (let m = 0; m < 60; m++) {
      expect(Math.abs(simulatedPlaying(at(20, m)) - simulatedPlaying(at(20, m + 1 > 59 ? 59 : m + 1)))).toBeLessThan(20);
    }
  });
});
