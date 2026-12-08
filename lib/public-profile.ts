// Public player profiles and opted-in directory search. Server only.
//
// Only players who opted in to show their name in the ranking (`rk:optin`) are
// visible to others or searchable. Emails and private Clerk fields are never
// returned or matched during search.

import "server-only";
import { cacheLife } from "next/cache";
import { createClerkClient } from "@clerk/nextjs/server";
import type { Redis } from "@upstash/redis";
import { achievements, showcaseBadges, type Achievement } from "./achievements";
import { profileView, readCloud, type CloudStats, type ProfileView } from "./cloud";
import type { GameSlug } from "./games";
import { readProfile, type ProfileInfo } from "./profile";
import { OPT_IN } from "./ranking";

export const SEARCH_MIN = 2;
export const SEARCH_MAX = 40;
/** Small opted-in directories are scanned in full (cached) so Portuguese diacritics always match. */
export const DIRECTORY_SCAN_LIMIT = 250;
const CLERK_PAGE_SIZE = 100;

const USER_ID_RE = /^user_[A-Za-z0-9]{10,64}$/;
const EMPTY_CLOUD: CloudStats = { v: 1, totals: {}, recent: {}, bestStreak: 0 };

export interface ClerkUserLike {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  hasImage?: boolean;
  imageUrl?: string | null;
  createdAt?: number | Date | null;
  unsafeMetadata?: Record<string, unknown> | null;
}

export interface PlayerCard {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
}

export interface PublicPlayerSummary {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
  plays: number;
  average: number;
  earnedCount: number;
}

export interface PublicProfileData {
  id: string;
  name: string;
  image: string | null;
  since: string | null;
  info: ProfileInfo;
  view: ProfileView;
  medals: Achievement[];
  badges: Achievement[];
}

export const isValidUserId = (id: string): boolean => USER_ID_RE.test(id);

/** Case- and accent-insensitive normalization for pt-BR player name matching. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/\s+/g, " ")
    .trim();
}

/** Public display name for a Clerk user — never falls back to an e-mail address. */
export function publicDisplayName(user: Pick<ClerkUserLike, "firstName" | "lastName" | "username">): string {
  return [user.firstName, user.lastName].filter(Boolean).join(" ").trim() || user.username || "Jogador";
}

function toIsoDate(value: number | Date | null | undefined): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  return null;
}

/** Builds a safe public profile payload (zero e-mail or private fields) from a Clerk user. */
export function buildPublicProfile(user: ClerkUserLike, today: string): PublicProfileData {
  const info = readProfile(user.unsafeMetadata);
  const stats = readCloud(user.unsafeMetadata) ?? EMPTY_CLOUD;
  const view = profileView(stats, today);
  const medals = achievements(stats, view);
  const badges = showcaseBadges(medals, info.badges);
  return {
    id: user.id,
    name: publicDisplayName(user),
    image: user.hasImage && user.imageUrl ? user.imageUrl : null,
    since: toIsoDate(user.createdAt),
    info,
    view,
    medals,
    badges,
  };
}

/** Builds a compact summary card for player search results. */
export function buildPublicSummary(user: ClerkUserLike, today: string): PublicPlayerSummary {
  const info = readProfile(user.unsafeMetadata);
  const stats = readCloud(user.unsafeMetadata) ?? EMPTY_CLOUD;
  const view = profileView(stats, today);
  const medals = achievements(stats, view);
  const badges = showcaseBadges(medals, info.badges, 3).map(({ id, title, rarity }) => ({ id, title, rarity }));
  return {
    id: user.id,
    name: publicDisplayName(user),
    image: user.hasImage && user.imageUrl ? user.imageUrl : null,
    glyph: info.avatar === "jogo" ? info.favorite : null,
    badges,
    plays: view.plays,
    average: view.average,
    earnedCount: medals.filter((m) => m.earned).length,
  };
}

/** Filters and ranks public players by normalized display name only (never e-mail). */
export function rankSearchMatches(players: PublicPlayerSummary[], normQuery: string, limit: number): PublicPlayerSummary[] {
  return players
    .filter((p) => normalizeSearch(p.name).includes(normQuery))
    .sort((a, b) => {
      const aPrefix = normalizeSearch(a.name).startsWith(normQuery) ? 1 : 0;
      const bPrefix = normalizeSearch(b.name).startsWith(normQuery) ? 1 : 0;
      if (aPrefix !== bPrefix) return bPrefix - aPrefix;
      if (a.plays !== b.plays) return b.plays - a.plays;
      return a.name.localeCompare(b.name, "pt-BR");
    })
    .slice(0, limit);
}

/** Fetches one player's public profile from Clerk, cached for a few minutes. */
export async function fetchPublicProfile(userId: string, today: string): Promise<PublicProfileData | null> {
  "use cache";
  cacheLife("minutes");
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  try {
    const user = await clerk.users.getUser(userId);
    return buildPublicProfile(user, today);
  } catch {
    return null;
  }
}

/** Fetches compact display cards (name, avatar, top 3 badges) for a list of Clerk userIds, cached briefly. */
export async function lookupPlayerCards(ids: string[], today: string): Promise<Record<string, PlayerCard>> {
  "use cache";
  cacheLife("minutes");
  if (!ids.length) return {};
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const out: Record<string, PlayerCard> = {};
  for (let i = 0; i < ids.length; i += CLERK_PAGE_SIZE) {
    const chunk = ids.slice(i, i + CLERK_PAGE_SIZE);
    const { data } = await clerk.users.getUserList({ userId: chunk, limit: chunk.length });
    for (const u of data) {
      const profile = readProfile(u.unsafeMetadata);
      const cloud = readCloud(u.unsafeMetadata);
      const medals = cloud ? achievements(cloud, profileView(cloud, today)) : [];
      const badges = showcaseBadges(medals, profile.badges, 3).map(({ id, title, rarity }) => ({ id, title, rarity }));
      out[u.id] = {
        id: u.id,
        name: publicDisplayName(u),
        image: u.hasImage && u.imageUrl ? u.imageUrl : null,
        glyph: profile.avatar === "jogo" ? profile.favorite : null,
        badges,
      };
    }
  }
  return out;
}

/** Fetches summaries for all opted-in ids in chunks, cached for a few minutes. */
export async function fetchOptedInDirectory(ids: string[], today: string): Promise<PublicPlayerSummary[]> {
  "use cache";
  cacheLife("minutes");
  if (!ids.length) return [];
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const out: PublicPlayerSummary[] = [];
  for (let i = 0; i < ids.length; i += CLERK_PAGE_SIZE) {
    const chunk = ids.slice(i, i + CLERK_PAGE_SIZE);
    const { data } = await clerk.users.getUserList({ userId: chunk, limit: chunk.length });
    for (const user of data) out.push(buildPublicSummary(user, today));
  }
  return out;
}

/**
 * Searches opted-in players by their public display name.
 * Never returns anonymous players and never matches against e-mail addresses.
 */
export async function searchOptedInPlayers(
  db: Redis,
  rawQuery: string,
  today: string,
  limit = 8,
): Promise<PublicPlayerSummary[]> {
  const cleaned = rawQuery.trim().slice(0, SEARCH_MAX);
  const norm = normalizeSearch(cleaned);
  if (norm.length < SEARCH_MIN) return [];

  const count = await db.scard(OPT_IN);
  if (count === 0) return [];

  if (count <= DIRECTORY_SCAN_LIMIT) {
    const ids = ((await db.smembers(OPT_IN)) as string[]).map(String).sort();
    const directory = await fetchOptedInDirectory(ids, today);
    return rankSearchMatches(directory, norm, limit);
  }

  // Larger directories: ask Clerk for candidates, verify opt-in in Redis, and match display name only.
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const { data } = await clerk.users.getUserList({ query: cleaned, limit: 30 });
  if (!data.length) return [];
  const flags = (await db.smismember(OPT_IN, data.map((u) => u.id))) as number[];
  const opted = data.filter((_, i) => flags[i] === 1).map((u) => buildPublicSummary(u, today));
  return rankSearchMatches(opted, norm, limit);
}
