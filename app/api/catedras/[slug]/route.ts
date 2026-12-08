import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { isValidCatedraSlug, type CatedraGlyph } from "@/lib/catedra-types";
import { getCatedra, getUserCatedraSlug, stripInviteCode, updateCatedra } from "@/lib/catedras";
import type { BannerId, TintId } from "@/lib/profile";
import { redis } from "@/lib/ranking";

// Reads a single Cátedra (GET) or updates its identity & invite code (PATCH, Titular only).

let editLimiter: Ratelimit | null = null;
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { slug } = await params;
  if (!isValidCatedraSlug(slug)) return fail("not-found", 404);

  const catedra = await getCatedra(db, slug);
  if (!catedra) return fail("not-found", 404);

  const { userId } = await auth();
  const isMember = userId ? (await getUserCatedraSlug(db, userId)) === slug : false;

  return Response.json(
    { catedra: isMember ? catedra : stripInviteCode(catedra) },
    { headers: { "cache-control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);

  const { slug } = await params;
  if (!isValidCatedraSlug(slug)) return fail("not-found", 404);

  editLimiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(20, "1 m"), prefix: "cat:edit:rl" });
  if (!(await editLimiter.limit(userId)).success) return fail("slow-down", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }

  const res = await updateCatedra(db, slug, userId, {
    name: typeof body?.name === "string" ? body.name : undefined,
    tag: typeof body?.tag === "string" ? body.tag : undefined,
    glyph: body?.glyph as CatedraGlyph | undefined,
    tint: body?.tint as TintId | undefined,
    banner: body?.banner as BannerId | undefined,
    motto: typeof body?.motto === "string" ? body.motto : undefined,
    open: typeof body?.open === "boolean" ? body.open : undefined,
    rotateInvite: body?.rotateInvite === true,
  });

  if (!res.ok) {
    const status = res.error === "not-found" ? 404 : res.error === "forbidden" ? 403 : 400;
    return fail(res.error, status);
  }

  return Response.json({ catedra: res.catedra });
}
