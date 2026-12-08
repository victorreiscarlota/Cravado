import { auth } from "@clerk/nextjs/server";
import { Ratelimit } from "@upstash/ratelimit";
import { AUTH_ENABLED } from "@/lib/auth";
import { DIFFICULTIES, type Difficulty } from "@/lib/config";
import { dateKey } from "@/lib/daily";
import { GAMES, type GameSlug } from "@/lib/games";
import { recordCatedraDaily } from "@/lib/catedras";
import { recordDaily, redis } from "@/lib/ranking";
import { daySet } from "@/lib/raro/source";
import { scoreDaily } from "@/lib/rules";
import { buildSet } from "@/lib/rules/raro";

// A finished daily challenge arrives here from a signed-in player's browser. Only the
// answers are trusted, never a score: the server rebuilds the day's rounds from the
// date and scores them itself, then records the total once.

/** After midnight, yesterday's challenge may still arrive for this long (finished just before, sent just after). */
const GRACE_MS = 60 * 60 * 1000;

let limiter: Ratelimit | null = null;

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);

  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);

  // Nine games, two difficulties: a few sends a minute is all a real player makes.
  limiter ??= new Ratelimit({ redis: db, limiter: Ratelimit.slidingWindow(30, "1 m"), prefix: "rk:rl" });
  if (!(await limiter.limit(userId)).success) return fail("slow-down", 429);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("invalid", 400);
  }
  const { slug, difficulty, day, answers } = body ?? {};
  if (
    !GAMES.some((g) => g.slug === slug) ||
    !DIFFICULTIES.some((d) => d.id === difficulty) ||
    typeof day !== "string"
  ) {
    return fail("invalid", 400);
  }

  // Only today's challenge counts (and yesterday's, briefly after midnight).
  const now = Date.now();
  if (day !== dateKey(new Date(now)) && day !== dateKey(new Date(now - GRACE_MS))) return fail("too-late", 410);

  // Raro scores against the answers pinned for that day, the same the player was shown
  let scored: Awaited<ReturnType<typeof scoreDaily>>;
  try {
    scored = await scoreDaily(slug as GameSlug, difficulty as Difficulty, day, answers, {
      raroSet: async (question, d) => buildSet(await daySet(d, question)),
    });
  } catch (e) {
    console.error("Ranking: couldn't score", slug, day, e);
    return fail("unavailable", 503);
  }
  if (!scored) return fail("invalid", 400);

  const { added, total } = await recordDaily(db, userId, slug as GameSlug, difficulty as Difficulty, day, scored.total);
  if (added) {
    try {
      await recordCatedraDaily(db, userId, slug as GameSlug, difficulty as Difficulty, day, total);
    } catch (e) {
      console.error("Ranking: couldn't update Cátedra board", slug, day, e);
    }
  }
  return Response.json({ added, total });
}
