import { auth } from "@clerk/nextjs/server";
import { AUTH_ENABLED } from "@/lib/auth";
import { anonName, isOptedIn, redis, setOptIn } from "@/lib/ranking";

// Whether the signed-in player shows in the ranking with their profile's name and photo.
// Everyone who plays is on the board; until they turn this on, under the neutral name it returns.

const fail = (error: string, status: number) => Response.json({ error }, { status });

export async function GET() {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);
  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);
  return Response.json({ optIn: await isOptedIn(db, userId), alias: anonName(userId) });
}

export async function POST(request: Request) {
  const db = redis();
  if (!AUTH_ENABLED || !db) return fail("unavailable", 503);
  const { userId } = await auth();
  if (!userId) return fail("signed-out", 401);
  let optIn: unknown;
  try {
    optIn = ((await request.json()) as { optIn?: unknown }).optIn;
  } catch {
    return fail("invalid", 400);
  }
  if (typeof optIn !== "boolean") return fail("invalid", 400);
  await setOptIn(db, userId, optIn);
  return Response.json({ optIn });
}
