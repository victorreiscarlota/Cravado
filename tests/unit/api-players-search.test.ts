import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  limit: vi.fn(),
  redis: vi.fn(),
  searchOptedInPlayers: vi.fn(),
}));

vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));
vi.mock("@/lib/ranking", () => ({ redis: mocks.redis }));
vi.mock("@/lib/public-profile", () => ({
  SEARCH_MIN: 2,
  searchOptedInPlayers: mocks.searchOptedInPlayers,
}));

let GET: (req: Request) => Promise<Response>;
beforeAll(async () => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_unit";
  ({ GET } = await import("@/app/api/players/search/route"));
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.limit.mockResolvedValue({ success: true });
  mocks.redis.mockReturnValue({});
  mocks.searchOptedInPlayers.mockResolvedValue([
    { id: "user_111111111111", name: "Ana", image: null, glyph: null, badges: [], plays: 12, average: 42.5, earnedCount: 4 },
  ]);
});

const ask = (q: string) =>
  GET(new Request(`http://x/api/players/search?q=${encodeURIComponent(q)}`, { headers: { "x-forwarded-for": "203.0.113.5" } }));

describe("/api/players/search", () => {
  it("returns matching public players", async () => {
    const res = await ask("ana");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { players: { id: string; name: string }[] };
    expect(body.players).toHaveLength(1);
    expect(body.players[0].name).toBe("Ana");
  });

  it("returns empty array without rate limiting or querying for short queries", async () => {
    const res = await ask("a");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ players: [] });
    expect(mocks.limit).not.toHaveBeenCalled();
    expect(mocks.searchOptedInPlayers).not.toHaveBeenCalled();
  });

  it("rate limits excessive search requests", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    expect((await ask("ana")).status).toBe(429);
    expect(mocks.searchOptedInPlayers).not.toHaveBeenCalled();
  });

  it("returns 503 when Redis is unavailable", async () => {
    mocks.redis.mockReturnValue(null);
    expect((await ask("ana")).status).toBe(503);
  });
});
