import { Ratelimit } from "@upstash/ratelimit";
import { dateKey } from "@/lib/daily";
import { redis } from "@/lib/ranking";
import { MISS_KEEP, missKey, missText } from "@/lib/raro/misses";
import { isCategory } from "@/lib/raro/questions";
import { daySet } from "@/lib/raro/source";
import { buildSet, findAnswer, MAX_TEXT } from "@/lib/rules/raro";
import { sender } from "@/lib/sender";

// An answer Raro didn't recognise, sent by the game as it happens. Counted per question,
// with nothing about who typed it, so the answers can grow where players look.

let limiter: Ratelimit | null = null;

const done = () => new Response(null, { status: 204 });
const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }
  const { category, text } = body ?? {};
  if (!isCategory(category) || typeof text !== "string") return fail("invalid", 400);
  const answer = missText(text);
  if (!answer || answer.length > MAX_TEXT) return fail("invalid", 400);
  // An answer today's set does know isn't missing (an old page could still send one)
  const set = await daySet(dateKey(), category).catch(() => null);
  if (set && findAnswer(buildSet(set), answer)) return done();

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
