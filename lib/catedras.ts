// Cátedras (academic player groups) storage and leaderboard scoring on Upstash Redis. Server only.
//
//   cat:meta:{slug}                       hash: name, tag, glyph, tint, banner, motto, ownerId, open, inviteCode, createdAt
//   cat:members:{slug}                    zset: userId -> joinedAtMs (cap CATEDRA_MAX_MEMBERS)
//   cat:user:{uid}                        string: current Cátedra slug (1 per player)
//   cat:invite:{code}                     string: slug (O(1) invite code resolution)
//   cat:invites:in:{uid}                  hash: slug -> JSON({ from, at })
//   cat:open                              set: slugs of open Cátedras
//   cat:day:{day}:{diff}:{board}          zset: slug -> Top-5 daily average (tenths, min 3 active members)
//   cat:daym:{day}:{diff}:{board}:{slug}  zset: userId -> daily score (tenths)

import "server-only";
import type { Redis } from "@upstash/redis";
import {
  CATEDRA_MAX_MEMBERS,
  CATEDRA_MIN_RANK_ACTIVE,
  CATEDRA_NAME_MIN,
  CATEDRA_TAG_MIN,
  CATEDRA_TOP_N,
  cleanCatedraMotto,
  cleanCatedraName,
  cleanCatedraTag,
  isBannerId,
  isCatedraGlyph,
  isTintId,
  isValidCatedraSlug,
  isValidInviteCode,
  slugifyCatedra,
  type CatedraBadgeRef,
  type CatedraFull,
  type CatedraGlyph,
  type CatedraPublic,
} from "./catedra-types";
import type { Difficulty } from "./config";
import type { GameSlug } from "./games";
import type { BannerId, TintId } from "./profile";
import { normalizeSearch } from "./public-profile";
import { avgKey, dayKey, type Board, type Scope } from "./ranking";

const DAY_TTL_SECONDS = 45 * 86_400;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const metaKey = (slug: string) => `cat:meta:${slug}`;
export const membersKey = (slug: string) => `cat:members:${slug}`;
export const userCatedraKey = (uid: string) => `cat:user:${uid}`;
export const inviteCodeKey = (code: string) => `cat:invite:${code}`;
export const invitesInKey = (uid: string) => `cat:invites:in:${uid}`;
export const OPEN_CATEDRAS = "cat:open";
export const catDayKey = (day: string, difficulty: Difficulty, board: Board) => `cat:day:${day}:${difficulty}:${board}`;
export const catDayMembersKey = (day: string, difficulty: Difficulty, board: Board, slug: string) =>
  `cat:daym:${day}:${difficulty}:${board}:${slug}`;

export function generateInviteCode(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
  return out;
}

function parseMeta(slug: string, raw: Record<string, unknown> | null, memberCount: number): CatedraFull | null {
  if (!raw || typeof raw.name !== "string" || typeof raw.ownerId !== "string") return null;
  const glyph: CatedraGlyph = isCatedraGlyph(raw.glyph) ? raw.glyph : "regua";
  const tint: TintId = isTintId(raw.tint) ? raw.tint : "auto";
  const banner: BannerId = isBannerId(raw.banner) ? raw.banner : "regua";
  return {
    slug,
    name: raw.name,
    tag: typeof raw.tag === "string" ? raw.tag : "CRV",
    glyph,
    tint,
    banner,
    motto: typeof raw.motto === "string" ? raw.motto : "",
    ownerId: raw.ownerId,
    open: raw.open === "1" || raw.open === 1 || raw.open === true,
    inviteCode: typeof raw.inviteCode === "string" ? raw.inviteCode : "",
    memberCount,
    createdAt: Number(raw.createdAt) || 0,
  };
}

export function stripInviteCode(c: CatedraFull): CatedraPublic {
  const { inviteCode: _code, ...pub } = c;
  void _code;
  return pub;
}

export async function getUserCatedraSlug(db: Redis, uid: string): Promise<string | null> {
  const val = await db.get<string>(userCatedraKey(uid));
  return typeof val === "string" && isValidCatedraSlug(val) ? val : null;
}

/** Batch-resolves Cátedra badge refs for a list of players (1 mget + parallel metadata lookups). */
export async function getPlayerCatedras(db: Redis, userIds: string[]): Promise<Record<string, CatedraBadgeRef>> {
  if (!userIds.length) return {};
  const slugsRaw = await db.mget<(string | null)[]>(...userIds.map(userCatedraKey));
  const userToSlug = new Map<string, string>();
  const uniqueSlugs = new Set<string>();
  userIds.forEach((uid, i) => {
    const s = slugsRaw[i];
    if (typeof s === "string" && isValidCatedraSlug(s)) {
      userToSlug.set(uid, s);
      uniqueSlugs.add(s);
    }
  });
  if (!uniqueSlugs.size) return {};
  const slugList = [...uniqueSlugs];
  const metas = await Promise.all(slugList.map((s) => db.hgetall<Record<string, unknown>>(metaKey(s))));
  const bySlug = new Map<string, CatedraBadgeRef>();
  slugList.forEach((slug, i) => {
    const parsed = parseMeta(slug, metas[i], 0);
    if (parsed) bySlug.set(slug, { slug, name: parsed.name, tag: parsed.tag, tint: parsed.tint, glyph: parsed.glyph });
  });
  const out: Record<string, CatedraBadgeRef> = {};
  for (const [uid, slug] of userToSlug) {
    const ref = bySlug.get(slug);
    if (ref) out[uid] = ref;
  }
  return out;
}

export async function getCatedra(db: Redis, slug: string): Promise<CatedraFull | null> {
  if (!isValidCatedraSlug(slug)) return null;
  const [raw, count] = await Promise.all([
    db.hgetall<Record<string, unknown>>(metaKey(slug)),
    db.zcard(membersKey(slug)),
  ]);
  return parseMeta(slug, raw, count);
}

export async function getCatedraMembers(db: Redis, slug: string): Promise<{ userId: string; joinedAt: number }[]> {
  const raw = await db.zrange<(string | number)[]>(membersKey(slug), 0, CATEDRA_MAX_MEMBERS - 1, { withScores: true });
  const out: { userId: string; joinedAt: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    out.push({ userId: String(raw[i]), joinedAt: Number(raw[i + 1]) || 0 });
  }
  return out;
}

export async function resolveInviteCode(db: Redis, code: string): Promise<CatedraPublic | null> {
  const clean = code.trim().toUpperCase();
  if (!isValidInviteCode(clean)) return null;
  const slug = await db.get<string>(inviteCodeKey(clean));
  if (!slug) return null;
  const full = await getCatedra(db, slug);
  if (!full || full.inviteCode !== clean) return null;
  return stripInviteCode(full);
}

export async function listOpenCatedras(db: Redis, rawQuery = "", limit = 40): Promise<CatedraPublic[]> {
  const slugs = ((await db.smembers(OPEN_CATEDRAS)) as string[]).map(String).filter(isValidCatedraSlug);
  if (!slugs.length) return [];
  const all = (await Promise.all(slugs.map((s) => getCatedra(db, s))))
    .filter((c): c is CatedraFull => Boolean(c && c.open && c.memberCount > 0))
    .map(stripInviteCode);
  const norm = normalizeSearch(rawQuery);
  const filtered = norm
    ? all.filter((c) => normalizeSearch(c.name).includes(norm) || normalizeSearch(c.tag).includes(norm))
    : all;
  return filtered
    .sort((a, b) => b.memberCount - a.memberCount || a.name.localeCompare(b.name, "pt-BR"))
    .slice(0, limit);
}

export interface CreateCatedraInput {
  name: string;
  tag: string;
  glyph?: CatedraGlyph;
  tint?: TintId;
  banner?: BannerId;
  motto?: string;
  open?: boolean;
}

export async function createCatedra(
  db: Redis,
  ownerId: string,
  input: CreateCatedraInput,
): Promise<{ ok: true; catedra: CatedraFull } | { ok: false; error: string }> {
  const name = cleanCatedraName(input.name ?? "");
  const tag = cleanCatedraTag(input.tag ?? "");
  if (name.length < CATEDRA_NAME_MIN) return { ok: false, error: "name-short" };
  if (tag.length < CATEDRA_TAG_MIN) return { ok: false, error: "tag-short" };
  const slug = slugifyCatedra(name);
  if (!isValidCatedraSlug(slug)) return { ok: false, error: "name-invalid" };

  const existingUserSlug = await getUserCatedraSlug(db, ownerId);
  if (existingUserSlug) return { ok: false, error: "already-in-catedra" };

  const exists = await db.exists(metaKey(slug));
  if (exists === 1) return { ok: false, error: "name-taken" };

  const glyph: CatedraGlyph = isCatedraGlyph(input.glyph) ? input.glyph : "regua";
  const tint: TintId = isTintId(input.tint) ? input.tint : "auto";
  const banner: BannerId = isBannerId(input.banner) ? input.banner : "regua";
  const motto = cleanCatedraMotto(input.motto ?? "");
  const open = input.open !== false;
  const inviteCode = generateInviteCode();
  const now = Date.now();

  await Promise.all([
    db.hset(metaKey(slug), {
      name,
      tag,
      glyph,
      tint,
      banner,
      motto,
      ownerId,
      open: open ? "1" : "0",
      inviteCode,
      createdAt: String(now),
    }),
    db.zadd(membersKey(slug), { score: now, member: ownerId }),
    db.set(userCatedraKey(ownerId), slug),
    db.set(inviteCodeKey(inviteCode), slug),
    open ? db.sadd(OPEN_CATEDRAS, slug) : Promise.resolve(),
  ]);

  return {
    ok: true,
    catedra: {
      slug,
      name,
      tag,
      glyph,
      tint,
      banner,
      motto,
      ownerId,
      open,
      inviteCode,
      memberCount: 1,
      createdAt: now,
    },
  };
}

export async function updateCatedra(
  db: Redis,
  slug: string,
  actorId: string,
  patch: Partial<CreateCatedraInput> & { rotateInvite?: boolean },
): Promise<{ ok: true; catedra: CatedraFull } | { ok: false; error: string }> {
  const current = await getCatedra(db, slug);
  if (!current) return { ok: false, error: "not-found" };
  if (current.ownerId !== actorId) return { ok: false, error: "forbidden" };

  const name = patch.name !== undefined ? cleanCatedraName(patch.name) : current.name;
  const tag = patch.tag !== undefined ? cleanCatedraTag(patch.tag) : current.tag;
  if (name.length < CATEDRA_NAME_MIN) return { ok: false, error: "name-short" };
  if (tag.length < CATEDRA_TAG_MIN) return { ok: false, error: "tag-short" };

  const glyph = patch.glyph !== undefined && isCatedraGlyph(patch.glyph) ? patch.glyph : current.glyph;
  const tint = patch.tint !== undefined && isTintId(patch.tint) ? patch.tint : current.tint;
  const banner = patch.banner !== undefined && isBannerId(patch.banner) ? patch.banner : current.banner;
  const motto = patch.motto !== undefined ? cleanCatedraMotto(patch.motto) : current.motto;
  const open = patch.open !== undefined ? Boolean(patch.open) : current.open;
  const inviteCode = patch.rotateInvite ? generateInviteCode() : current.inviteCode;

  const ops: Promise<unknown>[] = [
    db.hset(metaKey(slug), {
      name,
      tag,
      glyph,
      tint,
      banner,
      motto,
      open: open ? "1" : "0",
      inviteCode,
    }),
    open ? db.sadd(OPEN_CATEDRAS, slug) : db.srem(OPEN_CATEDRAS, slug),
  ];
  if (patch.rotateInvite) {
    if (current.inviteCode) ops.push(db.del(inviteCodeKey(current.inviteCode)));
    ops.push(db.set(inviteCodeKey(inviteCode), slug));
  }
  await Promise.all(ops);

  return {
    ok: true,
    catedra: { ...current, name, tag, glyph, tint, banner, motto, open, inviteCode },
  };
}

export async function joinCatedra(
  db: Redis,
  uid: string,
  slug: string,
  opts?: { code?: string },
): Promise<{ ok: true; catedra: CatedraFull } | { ok: false; error: string }> {
  const catedra = await getCatedra(db, slug);
  if (!catedra) return { ok: false, error: "not-found" };

  const currentSlug = await getUserCatedraSlug(db, uid);
  if (currentSlug === slug) return { ok: true, catedra };
  if (currentSlug) return { ok: false, error: "already-in-catedra" };
  if (catedra.memberCount >= CATEDRA_MAX_MEMBERS) return { ok: false, error: "full" };

  const codeMatch = Boolean(opts?.code && opts.code.trim().toUpperCase() === catedra.inviteCode);
  const invited = (await db.hexists(invitesInKey(uid), slug)) === 1;
  if (!catedra.open && !codeMatch && !invited) return { ok: false, error: "invite-required" };

  await Promise.all([
    db.zadd(membersKey(slug), { score: Date.now(), member: uid }),
    db.set(userCatedraKey(uid), slug),
    db.hdel(invitesInKey(uid), slug),
  ]);
  return { ok: true, catedra: { ...catedra, memberCount: catedra.memberCount + 1 } };
}

export async function leaveCatedra(
  db: Redis,
  uid: string,
  slug: string,
): Promise<{ ok: true; dissolved: boolean } | { ok: false; error: string }> {
  const catedra = await getCatedra(db, slug);
  if (!catedra) return { ok: false, error: "not-found" };
  const score = await db.zscore(membersKey(slug), uid);
  if (score === null) return { ok: false, error: "not-member" };

  await Promise.all([db.zrem(membersKey(slug), uid), db.del(userCatedraKey(uid))]);

  const remaining = (await db.zrange<string[]>(membersKey(slug), 0, 0)).map(String);
  if (!remaining.length) {
    await Promise.all([
      db.del(metaKey(slug)),
      db.del(membersKey(slug)),
      catedra.inviteCode ? db.del(inviteCodeKey(catedra.inviteCode)) : Promise.resolve(),
      db.srem(OPEN_CATEDRAS, slug),
    ]);
    return { ok: true, dissolved: true };
  }

  if (catedra.ownerId === uid) {
    await db.hset(metaKey(slug), { ownerId: remaining[0] });
  }
  return { ok: true, dissolved: false };
}

export async function inviteToCatedra(
  db: Redis,
  slug: string,
  actorId: string,
  targetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const catedra = await getCatedra(db, slug);
  if (!catedra) return { ok: false, error: "not-found" };
  if (catedra.ownerId !== actorId) return { ok: false, error: "forbidden" };
  if (actorId === targetId) return { ok: false, error: "invalid" };
  if (catedra.memberCount >= CATEDRA_MAX_MEMBERS) return { ok: false, error: "full" };

  const alreadyMember = (await db.zscore(membersKey(slug), targetId)) !== null;
  if (alreadyMember) return { ok: false, error: "already-member" };

  await db.hset(invitesInKey(targetId), {
    [slug]: JSON.stringify({ from: actorId, at: Date.now() }),
  });
  return { ok: true };
}

export interface IncomingCatedraInvite {
  slug: string;
  name: string;
  tag: string;
  glyph: CatedraGlyph;
  tint: TintId;
  from: string;
  at: number;
}

export async function listIncomingCatedraInvites(db: Redis, uid: string): Promise<IncomingCatedraInvite[]> {
  const raw = (await db.hgetall<Record<string, unknown>>(invitesInKey(uid))) ?? {};
  const entries = Object.entries(raw);
  if (!entries.length) return [];
  const results = await Promise.all(
    entries.map(async ([slug, payload]) => {
      const catedra = await getCatedra(db, slug);
      if (!catedra) {
        await db.hdel(invitesInKey(uid), slug);
        return null;
      }
      let from = catedra.ownerId;
      let at = 0;
      try {
        const parsed = typeof payload === "string" ? (JSON.parse(payload) as { from?: string; at?: number }) : (payload as { from?: string; at?: number });
        if (parsed?.from) from = parsed.from;
        if (parsed?.at) at = Number(parsed.at) || 0;
      } catch {
        // Keep defaults.
      }
      return { slug, name: catedra.name, tag: catedra.tag, glyph: catedra.glyph, tint: catedra.tint, from, at };
    }),
  );
  return results.filter((x): x is IncomingCatedraInvite => Boolean(x)).sort((a, b) => b.at - a.at);
}

export async function declineCatedraInvite(db: Redis, uid: string, slug: string): Promise<void> {
  await db.hdel(invitesInKey(uid), slug);
}

export async function kickFromCatedra(
  db: Redis,
  slug: string,
  actorId: string,
  targetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const catedra = await getCatedra(db, slug);
  if (!catedra) return { ok: false, error: "not-found" };
  if (catedra.ownerId !== actorId) return { ok: false, error: "forbidden" };
  if (targetId === actorId) return { ok: false, error: "invalid" };
  const member = await db.zscore(membersKey(slug), targetId);
  if (member === null) return { ok: false, error: "not-member" };
  await Promise.all([db.zrem(membersKey(slug), targetId), db.del(userCatedraKey(targetId))]);
  return { ok: true };
}

export async function transferCatedraOwner(
  db: Redis,
  slug: string,
  actorId: string,
  targetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const catedra = await getCatedra(db, slug);
  if (!catedra) return { ok: false, error: "not-found" };
  if (catedra.ownerId !== actorId) return { ok: false, error: "forbidden" };
  if (targetId === actorId) return { ok: false, error: "invalid" };
  const member = await db.zscore(membersKey(slug), targetId);
  if (member === null) return { ok: false, error: "not-member" };
  await db.hset(metaKey(slug), { ownerId: targetId });
  return { ok: true };
}

/**
 * Updates a player's Cátedra daily board when they finish a verified daily challenge.
 * Scores each Cátedra by the average of up to its top 5 active members (min 3 active).
 */
export async function recordCatedraDaily(
  db: Redis,
  uid: string,
  game: GameSlug,
  difficulty: Difficulty,
  day: string,
  total: number,
): Promise<void> {
  const slug = await getUserCatedraSlug(db, uid);
  if (!slug) return;

  const gameMembers = catDayMembersKey(day, difficulty, game, slug);
  const allMembers = catDayMembersKey(day, difficulty, "all", slug);

  await Promise.all([
    db.zadd(gameMembers, { score: total, member: uid }),
    db.expire(gameMembers, DAY_TTL_SECONDS),
    db.zincrby(allMembers, total, uid),
    db.expire(allMembers, DAY_TTL_SECONDS),
  ]);

  const boards: [Board, string][] = [
    [game, gameMembers],
    ["all", allMembers],
  ];

  await Promise.all(
    boards.map(async ([board, mKey]) => {
      const [activeCount, topRaw] = await Promise.all([
        db.zcard(mKey),
        db.zrange<(string | number)[]>(mKey, 0, CATEDRA_TOP_N - 1, { rev: true, withScores: true }),
      ]);
      if (activeCount < CATEDRA_MIN_RANK_ACTIVE) return;
      const scores: number[] = [];
      for (let i = 1; i < topRaw.length; i += 2) scores.push(Number(topRaw[i]));
      if (!scores.length) return;
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      const bKey = catDayKey(day, difficulty, board);
      await Promise.all([db.zadd(bKey, { score: avg, member: slug }), db.expire(bKey, DAY_TTL_SECONDS)]);
    }),
  );
}

export interface CatedraBoardEntry {
  catedra: CatedraPublic;
  score: number;
  rank: number;
  activeToday: number;
}

/** Reads the public daily Cátedras leaderboard with competition ranking. */
export async function readCatedraBoard(
  db: Redis,
  day: string,
  difficulty: Difficulty,
  board: Board,
  limit: number,
): Promise<CatedraBoardEntry[]> {
  const raw = await db.zrange<(string | number)[]>(catDayKey(day, difficulty, board), 0, limit - 1, {
    rev: true,
    withScores: true,
  });
  const pairs: { slug: string; score: number }[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    pairs.push({ slug: String(raw[i]), score: Number(raw[i + 1]) });
  }
  if (!pairs.length) return [];

  const resolved = await Promise.all(
    pairs.map(async (p) => {
      const [catedra, activeToday] = await Promise.all([
        getCatedra(db, p.slug),
        db.zcard(catDayMembersKey(day, difficulty, board, p.slug)),
      ]);
      return catedra ? { catedra: stripInviteCode(catedra), score: p.score, activeToday } : null;
    }),
  );
  const valid = resolved.filter((r): r is { catedra: CatedraPublic; score: number; activeToday: number } => Boolean(r));
  return valid.map((row, i) => {
    let first = i;
    while (first > 0 && valid[first - 1].score === row.score) first--;
    return { ...row, rank: first + 1 };
  });
}

export interface SubsetBoardRow {
  userId: string;
  score: number | null;
  rank: number | null;
  playedToday: boolean;
}

/**
 * Reads live scores from the existing individual ranking sorted sets for a specific subset
 * of players (either a Cátedra's roster or a player's Colegas list) in two O(N) zmscore calls.
 */
export async function readSubsetBoard(
  db: Redis,
  userIds: string[],
  scope: Scope,
  day: string,
  difficulty: Difficulty,
  board: Board,
): Promise<SubsetBoardRow[]> {
  if (!userIds.length) return [];
  const scoreKey = scope === "day" ? dayKey(day, difficulty, board) : avgKey(difficulty, board);
  const todayAllKey = dayKey(day, difficulty, "all");

  const [scoresRaw, todayRaw] = await Promise.all([
    db.zmscore(scoreKey, userIds),
    db.zmscore(todayAllKey, userIds),
  ]);

  const rows = userIds.map((userId, i) => {
    const s = scoresRaw?.[i];
    const t = todayRaw?.[i];
    return {
      userId,
      score: s !== null && s !== undefined ? Number(s) : null,
      playedToday: t !== null && t !== undefined && Number(t) > 0,
    };
  });

  const scored = rows.filter((r) => r.score !== null).sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  const unscored = rows.filter((r) => r.score === null);

  const rankedScored: SubsetBoardRow[] = scored.map((r, i) => {
    let first = i;
    while (first > 0 && scored[first - 1].score === r.score) first--;
    return { ...r, rank: first + 1 };
  });

  return [...rankedScored, ...unscored.map((r) => ({ ...r, rank: null }))];
}
