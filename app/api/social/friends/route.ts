import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { dateKey } from "@/lib/daily";
import { isValidUserId, resolveFriendIdentifier } from "@/lib/public-profile";
import { isOptedIn, redis, setOptIn } from "@/lib/ranking";
import { acceptFriendRequest, declineFriendRequest, removeFriend, sendFriendRequest } from "@/lib/social";

// Friend ("Colegas") mutations: request (by targetId or nickname/email), accept, decline, remove.
// Nickname/public requests require the target to have opted in; exact e-mail requests require auth
// + tighter per-user rate limiting and never leak non-public display names.

let limiter: Ratelimit | null = null;
let lookupLimiter: Ratelimit | null = null;
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);

  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "soc:rl" });
  if (!(await limiter.limit(userId)).success) return fail("slow-down", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }

  const { action, targetId, identifier, optInConfirm } = body ?? {};

  if (action === "request" && typeof identifier === "string" && targetId === undefined) {
    lookupLimiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(15, "1 m"), prefix: "soc:id:rl" });
    if (!(await lookupLimiter.limit(userId)).success) return fail("slow-down", 429);

    const resolved = await resolveFriendIdentifier(db, identifier, dateKey());
    if (!resolved.ok) {
      if (resolved.reason === "ambiguous") return fail("ambiguous", 409);
      if (resolved.reason === "not-found") return fail("not-found", 404);
      return fail("invalid", 400);
    }
    if (resolved.userId === userId) return fail("self", 400);

    const viewerOpted = await isOptedIn(db, userId);
    if (!viewerOpted) {
      if (optInConfirm === true) await setOptIn(db, userId, true);
      else return fail("opt-in-required", 403);
    }

    const res = await sendFriendRequest(db, userId, resolved.userId);
    if (res.status === "limit") return fail("limit", 409);
    if (res.status === "invalid") return fail("invalid", 400);
    return Response.json({ ...res, targetName: resolved.name });
  }

  if (typeof targetId !== "string" || !isValidUserId(targetId)) return fail("invalid", 400);

  if (action === "request") {
    if (targetId === userId) return fail("invalid", 400);
    const [viewerOpted, targetOpted] = await Promise.all([isOptedIn(db, userId), isOptedIn(db, targetId)]);
    if (!targetOpted) return fail("private", 403);
    if (!viewerOpted) {
      if (optInConfirm === true) await setOptIn(db, userId, true);
      else return fail("opt-in-required", 403);
    }
    const res = await sendFriendRequest(db, userId, targetId);
    if (res.status === "limit") return fail("limit", 409);
    if (res.status === "invalid") return fail("invalid", 400);
    return Response.json(res);
  }

  if (action === "accept") {
    const res = await acceptFriendRequest(db, userId, targetId);
    if (!res.ok) return fail(res.reason ?? "not-found", res.reason === "limit" ? 409 : 404);
    return Response.json({ status: "accepted" });
  }

  if (action === "decline") {
    await declineFriendRequest(db, userId, targetId);
    return Response.json({ status: "declined" });
  }

  if (action === "remove") {
    await removeFriend(db, userId, targetId);
    return Response.json({ status: "removed" });
  }

  return fail("invalid", 400);
}
