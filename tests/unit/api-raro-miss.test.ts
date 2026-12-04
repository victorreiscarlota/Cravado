import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// The rate limiter and the database are stand-ins; the answer lists are the real ones.
const mocks = vi.hoisted(() => ({ limit: vi.fn(), redis: vi.fn(), zincrby: vi.fn(), zremrangebyrank: vi.fn() }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));
vi.mock("@/lib/ranking", () => ({ redis: mocks.redis }));

let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  ({ POST } = await import("@/app/api/raro/miss/route"));
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.limit.mockResolvedValue({ success: true });
  mocks.redis.mockReturnValue({ zincrby: mocks.zincrby, zremrangebyrank: mocks.zremrangebyrank });
});

const send = (body: unknown, ip = "203.0.113.7") =>
  POST(
    new Request("http://x/api/raro/miss", {
      method: "POST",
      headers: { "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("POST /api/raro/miss", () => {
  it("counts an unknown answer under its question, tidied, with nothing about the sender", async () => {
    const res = await send({ category: "caes", text: "  Cão   Xoloitz Imaginário " });
    expect(res.status).toBe(204);
    expect(mocks.zincrby).toHaveBeenCalledWith("raro:miss:caes", 1, "cão xoloitz imaginário");
    // The limiter sees a hash, never the address itself
    const key = mocks.limit.mock.calls[0][0] as string;
    expect(key).toMatch(/^[0-9a-f]{24}$/);
    expect(key).not.toContain("203.0.113.7");
  });

  it("doesn't count answers the list already knows", async () => {
    expect((await send({ category: "caes", text: "Sloughi" })).status).toBe(204);
    expect(mocks.zincrby).not.toHaveBeenCalled();
  });

  it("refuses unknown questions and bad bodies", async () => {
    for (const body of [{ category: "xadrez", text: "rei" }, { category: "toString", text: "x" }, { category: "caes" }, { category: "caes", text: "   " }, { category: "caes", text: "x".repeat(61) }, "not json"]) {
      expect((await send(body)).status).toBe(400);
    }
    expect(mocks.zincrby).not.toHaveBeenCalled();
  });

  it("slows down one sender who sends too much", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    expect((await send({ category: "caes", text: "Cão inventado" })).status).toBe(429);
    expect(mocks.zincrby).not.toHaveBeenCalled();
  });

  it("does nothing, quietly, where there is no database", async () => {
    mocks.redis.mockReturnValue(null);
    expect((await send({ category: "caes", text: "Cão inventado" })).status).toBe(204);
  });
});
