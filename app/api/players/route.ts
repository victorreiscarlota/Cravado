import { Ratelimit } from "@upstash/ratelimit";
import { dateKey } from "@/lib/daily";
import { PLAYER_ID, playersKey } from "@/lib/players";
import { redis } from "@/lib/ranking";

// Today's players: POST adds this browser's random id (once a day), GET says how many.
// The count is a HyperLogLog estimate; the ids themselves are never stored.

let limiter: Ratelimit | null = null;

/** The address, hashed: enough to slow down one sender, never stored as it is. */
async function sender(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return Buffer.from(digest).toString("hex").slice(0, 24);
}

export async function GET() {
  const db = redis();
  const today = db ? await db.pfcount(playersKey(dateKey())) : 0;
  // Everyone sees the same number: cache it at the edge for a minute
  return Response.json({ today }, { headers: { "cache-control": "public, s-maxage=60, stale-while-revalidate=300" } });
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  const id = body?.id;
  if (typeof id !== "string" || !PLAYER_ID.test(id)) return Response.json({ error: "invalid" }, { status: 400 });

  const db = redis();
  if (!db) return new Response(null, { status: 204 });
  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "pl:rl" });
  if (!(await limiter.limit(await sender(request))).success) return Response.json({ error: "slow-down" }, { status: 429 });

  const key = playersKey(dateKey());
  await db.pfadd(key, id);
  await db.expire(key, 3 * 24 * 60 * 60);
  return new Response(null, { status: 204 });
}
