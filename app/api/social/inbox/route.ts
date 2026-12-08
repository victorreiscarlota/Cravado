import { auth } from "@clerk/nextjs/server";
import { AUTH_ENABLED } from "@/lib/auth";
import { getCatedra, getUserCatedraSlug, listIncomingCatedraInvites } from "@/lib/catedras";
import { dateKey } from "@/lib/daily";
import { lookupPlayerCards } from "@/lib/public-profile";
import { isOptedIn, redis } from "@/lib/ranking";
import { listFriends, listIncomingFriendRequests } from "@/lib/social";

// Unified social inbox for the signed-in player: Colegas, pending friend requests,
// pending Cátedra invites, and the player's current Cátedra.

export async function GET() {
  const db = redis();
  if (!AUTH_ENABLED || !db) return Response.json({ error: "unavailable" }, { status: 503 });

  const { userId } = await auth();
  if (!userId) return Response.json({ error: "signed-out" }, { status: 401 });

  const [optedIn, friendIds, rawRequests, rawInvites, mySlug] = await Promise.all([
    isOptedIn(db, userId),
    listFriends(db, userId),
    listIncomingFriendRequests(db, userId),
    listIncomingCatedraInvites(db, userId),
    getUserCatedraSlug(db, userId),
  ]);

  const myCatedra = mySlug ? await getCatedra(db, mySlug) : null;

  const lookupIds = [
    ...new Set([
      ...friendIds,
      ...rawRequests.map((r) => r.userId),
      ...rawInvites.map((inv) => inv.from),
    ]),
  ].sort();

  const cards = lookupIds.length ? await lookupPlayerCards(lookupIds, dateKey()) : {};

  const friends = friendIds
    .map((id) => cards[id] ?? { id, name: "Jogador", image: null, glyph: null, badges: [] })
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

  const friendRequests = rawRequests.map((r) => ({
    userId: r.userId,
    at: r.at,
    name: cards[r.userId]?.name ?? "Jogador",
    image: cards[r.userId]?.image ?? null,
    glyph: cards[r.userId]?.glyph ?? null,
  }));

  const catedraInvites = rawInvites.map((inv) => ({
    ...inv,
    fromName: cards[inv.from]?.name ?? "Titular",
  }));

  return Response.json(
    { optedIn, friends, friendRequests, catedraInvites, myCatedra },
    { headers: { "cache-control": "no-store" } },
  );
}
