import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bundledData } from "@/lib/raro/bundled";

// The day's answers and the counts are stand-ins (tested in raro-source.test.ts); the
// routes' checks, caching and replies are the real ones.
const mocks = vi.hoisted(() => ({ daySet: vi.fn(), countHit: vi.fn(), redis: vi.fn(), limit: vi.fn(), after: vi.fn() }));
vi.mock("@/lib/raro/source", () => ({ daySet: mocks.daySet, countHit: mocks.countHit }));
vi.mock("@/lib/ranking", () => ({ redis: mocks.redis }));
vi.mock("next/server", () => ({ after: mocks.after }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));

let GET: (req: Request) => Promise<Response>;
let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  ({ GET } = await import("@/app/api/raro/set/route"));
  ({ POST } = await import("@/app/api/raro/hit/route"));
});

const NOON_DEC_8 = new Date("2026-12-08T15:00:00Z"); // 12:00 in Brasília
beforeEach(() => {
  vi.useFakeTimers({ now: NOON_DEC_8, toFake: ["Date"] });
  mocks.daySet.mockImplementation(async (_day: string, q: string) => bundledData(q));
  mocks.redis.mockReturnValue({});
  mocks.limit.mockResolvedValue({ success: true });
});
afterEach(() => vi.useRealTimers());

const get = (query: string) => GET(new Request(`http://x/api/raro/set?${query}`));
const hit = (body: unknown) =>
  POST(new Request("http://x/api/raro/hit", { method: "POST", headers: { "x-forwarded-for": "203.0.113.7" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("GET /api/raro/set", () => {
  it("sends the day's answers, cacheable: they never change once pinned", async () => {
    const res = await get("d=2026-12-08&c=pais");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(bundledData("pais"));
    expect(res.headers.get("cache-control")).toContain("s-maxage=86400");
    expect(mocks.daySet).toHaveBeenCalledWith("2026-12-08", "pais", expect.any(Function));
  });

  it("sends yesterday's too, for a challenge finished after midnight", async () => {
    expect((await get("d=2026-12-07&c=pais")).status).toBe(200);
  });

  it.each([
    ["no question", "d=2026-12-08"],
    ["an unknown question", "d=2026-12-08&c=xadrez"],
    ["a question from the prototype", "d=2026-12-08&c=toString"],
    ["no day", "c=pais"],
    ["a day that isn't one", "d=amanha&c=pais"],
    ["tomorrow", "d=2026-12-09&c=pais"],
    ["two days ago", "d=2026-12-06&c=pais"],
  ])("refuses %s", async (_label, query) => {
    const res = await get(query);
    expect(res.status).toBe(400);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(mocks.daySet).not.toHaveBeenCalled();
  });

  it("says it's unavailable, uncached, when the answers can't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.daySet.mockRejectedValue(new Error("database down"));
    const res = await get("d=2026-12-08&c=pais");
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("POST /api/raro/hit", () => {
  const known = bundledData("pais").entries[3][0];

  it("counts an answer from today's set, under its question and the day", async () => {
    expect((await hit({ category: "pais", id: known })).status).toBe(204);
    expect(mocks.countHit).toHaveBeenCalledWith("pais", known, "2026-12-08");
    // The limiter sees a hash, never the address itself
    const key = mocks.limit.mock.calls[0][0] as string;
    expect(key).toMatch(/^[0-9a-f]{24}$/);
  });

  it("ignores answers that aren't in the set", async () => {
    expect((await hit({ category: "pais", id: "Q999999999" })).status).toBe(204);
    expect(mocks.countHit).not.toHaveBeenCalled();
  });

  it("refuses unknown questions and bad bodies", async () => {
    for (const body of [{ category: "xadrez", id: "x" }, { category: "pais" }, { category: "pais", id: 7 }, { category: "pais", id: "" }, { category: "pais", id: "x".repeat(81) }, "not json"]) {
      expect((await hit(body)).status).toBe(400);
    }
    expect(mocks.countHit).not.toHaveBeenCalled();
  });

  it("slows down one sender who sends too much", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    expect((await hit({ category: "pais", id: known })).status).toBe(429);
    expect(mocks.countHit).not.toHaveBeenCalled();
  });

  it("does nothing, quietly, where there is no database", async () => {
    mocks.redis.mockReturnValue(null);
    expect((await hit({ category: "pais", id: known })).status).toBe(204);
    expect(mocks.countHit).not.toHaveBeenCalled();
  });
});
