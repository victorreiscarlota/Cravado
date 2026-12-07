import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Redis } from "@upstash/redis";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  getUserList: vi.fn(),
}));

vi.mock("next/cache", () => ({ cacheLife: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({
  createClerkClient: () => ({
    users: {
      getUser: mocks.getUser,
      getUserList: mocks.getUserList,
    },
  }),
}));

import {
  buildPublicProfile,
  buildPublicSummary,
  DIRECTORY_SCAN_LIMIT,
  fetchPublicProfile,
  isValidUserId,
  normalizeSearch,
  publicDisplayName,
  rankSearchMatches,
  searchOptedInPlayers,
  type ClerkUserLike,
} from "@/lib/public-profile";
import { dayIndex } from "@/lib/cloud";

const TODAY = "2026-12-07";

function makeUser(overrides: Partial<ClerkUserLike> = {}): ClerkUserLike {
  const d = dayIndex(TODAY);
  return {
    id: "user_2abcDEF123456789",
    firstName: "João",
    lastName: "Silva",
    username: "joaos",
    hasImage: true,
    imageUrl: "https://img.clerk.test/joao.jpg",
    createdAt: Date.parse("2026-11-10T12:00:00Z"),
    unsafeMetadata: {
      perfil: {
        bio: "Fã de música",
        city: "Curitiba",
        banner: "tom",
        tint: "tom",
        avatar: "iniciais",
        favorite: "tom",
        badges: ["cirurgico", "primeiro"],
      },
      cravado: {
        v: 1,
        totals: {
          "tom.facil": { n: 5, b: 480, t: 2200, last: d },
        },
        recent: {
          "tom.facil": `${d}:480`,
        },
        bestStreak: 4,
        ace: true,
      },
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("public profile helpers", () => {
  it("validates Clerk user IDs strictly", () => {
    expect(isValidUserId("user_2abcDEF123456789")).toBe(true);
    expect(isValidUserId("user_short")).toBe(false);
    expect(isValidUserId("admin_123456789012")).toBe(false);
    expect(isValidUserId("user_1234567890/../etc")).toBe(false);
    expect(isValidUserId("")).toBe(false);
  });

  it("normalizes Portuguese diacritics and spacing for search", () => {
    expect(normalizeSearch("  João   Ávila  ")).toBe("joao avila");
    expect(normalizeSearch("MÁRCIA Ção")).toBe("marcia cao");
  });

  it("builds public display names without ever leaking emails", () => {
    expect(publicDisplayName({ firstName: "Ana", lastName: "Paula", username: "anap" })).toBe("Ana Paula");
    expect(publicDisplayName({ firstName: "", lastName: "", username: "cravador" })).toBe("cravador");
    expect(publicDisplayName({ firstName: null, lastName: null, username: null })).toBe("Jogador");
  });

  it("builds a complete public profile with stats, medals, and showcase badges", () => {
    const user = makeUser();
    const profile = buildPublicProfile(user, TODAY);
    expect(profile.id).toBe(user.id);
    expect(profile.name).toBe("João Silva");
    expect(profile.image).toBe("https://img.clerk.test/joao.jpg");
    expect(profile.since).toBe("2026-11-10T12:00:00.000Z");
    expect(profile.info.city).toBe("Curitiba");
    expect(profile.view.plays).toBe(5);
    expect(profile.view.average).toBeCloseTo(44, 1);
    expect(profile.medals).toHaveLength(100);
    expect(profile.medals.find((m) => m.id === "cirurgico")?.earned).toBe(true);
    expect(profile.badges.map((b) => b.id)).toEqual(["cirurgico", "primeiro"]);
  });

  it("handles players with zero plays gracefully", () => {
    const profile = buildPublicProfile(
      makeUser({ hasImage: false, createdAt: null, unsafeMetadata: {} }),
      TODAY,
    );
    expect(profile.image).toBeNull();
    expect(profile.since).toBeNull();
    expect(profile.view.plays).toBe(0);
    expect(profile.medals.every((m) => !m.earned)).toBe(true);
    expect(profile.badges).toEqual([]);
  });

  it("returns null from fetchPublicProfile when Clerk throws", async () => {
    mocks.getUser.mockRejectedValueOnce(new Error("not found"));
    expect(await fetchPublicProfile("user_2abcDEF123456789", TODAY)).toBeNull();
  });

  it("ranks prefix matches first, then plays descending", () => {
    const a = buildPublicSummary(makeUser({ id: "user_a1234567890", firstName: "Ana", lastName: "Maria" }), TODAY);
    const b = buildPublicSummary(
      makeUser({
        id: "user_b1234567890",
        firstName: "Mariana",
        lastName: "Costa",
        unsafeMetadata: { cravado: { v: 1, totals: { "tom.facil": { n: 20, b: 400, t: 8000, last: dayIndex(TODAY) } }, recent: {}, bestStreak: 1 } },
      }),
      TODAY,
    );
    const matches = rankSearchMatches([a, b], "mari", 8);
    expect(matches.map((m) => m.name)).toEqual(["Mariana Costa", "Ana Maria"]);
  });
});

describe("searchOptedInPlayers", () => {
  it("matches accented names in small directories and ignores short queries", async () => {
    const db = {
      scard: vi.fn().mockResolvedValue(2),
      smembers: vi.fn().mockResolvedValue(["user_111111111111", "user_222222222222"]),
      smismember: vi.fn(),
    } as unknown as Redis;
    mocks.getUserList.mockResolvedValue({
      data: [
        makeUser({ id: "user_111111111111", firstName: "João", lastName: "Pedro" }),
        makeUser({ id: "user_222222222222", firstName: "Clara", lastName: "Mendes" }),
      ],
    });

    expect(await searchOptedInPlayers(db, "j", TODAY)).toEqual([]);
    const found = await searchOptedInPlayers(db, "joao", TODAY);
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe("João Pedro");
    expect(found[0].earnedCount).toBeGreaterThan(0);
  });

  it("never leaks non-opted-in users or email-only matches in large directories", async () => {
    const db = {
      scard: vi.fn().mockResolvedValue(DIRECTORY_SCAN_LIMIT + 10),
      smembers: vi.fn(),
      smismember: vi.fn().mockResolvedValue([1, 0, 1]),
    } as unknown as Redis;
    mocks.getUserList.mockResolvedValue({
      data: [
        // Opted in, matched by Clerk via email, NOT by display name -> MUST be excluded!
        makeUser({ id: "user_email11111111", firstName: "Carlos", lastName: "Dias" }),
        // Not opted in, even though display name matches -> MUST be excluded!
        makeUser({ id: "user_anon22222222", firstName: "Secret", lastName: "User" }),
        // Opted in AND display name matches -> included!
        makeUser({ id: "user_pub333333333", firstName: "Secret", lastName: "Player" }),
      ],
    });

    const found = await searchOptedInPlayers(db, "secret", TODAY);
    expect(found.map((p) => p.id)).toEqual(["user_pub333333333"]);
  });
});
