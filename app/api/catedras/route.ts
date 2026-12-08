import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import type { CatedraGlyph } from "@/lib/catedra-types";
import { createCatedra, getCatedra, getUserCatedraSlug, listOpenCatedras } from "@/lib/catedras";
import type { BannerId, TintId } from "@/lib/profile";
import { isOptedIn, redis, setOptIn } from "@/lib/ranking";

// Lists open Cátedras (GET) and creates a new Cátedra (POST).

let createLimiter: Ratelimit | null = null;
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const q = new URL(request.url).searchParams.get("q") ?? "";
  const { userId } = await auth();

  const [catedras, mySlug] = await Promise.all([
    listOpenCatedras(db, q),
    userId ? getUserCatedraSlug(db, userId) : Promise.resolve(null),
  ]);
  const myCatedra = mySlug ? await getCatedra(db, mySlug) : null;

  return Response.json({ catedras, myCatedra }, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);

  createLimiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(10, "1 h"), prefix: "cat:create:rl" });
  if (!(await createLimiter.limit(userId)).success) return fail("slow-down", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }

  const opted = await isOptedIn(db, userId);
  if (!opted) {
    if (body?.optInConfirm === true) await setOptIn(db, userId, true);
    else return fail("opt-in-required", 403);
  }

  const res = await createCatedra(db, userId, {
    name: typeof body?.name === "string" ? body.name : "",
    tag: typeof body?.tag === "string" ? body.tag : "",
    glyph: body?.glyph as CatedraGlyph | undefined,
    tint: body?.tint as TintId | undefined,
    banner: body?.banner as BannerId | undefined,
    motto: typeof body?.motto === "string" ? body.motto : "",
    open: typeof body?.open === "boolean" ? body.open : true,
  });

  if (!res.ok) {
    const status = res.error === "already-in-catedra" || res.error === "name-taken" ? 409 : 400;
    return fail(res.error, status);
  }

  return Response.json({ catedra: res.catedra }, { status: 201 });
}
