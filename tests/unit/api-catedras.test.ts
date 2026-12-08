import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "../support/fakeRedis";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  limit: vi.fn(),
  redis: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));
vi.mock("@/lib/ranking", async () => {
  const actual = await vi.importActual<typeof import("@/lib/ranking")>("@/lib/ranking");
  return { ...actual, redis: mocks.redis };
});

let listCatedras: (req: Request) => Promise<Response>;
let createCatedraRoute: (req: Request) => Promise<Response>;
let getCatedraRoute: (req: Request, ctx: { params: Promise<{ slug: string }> }) => Promise<Response>;
let patchCatedraRoute: (req: Request, ctx: { params: Promise<{ slug: string }> }) => Promise<Response>;
let membershipRoute: (req: Request, ctx: { params: Promise<{ slug: string }> }) => Promise<Response>;

const ALICE = "user_Alice1234567890";
const BOB = "user_Bob123456789012";
const CARLA = "user_Carla1234567890";

beforeAll(async () => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_unit";
  ({ GET: listCatedras, POST: createCatedraRoute } = await import("@/app/api/catedras/route"));
  ({ GET: getCatedraRoute, PATCH: patchCatedraRoute } = await import("@/app/api/catedras/[slug]/route"));
  ({ POST: membershipRoute } = await import("@/app/api/catedras/[slug]/membership/route"));
});

let fake: FakeRedis;
beforeEach(async () => {
  fake = new FakeRedis();
  mocks.redis.mockReturnValue(fake);
  mocks.auth.mockResolvedValue({ userId: ALICE });
  mocks.limit.mockResolvedValue({ success: true });
  await fake.sadd("rk:optin", ALICE, BOB, CARLA);
});

const ctx = (slug: string) => ({ params: Promise.resolve({ slug }) });
const jsonReq = (url: string, method: string, body: unknown) =>
  new Request(url, { method, body: typeof body === "string" ? body : JSON.stringify(body) });

describe("GET & POST /api/catedras", () => {
  it("enforces guards and creates + lists Cátedras", async () => {
    mocks.redis.mockReturnValueOnce(null);
    expect((await listCatedras(new Request("http://x/api/catedras"))).status).toBe(503);

    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await createCatedraRoute(jsonReq("http://x/api/catedras", "POST", {}))).status).toBe(401);

    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await createCatedraRoute(jsonReq("http://x/api/catedras", "POST", {}))).status).toBe(429);

    expect((await createCatedraRoute(jsonReq("http://x/api/catedras", "POST", "{bad"))).status).toBe(400);

    // Anonymous creator needs optInConfirm
    await fake.srem("rk:optin", ALICE);
    const needOptIn = await createCatedraRoute(
      jsonReq("http://x/api/catedras", "POST", { name: "Cátedra de Tom", tag: "TOM" }),
    );
    expect(needOptIn.status).toBe(403);

    const created = await createCatedraRoute(
      jsonReq("http://x/api/catedras", "POST", { name: "Cátedra de Tom", tag: "TOM", optInConfirm: true }),
    );
    expect(created.status).toBe(201);
    const { catedra } = await created.json();
    expect(catedra.slug).toBe("catedra-de-tom");

    // Duplicate returns 409
    const dup = await createCatedraRoute(jsonReq("http://x/api/catedras", "POST", { name: "Outra", tag: "OTR" }));
    expect(dup.status).toBe(409);

    // GET lists open Cátedras and viewer's myCatedra
    const listed = await listCatedras(new Request("http://x/api/catedras?q=tom"));
    expect(listed.status).toBe(200);
    const listData = await listed.json();
    expect(listData.catedras).toHaveLength(1);
    expect(listData.myCatedra.slug).toBe("catedra-de-tom");
  });
});

describe("GET & PATCH /api/catedras/[slug]", () => {
  it("strips inviteCode for non-members and lets Titular patch", async () => {
    await createCatedraRoute(jsonReq("http://x/api/catedras", "POST", { name: "Seminário", tag: "SEM", open: false }));

    expect((await getCatedraRoute(new Request("http://x/api/catedras/BAD!"), ctx("BAD!"))).status).toBe(404);
    expect((await getCatedraRoute(new Request("http://x/api/catedras/missing"), ctx("missing"))).status).toBe(404);

    // Owner sees inviteCode
    const ownerRes = await getCatedraRoute(new Request("http://x/api/catedras/seminario"), ctx("seminario"));
    expect((await ownerRes.json()).catedra.inviteCode).toBeTruthy();

    // Non-member does not see inviteCode
    mocks.auth.mockResolvedValueOnce({ userId: BOB });
    const pubRes = await getCatedraRoute(new Request("http://x/api/catedras/seminario"), ctx("seminario"));
    expect((await pubRes.json()).catedra.inviteCode).toBeUndefined();

    // PATCH guards & success
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await patchCatedraRoute(jsonReq("http://x", "PATCH", {}), ctx("seminario"))).status).toBe(401);

    mocks.auth.mockResolvedValueOnce({ userId: BOB });
    expect((await patchCatedraRoute(jsonReq("http://x", "PATCH", { motto: "hi" }), ctx("seminario"))).status).toBe(403);

    expect((await patchCatedraRoute(jsonReq("http://x", "PATCH", "{bad"), ctx("seminario"))).status).toBe(400);

    const ok = await patchCatedraRoute(
      jsonReq("http://x", "PATCH", { motto: "Novo lema", open: true, rotateInvite: true }),
      ctx("seminario"),
    );
    expect(ok.status).toBe(200);
    expect((await ok.json()).catedra.motto).toBe("Novo lema");
  });
});

describe("POST /api/catedras/[slug]/membership", () => {
  it("supports join, invite, decline, kick, transfer, and leave", async () => {
    const createRes = await createCatedraRoute(
      jsonReq("http://x/api/catedras", "POST", { name: "Oficina", tag: "OFC", open: false }),
    );
    const { catedra } = await createRes.json();

    // Auth / slug / body guards
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await membershipRoute(jsonReq("http://x", "POST", { action: "join" }), ctx("oficina"))).status).toBe(401);
    expect((await membershipRoute(jsonReq("http://x", "POST", { action: "join" }), ctx("BAD!"))).status).toBe(404);
    expect((await membershipRoute(jsonReq("http://x", "POST", "{bad"), ctx("oficina"))).status).toBe(400);
    expect((await membershipRoute(jsonReq("http://x", "POST", { action: "nope" }), ctx("oficina"))).status).toBe(400);

    // Invite private user -> 403
    await fake.srem("rk:optin", BOB);
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "invite", targetId: BOB }), ctx("oficina"))).status,
    ).toBe(403);
    await fake.sadd("rk:optin", BOB);

    // Invite Bob -> Bob declines -> Alice re-invites -> Bob accepts
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "invite", targetId: BOB }), ctx("oficina"))).status,
    ).toBe(200);

    mocks.auth.mockResolvedValue({ userId: BOB });
    expect((await membershipRoute(jsonReq("http://x", "POST", { action: "decline" }), ctx("oficina"))).status).toBe(200);
    expect((await membershipRoute(jsonReq("http://x", "POST", { action: "join" }), ctx("oficina"))).status).toBe(403);

    // Join via invite code
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "join", code: catedra.inviteCode }), ctx("oficina")))
        .status,
    ).toBe(200);

    // Carla joins with optInConfirm
    await fake.srem("rk:optin", CARLA);
    mocks.auth.mockResolvedValue({ userId: CARLA });
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "join", code: catedra.inviteCode }), ctx("oficina")))
        .status,
    ).toBe(403);
    expect(
      (
        await membershipRoute(
          jsonReq("http://x", "POST", { action: "join", code: catedra.inviteCode, optInConfirm: true }),
          ctx("oficina"),
        )
      ).status,
    ).toBe(200);

    // Alice kicks Carla & transfers ownership to Bob
    mocks.auth.mockResolvedValue({ userId: ALICE });
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "kick", targetId: CARLA }), ctx("oficina"))).status,
    ).toBe(200);
    expect(
      (await membershipRoute(jsonReq("http://x", "POST", { action: "transfer", targetId: BOB }), ctx("oficina"))).status,
    ).toBe(200);

    // Alice leaves
    const left = await membershipRoute(jsonReq("http://x", "POST", { action: "leave" }), ctx("oficina"));
    expect(left.status).toBe(200);
    expect(await left.json()).toEqual({ ok: true, dissolved: false });
  });
});
