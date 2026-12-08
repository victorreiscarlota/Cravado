import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { isValidUserId } from "@/lib/public-profile";
import { isOptedIn, redis, setOptIn } from "@/lib/ranking";
import { acceptFriendRequest, declineFriendRequest, removeFriend, sendFriendRequest } from "@/lib/social";

// Friend ("Colegas") mutations: request, accept, decline, remove.
// Only players who opted in to show their name publicly can be added as Colegas.

let limiter: Ratelimit | null = null;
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

  const { action, targetId, optInConfirm } = body ?? {};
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
