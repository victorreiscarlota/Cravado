import { describe, expect, it } from "vitest";
import {
  ACHIEVEMENT_IDS,
  achievementGame,
  achievements,
  MAX_SHOWCASE_BADGES,
  prestigeBadges,
  RARITY_META,
  showcaseBadges,
  type AchievementId,
} from "@/lib/achievements";
import { dayIndex, profileView, type CloudStats, type ComboKey } from "@/lib/cloud";
import { GAMES } from "@/lib/games";
import { readProfile } from "@/lib/profile";

const TODAY = "2026-12-07";

function makeStats(overrides: Partial<CloudStats> = {}): CloudStats {
  return {
    v: 1,
    totals: {},
    recent: {},
    bestStreak: 0,
    ...overrides,
  };
}

describe("achievements & rarities", () => {
  it("defines exactly 100 unique achievements spanning all four rarity tiers and all 10 games", () => {
    const stats = makeStats();
    const list = achievements(stats, profileView(stats, TODAY));
    expect(list).toHaveLength(100);
    expect(ACHIEVEMENT_IDS).toHaveLength(100);
    expect(new Set(ACHIEVEMENT_IDS).size).toBe(100);
    const byRarity = new Set(list.map((a) => a.rarity));
    expect([...byRarity].sort()).toEqual(["comum", "epico", "lendario", "raro"]);
    expect(list.filter((a) => Boolean(a.game))).toHaveLength(40);
    for (const g of GAMES) {
      expect(list.filter((a) => a.game === g.slug)).toHaveLength(4);
      expect(achievementGame(`${g.slug}-d48`)).toBe(g.slug);
    }
    expect(achievementGame("perfeicao")).toBeNull();
    expect(list.every((a) => !a.earned)).toBe(true);
  });

  it("unlocks harder epic & legendary score, average, and hard-mode achievements accurately", () => {
    const d = dayIndex(TODAY);
    const totals: CloudStats["totals"] = {};
    const recent: CloudStats["recent"] = {};
    // 10 games x 2 difficulties = 20 challenges on a single day; 5 hard games >= 47, 1 perfect 50
    GAMES.forEach((g, i) => {
      const easyKey = `${g.slug}.facil` as ComboKey;
      const hardKey = `${g.slug}.dificil` as ComboKey;
      const easyBest = i === 0 ? 500 : 450;
      const hardBest = i < 5 ? 475 : 420;
      totals[easyKey] = { n: 15, b: easyBest, t: 15 * 445, last: d };
      totals[hardKey] = { n: 12, b: hardBest, t: 12 * 445, last: d };
      recent[easyKey] = `${d}:${easyBest}`;
      recent[hardKey] = `${d}:${hardBest}`;
    });
    const stats = makeStats({ totals, recent, bestStreak: 100, ace: true });
    const list = achievements(stats, profileView(stats, TODAY));
    const earnedIds = new Set(list.filter((a) => a.earned).map((a) => a.id));

    for (const id of [
      "dez-de-dez",
      "casca-grossa",
      "maratona",
      "precisao-bruta",
      "constante",
      "regular-dificil",
      "duzentos",
      "seq100",
      "mestre-dificil",
      "quase-perfeito",
      "perfeicao",
      "lenda",
      "cravou",
      "todos-modos",
      "polivalente-10",
      "veterano-todos",
      "tom-5",
      "tom-44",
      "tom-d45",
    ] satisfies AchievementId[]) {
      expect(earnedIds.has(id), `expected ${id} to be earned`).toBe(true);
    }

    // Earned medals are ordered rarest first (lendario -> epico -> raro -> comum)
    const earned = list.filter((a) => a.earned);
    for (let i = 1; i < earned.length; i++) {
      expect(RARITY_META[earned[i - 1].rarity].rank).toBeGreaterThanOrEqual(RARITY_META[earned[i].rarity].rank);
    }
  });

  it("gates average-based achievements (constante, lenda) behind minimum play counts", () => {
    const d = dayIndex(TODAY);
    // High average (46.0) but only 10 plays: neither constante (20+) nor lenda (50+) unlocks yet
    const stats = makeStats({
      totals: { "tom.facil": { n: 10, b: 480, t: 4600, last: d } },
      recent: { "tom.facil": `${d}:480` },
    });
    const list = achievements(stats, profileView(stats, TODAY));
    expect(list.find((a) => a.id === "constante")?.earned).toBe(false);
    expect(list.find((a) => a.id === "lenda")?.earned).toBe(false);
    expect(list.find((a) => a.id === "precisao-bruta")?.earned).toBe(false); // easy 48 doesn't count as hard 47
  });

  it("builds prestige and showcase badge collections (auto-rare fallback and pinned up to 4)", () => {
    const d = dayIndex(TODAY);
    const stats = makeStats({
      totals: {
        "tom.dificil": { n: 1, b: 495, t: 495, last: d },
      },
      recent: { "tom.dificil": `${d}:495` },
      ace: true,
    });
    const list = achievements(stats, profileView(stats, TODAY));
    const rare = prestigeBadges(list);
    // Must exclude "comum" (primeiro, afiado) and include rare/epic/legendary
    expect(rare.every((b) => b.rarity !== "comum")).toBe(true);
    expect(rare[0].rarity).toBe("lendario");
    expect(rare.some((b) => b.id === "quase-perfeito")).toBe(true);
    expect(rare.some((b) => b.id === "tom-d48")).toBe(true);

    // Auto showcase picks top rare/epic/legendary badges up to MAX_SHOWCASE_BADGES
    const auto = showcaseBadges(list, []);
    expect(auto.length).toBeLessThanOrEqual(MAX_SHOWCASE_BADGES);
    expect(auto[0].rarity).toBe("lendario");

    // Explicit pinned list respects order, skips unearned/dupes, caps at MAX_SHOWCASE_BADGES
    const pinned = showcaseBadges(list, ["cravou", "perfeicao", "primeiro", "cravou", "cirurgico", "precisao-bruta", "quase-perfeito"]);
    expect(pinned.map((b) => b.id)).toEqual(["cravou", "primeiro", "cirurgico", "precisao-bruta"]);
  });

  it("reads both legacy single badge and multi-badge collections from profile metadata", () => {
    const legacy = readProfile({ perfil: { badge: "cirurgico" } });
    expect(legacy.badge).toBe("cirurgico");
    expect(legacy.badges).toEqual(["cirurgico"]);

    const multi = readProfile({
      perfil: { badges: ["perfeicao", "lenda", "lenda", "nao-existe", "cravou", "seq100", "primeiro"] },
    });
    expect(multi.badges).toEqual(["perfeicao", "lenda", "cravou", "seq100"]);
    expect(multi.badge).toBe("perfeicao");
  });
});
