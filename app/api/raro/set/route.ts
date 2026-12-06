import { after } from "next/server";
import { addDays, dateKey } from "@/lib/daily";
import { isCategory } from "@/lib/raro/questions";
import { daySet } from "@/lib/raro/source";

// A Raro question's answers for a day, as the game shows and scores them: every answer with
// its other names and its points. GET /api/raro/set?d=YYYY-MM-DD&c=question
//
// A day's answers never change once pinned (lib/raro/source.ts), so they can be cached.

const fail = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const day = params.get("d");
  const question = params.get("c");
  if (!isCategory(question) || !day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("invalid", 400);
  // Today's, or yesterday's for a challenge finished after midnight: nothing else gets pinned
  const today = dateKey();
  if (day !== today && day !== addDays(today, -1)) return fail("other-day", 400);
  try {
    const set = await daySet(day, question, (task) => after(task));
    return Response.json(set, { headers: { "cache-control": "public, max-age=600, s-maxage=86400" } });
  } catch (e) {
    console.error("Raro: couldn't load answers", question, day, e);
    return fail("unavailable", 503);
  }
}
