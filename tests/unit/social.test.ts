import { describe, expect, it } from "vitest";
import type { Redis } from "@upstash/redis";
import {
  acceptFriendRequest,
  declineFriendRequest,
  getFriendRelation,
  listFriends,
  listIncomingFriendRequests,
  MAX_FRIENDS,
  removeFriend,
  sendFriendRequest,
} from "@/lib/social";
import { FakeRedis } from "../support/fakeRedis";

const asRedis = (fake: FakeRedis) => fake as unknown as Redis;

describe("social (Colegas)", () => {
  it("handles request, accept, relation checks, and removal symmetrically", async () => {
    const db = asRedis(new FakeRedis());
    expect(await getFriendRelation(db, "user_a", "user_a")).toBe("self");
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("none");

    expect(await sendFriendRequest(db, "user_a", "user_a")).toEqual({ status: "invalid" });
    expect(await sendFriendRequest(db, "user_a", "user_b")).toEqual({ status: "requested" });
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("outgoing");
    expect(await getFriendRelation(db, "user_b", "user_a")).toBe("incoming");

    const incoming = await listIncomingFriendRequests(db, "user_b");
    expect(incoming.map((r) => r.userId)).toEqual(["user_a"]);

    expect(await acceptFriendRequest(db, "user_b", "user_a")).toEqual({ ok: true });
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("friends");
    expect(await listFriends(db, "user_a")).toEqual(["user_b"]);
    expect(await listFriends(db, "user_b")).toEqual(["user_a"]);
    expect(await listIncomingFriendRequests(db, "user_b")).toEqual([]);
    expect(await sendFriendRequest(db, "user_a", "user_b")).toEqual({ status: "already-friends" });

    await removeFriend(db, "user_a", "user_b");
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("none");
    expect(await listFriends(db, "user_b")).toEqual([]);
  });

  it("auto-accepts when both players send requests to each other", async () => {
    const db = asRedis(new FakeRedis());
    await sendFriendRequest(db, "user_a", "user_b");
    expect(await sendFriendRequest(db, "user_b", "user_a")).toEqual({ status: "accepted" });
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("friends");
  });

  it("declines requests cleanly and refuses accepting missing requests", async () => {
    const db = asRedis(new FakeRedis());
    expect(await acceptFriendRequest(db, "user_b", "user_a")).toEqual({ ok: false, reason: "not-found" });
    await sendFriendRequest(db, "user_a", "user_b");
    await declineFriendRequest(db, "user_b", "user_a");
    expect(await getFriendRelation(db, "user_a", "user_b")).toBe("none");
  });

  it("enforces MAX_FRIENDS limit", async () => {
    const fake = new FakeRedis();
    const db = asRedis(fake);
    for (let i = 0; i < MAX_FRIENDS; i++) {
      await fake.sadd("soc:friends:user_a", `user_${i}`);
    }
    expect(await sendFriendRequest(db, "user_a", "user_extra")).toEqual({ status: "limit" });

    await fake.hset("soc:req:in:user_a", { user_extra: String(Date.now()) });
    expect(await acceptFriendRequest(db, "user_a", "user_extra")).toEqual({ ok: false, reason: "limit" });
  });
});
