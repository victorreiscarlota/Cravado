import { Ratelimit } from "@upstash/ratelimit";
import { redis } from "@/lib/ranking";
import { MISS_KEEP, missKey, missText } from "@/lib/raro/misses";
import { CATEGORIES, findAnswer, MAX_TEXT, type CategoryId } from "@/lib/rules/raro";

// An answer Raro didn't recognise, sent by the game as it happens. Counted per question,
// with nothing about who typed it, so the answer lists can grow where players look.

let limiter: Ratelimit | null = null;

const done = () => new Response(null, { status: 204 });
const fail = (error: string, status: number) => Response.json({ error }, { status });

/** The address, hashed: enough to slow down one sender, never stored as it is. */
async function sender(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return Buffer.from(digest).toString("hex").slice(0, 24);
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }
  const { category, text } = body ?? {};
  if (typeof category !== "string" || !Object.hasOwn(CATEGORIES, category) || typeof text !== "string") {
    return fail("invalid", 400);
  }
  const answer = missText(text);
  if (!answer || answer.length > MAX_TEXT) return fail("invalid", 400);
  // An answer the list does know isn't missing (an old page could still send one)
  if (findAnswer(category as CategoryId, answer)) return done();

  const db = redis();
  if (!db) return done();
  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(40, "1 m"), prefix: "raro:rl" });
  if (!(await limiter.limit(await sender(request))).success) return fail("slow-down", 429);

  const key = missKey(category);
  await db.zincrby(key, 1, answer);
  // Now and then, drop all but the most typed answers
  if (Math.random() < 0.02) await db.zremrangebyrank(key, 0, -(MISS_KEEP + 1));
  return done();
}
