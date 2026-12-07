import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { dateKey } from "@/lib/daily";
import { SEARCH_MIN, searchOptedInPlayers } from "@/lib/public-profile";
import { redis } from "@/lib/ranking";
import { sender } from "@/lib/sender";

// Public player search: finds players who opted in to show their name on the ranking.
// Rate-limited per hashed IP; never searches anonymous players or e-mail addresses.

let limiter: Ratelimit | null = null;

export async function GET(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return Response.json({ error: "unavailable" }, { status: 503 });

  const q = new URL(request.url).searchParams.get("q") ?? "";
  if (q.trim().length < SEARCH_MIN) {
    return Response.json({ players: [] });
  }

  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "ps:rl" });
  if (!(await limiter.limit(await sender(request))).success) {
    return Response.json({ error: "slow-down" }, { status: 429 });
  }

  const players = await searchOptedInPlayers(db, q, dateKey());
  return Response.json({ players }, { headers: { "cache-control": "private, max-age=30" } });
}
