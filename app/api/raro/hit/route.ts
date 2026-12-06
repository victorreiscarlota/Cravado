import { Ratelimit } from "@upstash/ratelimit";
import { dateKey } from "@/lib/daily";
import { redis } from "@/lib/ranking";
import { isCategory } from "@/lib/raro/questions";
import { countHit, daySet } from "@/lib/raro/source";
import { sender } from "@/lib/sender";

// An answer a Raro player gave, sent by the game as it happens. Counted per question and
// day, with nothing about who gave it: from the next day on, answers players give often
// are worth less and the ones nobody gives are worth more (lib/raro/rarity.ts).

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
  const { category, id } = body ?? {};
  if (!isCategory(category) || typeof id !== "string" || !id || id.length > 80) return fail("invalid", 400);

  const db = redis();
  if (!db) return done();
  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(40, "1 m"), prefix: "raro:rl:hit" });
  if (!(await limiter.limit(await sender(request))).success) return fail("slow-down", 429);

  // Only answers in today's set count: anything else would just fill the database
  const day = dateKey();
  const set = await daySet(day, category).catch(() => null);
  if (!set?.entries.some((e) => e[0] === id)) return done();
  await countHit(category, id, day);
  return done();
}
