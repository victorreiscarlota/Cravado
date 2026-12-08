import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { isValidCatedraSlug } from "@/lib/catedra-types";
import {
  declineCatedraInvite,
  inviteToCatedra,
  joinCatedra,
  kickFromCatedra,
  leaveCatedra,
  transferCatedraOwner,
} from "@/lib/catedras";
import { isValidUserId } from "@/lib/public-profile";
import { isOptedIn, redis, setOptIn } from "@/lib/ranking";

// Cátedra membership mutations: join, accept, leave, invite, decline, kick, transfer.

let limiter: Ratelimit | null = null;
const fail = (error: string, status: number) => Response.json({ error }, { status });

function mapErrorStatus(error: string): number {
  if (error === "not-found") return 404;
  if (error === "forbidden" || error === "invite-required") return 403;
  if (error === "already-in-catedra" || error === "full" || error === "already-member" || error === "not-member") return 409;
  return 400;
}

export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);

  const { slug } = await params;
  if (!isValidCatedraSlug(slug)) return fail("not-found", 404);

  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "cat:mem:rl" });
  if (!(await limiter.limit(userId)).success) return fail("slow-down", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }

  const { action, code, targetId, optInConfirm } = body ?? {};

  if (action === "join" || action === "accept") {
    const opted = await isOptedIn(db, userId);
    if (!opted) {
      if (optInConfirm === true) await setOptIn(db, userId, true);
      else return fail("opt-in-required", 403);
    }
    const res = await joinCatedra(db, userId, slug, { code: typeof code === "string" ? code : undefined });
    if (!res.ok) return fail(res.error, mapErrorStatus(res.error));
    return Response.json({ ok: true, catedra: res.catedra });
  }

  if (action === "leave") {
    const res = await leaveCatedra(db, userId, slug);
    if (!res.ok) return fail(res.error, mapErrorStatus(res.error));
    return Response.json({ ok: true, dissolved: res.dissolved });
  }

  if (action === "decline") {
    await declineCatedraInvite(db, userId, slug);
    return Response.json({ ok: true });
  }

  if (action === "invite") {
    if (typeof targetId !== "string" || !isValidUserId(targetId)) return fail("invalid", 400);
    if (!(await isOptedIn(db, targetId))) return fail("private", 403);
    const res = await inviteToCatedra(db, slug, userId, targetId);
    if (!res.ok) return fail(res.error, mapErrorStatus(res.error));
    return Response.json({ ok: true });
  }

  if (action === "kick") {
    if (typeof targetId !== "string" || !isValidUserId(targetId)) return fail("invalid", 400);
    const res = await kickFromCatedra(db, slug, userId, targetId);
    if (!res.ok) return fail(res.error, mapErrorStatus(res.error));
    return Response.json({ ok: true });
  }

  if (action === "transfer") {
    if (typeof targetId !== "string" || !isValidUserId(targetId)) return fail("invalid", 400);
    const res = await transferCatedraOwner(db, slug, userId, targetId);
    if (!res.ok) return fail(res.error, mapErrorStatus(res.error));
    return Response.json({ ok: true });
  }

  return fail("invalid", 400);
}
