import { describe, expect, it } from "vitest";
import { achievements } from "@/lib/achievements";
import { dayIndex, mergeStats, profileView, type CloudStats } from "@/lib/cloud";
import { GAMES } from "@/lib/games";
import {
  bestGameHighlight,
  GAME_PRECISION_TITLES,
  nextAchievementHighlight,
  nextDailyChallenge,
  todayPlayedCount,
} from "@/lib/highlights";
import type { Store } from "@/lib/storage";

const TODAY = "2026-12-08";
const five = (s: number) => [s, s, s, s, s];

function makeStore(daily: Store["daily"]): Store {
  return { daily, practice: {}, prefs: {} };
}

describe("profileView todayByGame and highlights", () => {
  it("tracks best score today per game across difficulties", () => {
    const store = makeStore({
      tom: {
        facil: { [TODAY]: { rounds: five(7), done: true } },
        dificil: { [TODAY]: { rounds: five(9), done: true } },
      },
      cor: {
        facil: {
          "2026-12-07": { rounds: five(8), done: true },
        },
      },
    });
    const stats = mergeStats(null, store, TODAY);
    const view = profileView(stats, TODAY);

    expect(view.todayByGame).toEqual({ tom: 45 });
    expect(todayPlayedCount(view)).toBe(1);
    expect(nextDailyChallenge(view)?.slug).toBe("cor");
  });

  it("returns null for nextDailyChallenge when all 10 games are completed today", () => {
    const daily: Store["daily"] = {};
    for (const g of GAMES) {
      daily[g.slug] = { facil: { [TODAY]: { rounds: five(8), done: true } } };
    }
    const stats = mergeStats(null, makeStore(daily), TODAY);
    const view = profileView(stats, TODAY);

    expect(todayPlayedCount(view)).toBe(GAMES.length);
    expect(nextDailyChallenge(view)).toBeNull();
  });

  it("identifies the player's strongest game with its precision title", () => {
    const d = dayIndex(TODAY);
    const cloud: CloudStats = {
      v: 1,
      totals: {
        "tom.facil": { n: 2, b: 400, t: 760, last: d }, // avg 38.0
        "angulo.facil": { n: 2, b: 460, t: 900, last: d }, // avg 45.0
        "angulo.dificil": { n: 1, b: 420, t: 420, last: d }, // weighted angulo avg = 44.0
      },
      recent: {
        "tom.facil": `${d}:380`,
        "angulo.facil": `${d}:460`,
      },
      bestStreak: 2,
    };
    const view = profileView(cloud, TODAY);
    const best = bestGameHighlight(view);

    expect(best).not.toBeNull();
    expect(best?.game.slug).toBe("angulo");
    expect(best?.title).toBe(GAME_PRECISION_TITLES.angulo);
    expect(best?.average).toBeCloseTo(44, 5);
    expect(best?.plays).toBe(3);
  });

  it("returns null for bestGameHighlight when there are no plays", () => {
    const stats = mergeStats(null, makeStore({}), TODAY);
    const view = profileView(stats, TODAY);
    expect(bestGameHighlight(view)).toBeNull();
  });

  it("picks the closest unearned achievement with progress first", () => {
    const d = dayIndex(TODAY);
    const cloud: CloudStats = {
      v: 1,
      totals: {
        "tom.facil": { n: 4, b: 400, t: 1600, last: d }, // 4/5 toward cinco & tom-5 (80%)
      },
      recent: {
        "tom.facil": `${d - 1}:400,${d}:400`,
      },
      bestStreak: 2,
    };
    const view = profileView(cloud, TODAY);
    const medals = achievements(cloud, view);
    const next = nextAchievementHighlight(medals);
    const locked = medals.filter((m) => !m.earned && m.progress > 0 && m.goal > 0);
    const maxRatio = Math.max(...locked.map((m) => m.progress / m.goal));

    expect(next).not.toBeNull();
    expect(next?.earned).toBe(false);
    expect(next?.progress).toBeGreaterThan(0);
    expect(next!.progress / next!.goal).toBeCloseTo(maxRatio, 5);
  });

  it("defines a precision title for every game", () => {
    for (const g of GAMES) {
      expect(GAME_PRECISION_TITLES[g.slug]).toBeTruthy();
    }
  });
});
