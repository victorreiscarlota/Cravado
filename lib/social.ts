// Mutual friends ("Colegas") storage on Upstash Redis. Server only.
//
//   soc:friends:{uid}   set: accepted friend userIds (cap MAX_FRIENDS)
//   soc:req:in:{uid}    hash: incoming friend requests (fromUid -> timestampMs)
//   soc:req:out:{uid}   hash: outgoing friend requests (toUid -> timestampMs)

import "server-only";
import type { Redis } from "@upstash/redis";

export const MAX_FRIENDS = 100;
export const MAX_INCOMING_REQUESTS = 50;

export type FriendRelation = "self" | "friends" | "outgoing" | "incoming" | "none";

export interface FriendRequestItem {
  userId: string;
  at: number;
}

export const friendsKey = (uid: string) => `soc:friends:${uid}`;
export const reqInKey = (uid: string) => `soc:req:in:${uid}`;
export const reqOutKey = (uid: string) => `soc:req:out:${uid}`;

export async function getFriendRelation(db: Redis, viewerId: string, targetId: string): Promise<FriendRelation> {
  if (viewerId === targetId) return "self";
  const [isFriend, hasOut, hasIn] = await Promise.all([
    db.sismember(friendsKey(viewerId), targetId),
    db.hexists(reqOutKey(viewerId), targetId),
    db.hexists(reqInKey(viewerId), targetId),
  ]);
  if (isFriend === 1) return "friends";
  if (hasOut === 1) return "outgoing";
  if (hasIn === 1) return "incoming";
  return "none";
}

export async function listFriends(db: Redis, uid: string): Promise<string[]> {
  const members = (await db.smembers(friendsKey(uid))) as string[];
  return members.map(String);
}

export async function listIncomingFriendRequests(db: Redis, uid: string): Promise<FriendRequestItem[]> {
  const raw = (await db.hgetall<Record<string, string | number>>(reqInKey(uid))) ?? {};
  return Object.entries(raw)
    .map(([userId, ts]) => ({ userId, at: Number(ts) || 0 }))
    .sort((a, b) => b.at - a.at);
}

export async function sendFriendRequest(
  db: Redis,
  fromId: string,
  toId: string,
): Promise<{ status: "requested" | "accepted" | "already-friends" | "limit" | "invalid" }> {
  if (fromId === toId) return { status: "invalid" };
  const [already, reverseIn, myCount, targetInCount] = await Promise.all([
    db.sismember(friendsKey(fromId), toId),
    db.hexists(reqInKey(fromId), toId),
    db.scard(friendsKey(fromId)),
    db.hlen(reqInKey(toId)),
  ]);
  if (already === 1) return { status: "already-friends" };
  // If the other player already requested us, connect both immediately.
  if (reverseIn === 1) {
    const res = await acceptFriendRequest(db, fromId, toId);
    return res.ok ? { status: "accepted" } : { status: "limit" };
  }
  if (myCount >= MAX_FRIENDS || targetInCount >= MAX_INCOMING_REQUESTS) {
    return { status: "limit" };
  }
  const now = String(Date.now());
  await Promise.all([
    db.hset(reqInKey(toId), { [fromId]: now }),
    db.hset(reqOutKey(fromId), { [toId]: now }),
  ]);
  return { status: "requested" };
}

export async function acceptFriendRequest(
  db: Redis,
  uid: string,
  fromId: string,
): Promise<{ ok: boolean; reason?: "not-found" | "limit" }> {
  const exists = await db.hexists(reqInKey(uid), fromId);
  if (exists !== 1) return { ok: false, reason: "not-found" };
  const [myCount, theirCount] = await Promise.all([db.scard(friendsKey(uid)), db.scard(friendsKey(fromId))]);
  if (myCount >= MAX_FRIENDS || theirCount >= MAX_FRIENDS) return { ok: false, reason: "limit" };
  await Promise.all([
    db.sadd(friendsKey(uid), fromId),
    db.sadd(friendsKey(fromId), uid),
    db.hdel(reqInKey(uid), fromId),
    db.hdel(reqOutKey(fromId), uid),
    db.hdel(reqInKey(fromId), uid),
    db.hdel(reqOutKey(uid), fromId),
  ]);
  return { ok: true };
}

export async function declineFriendRequest(db: Redis, uid: string, fromId: string): Promise<void> {
  await Promise.all([
    db.hdel(reqInKey(uid), fromId),
    db.hdel(reqOutKey(fromId), uid),
  ]);
}

export async function removeFriend(db: Redis, uid: string, targetId: string): Promise<void> {
  await Promise.all([
    db.srem(friendsKey(uid), targetId),
    db.srem(friendsKey(targetId), uid),
  ]);
}
