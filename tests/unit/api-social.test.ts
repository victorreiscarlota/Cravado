import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRedis } from "../support/fakeRedis";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  limit: vi.fn(),
  redis: vi.fn(),
  lookupPlayerCards: vi.fn(),
  resolveFriendIdentifier: vi.fn(),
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
vi.mock("@/lib/public-profile", async () => {
  const actual = await vi.importActual<typeof import("@/lib/public-profile")>("@/lib/public-profile");
  return {
    ...actual,
    lookupPlayerCards: mocks.lookupPlayerCards,
    resolveFriendIdentifier: mocks.resolveFriendIdentifier,
  };
});

let getInbox: () => Promise<Response>;
let postFriends: (req: Request) => Promise<Response>;
const ALICE = "user_Alice1234567890";
const BOB = "user_Bob123456789012";

beforeAll(async () => {
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_unit";
  ({ GET: getInbox } = await import("@/app/api/social/inbox/route"));
  ({ POST: postFriends } = await import("@/app/api/social/friends/route"));
});

let fake: FakeRedis;
beforeEach(() => {
  fake = new FakeRedis();
  mocks.redis.mockReturnValue(fake);
  mocks.auth.mockResolvedValue({ userId: ALICE });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.lookupPlayerCards.mockResolvedValue({
    [BOB]: { id: BOB, name: "Bob Silva", image: null, glyph: "tom", badges: [] },
    [ALICE]: { id: ALICE, name: "Alice Costa", image: null, glyph: null, badges: [] },
  });
});

const sendFriend = (body: unknown) =>
  postFriends(
    new Request("http://x/api/social/friends", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );

describe("GET /api/social/inbox", () => {
  it("returns 503 without redis and 401 when signed out", async () => {
    mocks.redis.mockReturnValueOnce(null);
    expect((await getInbox()).status).toBe(503);
    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await getInbox()).status).toBe(401);
  });

  it("returns friends, requests, catedra invites, and myCatedra", async () => {
    const CARLA = "user_Carla1234567890";
    await fake.sadd("rk:optin", ALICE, BOB, CARLA);
    await fake.sadd(`soc:friends:${ALICE}`, BOB, CARLA);
    await fake.hset(`soc:req:in:${ALICE}`, { [BOB]: String(Date.now()) });
    await fake.hset("cat:meta:tom", { name: "Cátedra de Tom", tag: "TOM", ownerId: BOB, open: "1", glyph: "tom", tint: "tom", banner: "regua" });
    await fake.zadd("cat:members:tom", { score: Date.now(), member: BOB });
    await fake.hset(`cat:invites:in:${ALICE}`, { tom: JSON.stringify({ from: BOB, at: Date.now() }) });
    await fake.set(`cat:user:${ALICE}`, "tom");
    const res = await getInbox();
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.optedIn).toBe(true);
    expect(data.friendRequests).toHaveLength(1);
    expect(data.friendRequests[0].name).toBe("Bob Silva");
    expect(data.friends).toHaveLength(2);
    expect(data.catedraInvites).toHaveLength(1);
    expect(data.catedraInvites[0].fromName).toBe("Bob Silva");
    expect(data.myCatedra.slug).toBe("tom");
  });
});

describe("POST /api/social/friends", () => {
  it("enforces auth, db, rate limit, and input validation", async () => {
    mocks.redis.mockReturnValueOnce(null);
    expect((await sendFriend({})).status).toBe(503);

    mocks.auth.mockResolvedValueOnce({ userId: null });
    expect((await sendFriend({})).status).toBe(401);

    mocks.limit.mockResolvedValueOnce({ success: false });
    expect((await sendFriend({ action: "request", targetId: BOB })).status).toBe(429);

    expect((await sendFriend("{bad")).status).toBe(400);
    expect((await sendFriend({ action: "request", targetId: "invalid" })).status).toBe(400);
    expect((await sendFriend({ action: "request", targetId: ALICE })).status).toBe(400);
    expect((await sendFriend({ action: "bogus", targetId: BOB })).status).toBe(400);
  });

  it("blocks requesting private targets and requires opt-in confirmation for anonymous senders", async () => {
    expect((await sendFriend({ action: "request", targetId: BOB })).status).toBe(403);

    await fake.sadd("rk:optin", BOB);
    const needOptIn = await sendFriend({ action: "request", targetId: BOB });
    expect(needOptIn.status).toBe(403);
    expect(await needOptIn.json()).toEqual({ error: "opt-in-required" });

    const withConfirm = await sendFriend({ action: "request", targetId: BOB, optInConfirm: true });
    expect(withConfirm.status).toBe(200);
    expect(await withConfirm.json()).toEqual({ status: "requested" });
    expect(await fake.sismember("rk:optin", ALICE)).toBe(1);
  });

  it("handles accept, decline, and remove flows", async () => {
    await fake.sadd("rk:optin", ALICE, BOB);
    expect((await sendFriend({ action: "accept", targetId: BOB })).status).toBe(404);

    await sendFriend({ action: "request", targetId: BOB });
    mocks.auth.mockResolvedValue({ userId: BOB });
    expect((await sendFriend({ action: "decline", targetId: ALICE })).status).toBe(200);

    mocks.auth.mockResolvedValue({ userId: ALICE });
    await sendFriend({ action: "request", targetId: BOB });
    mocks.auth.mockResolvedValue({ userId: BOB });
    const accepted = await sendFriend({ action: "accept", targetId: ALICE });
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ status: "accepted" });

    const removed = await sendFriend({ action: "remove", targetId: ALICE });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toEqual({ status: "removed" });
  });

  it("supports requesting a colega by nickname or e-mail identifier", async () => {
    await fake.sadd("rk:optin", ALICE, BOB);

    // Not found
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({ ok: false, reason: "not-found" });
    expect((await sendFriend({ action: "request", identifier: "nobody@example.com" })).status).toBe(404);

    // Ambiguous display name
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({ ok: false, reason: "ambiguous" });
    expect((await sendFriend({ action: "request", identifier: "Maria" })).status).toBe(409);

    // Invalid short input
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({ ok: false, reason: "invalid" });
    expect((await sendFriend({ action: "request", identifier: "a" })).status).toBe(400);

    // Self-request blocked
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({
      ok: true,
      userId: ALICE,
      name: "Alice Costa",
      byEmail: false,
      optedIn: true,
    });
    const selfRes = await sendFriend({ action: "request", identifier: "@alice" });
    expect(selfRes.status).toBe(400);
    expect(await selfRes.json()).toEqual({ error: "self" });

    // Valid nickname request
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({
      ok: true,
      userId: BOB,
      name: "Bob Silva",
      byEmail: false,
      optedIn: true,
    });
    const okNick = await sendFriend({ action: "request", identifier: "@bob" });
    expect(okNick.status).toBe(200);
    expect(await okNick.json()).toEqual({ status: "requested", targetName: "Bob Silva" });

    // Valid exact e-mail request to a non-opted-in target does not leak name
    const CARLA = "user_Carla1234567890";
    mocks.resolveFriendIdentifier.mockResolvedValueOnce({
      ok: true,
      userId: CARLA,
      name: null,
      byEmail: true,
      optedIn: false,
    });
    const okEmail = await sendFriend({ action: "request", identifier: "carla@example.com" });
    expect(okEmail.status).toBe(200);
    expect(await okEmail.json()).toEqual({ status: "requested", targetName: null });
  });

  it("requires sender opt-in confirmation when adding by identifier", async () => {
    mocks.resolveFriendIdentifier.mockResolvedValue({
      ok: true,
      userId: BOB,
      name: "Bob Silva",
      byEmail: true,
      optedIn: true,
    });
    const needOptIn = await sendFriend({ action: "request", identifier: "bob@example.com" });
    expect(needOptIn.status).toBe(403);
    expect(await needOptIn.json()).toEqual({ error: "opt-in-required" });

    const confirmed = await sendFriend({ action: "request", identifier: "bob@example.com", optInConfirm: true });
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toEqual({ status: "requested", targetName: "Bob Silva" });
    expect(await fake.sismember("rk:optin", ALICE)).toBe(1);
  });
});
