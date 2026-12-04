import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The rate limiter and the database are stand-ins.
const mocks = vi.hoisted(() => ({ limit: vi.fn(), redis: vi.fn(), pfadd: vi.fn(), pfcount: vi.fn(), expire: vi.fn() }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));
vi.mock("@/lib/ranking", () => ({ redis: mocks.redis }));

let GET: () => Promise<Response>;
let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  ({ GET, POST } = await import("@/app/api/players/route"));
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: new Date("2026-12-04T15:00:00Z"), toFake: ["Date"] });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.pfcount.mockResolvedValue(128);
  mocks.redis.mockReturnValue({ pfadd: mocks.pfadd, pfcount: mocks.pfcount, expire: mocks.expire });
});

const ID = "5f0c6c1e-3a7b-4f7e-9d1a-2b3c4d5e6f70";
const send = (body: unknown) =>
  POST(new Request("http://x/api/players", { method: "POST", headers: { "x-forwarded-for": "203.0.113.9" }, body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("/api/players", () => {
  it("counts this browser's random id among today's players, and lets the count expire", async () => {
    expect((await send({ id: ID })).status).toBe(204);
    expect(mocks.pfadd).toHaveBeenCalledWith("pl:day:2026-12-04", ID);
    expect(mocks.expire).toHaveBeenCalledWith("pl:day:2026-12-04", 3 * 24 * 60 * 60);
  });

  it("says how many played today, cached at the edge for a minute", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ today: 128 });
    expect(res.headers.get("cache-control")).toContain("s-maxage=60");
  });

  it("refuses ids that aren't the random kind, and bad bodies", async () => {
    for (const body of [{ id: "x" }, { id: 42 }, {}, { id: "<script>alert(1)</script>-padding" }, "not json"]) {
      expect((await send(body)).status).toBe(400);
    }
    expect(mocks.pfadd).not.toHaveBeenCalled();
  });

  it("slows down one sender who sends too much", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    expect((await send({ id: ID })).status).toBe(429);
    expect(mocks.pfadd).not.toHaveBeenCalled();
  });

  it("reports 0 and counts nothing where there is no database", async () => {
    mocks.redis.mockReturnValue(null);
    expect(await (await GET()).json()).toEqual({ today: 0 });
    expect((await send({ id: ID })).status).toBe(204);
  });
});
