import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), redis: vi.fn(), isOptedIn: vi.fn(), setOptIn: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@/lib/ranking", () => ({
  redis: mocks.redis,
  isOptedIn: mocks.isOptedIn,
  setOptIn: mocks.setOptIn,
  anonName: (id: string) => `Jogador de ${id}`,
}));

let GET: () => Promise<Response>;
let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_unit";
  ({ GET, POST } = await import("@/app/api/ranking/me/route"));
});

beforeEach(() => {
  mocks.auth.mockResolvedValue({ userId: "user_1" });
  mocks.redis.mockReturnValue({});
  mocks.isOptedIn.mockResolvedValue(false);
  mocks.setOptIn.mockResolvedValue(undefined);
});

const post = (body: unknown) =>
  POST(new Request("http://x/api/ranking/me", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("/api/ranking/me", () => {
  it("tells the player whether their name shows, and the neutral name they show under otherwise", async () => {
    mocks.isOptedIn.mockResolvedValue(true);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ optIn: true, alias: "Jogador de user_1" });
  });

  it("turns appearing on and off for the signed-in player only", async () => {
    expect((await post({ optIn: true })).status).toBe(200);
    expect(mocks.setOptIn).toHaveBeenCalledWith({}, "user_1", true);
    await post({ optIn: false });
    expect(mocks.setOptIn).toHaveBeenLastCalledWith({}, "user_1", false);
  });

  it.each([["not JSON", "{"], ["a missing value", {}], ["a non-boolean", { optIn: "yes" }]])("refuses %s", async (_l, body) => {
    expect((await post(body)).status).toBe(400);
    expect(mocks.setOptIn).not.toHaveBeenCalled();
  });

  it("refuses signed-out requests", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    expect((await GET()).status).toBe(401);
    expect((await post({ optIn: true })).status).toBe(401);
    expect(mocks.setOptIn).not.toHaveBeenCalled();
  });

  it("is unavailable without a database", async () => {
    mocks.redis.mockReturnValue(null);
    expect((await GET()).status).toBe(503);
    expect((await post({ optIn: true })).status).toBe(503);
  });
});
