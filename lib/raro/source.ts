// Where a Raro question's answers come from on a given day. Server only.
//
// Wikidata questions are fetched whole (lib/raro/wikidata.ts) and stored as versions; a
// question is fetched again once its version is a week old. Curated lists are stored as
// versions too, so a deploy that edits one doesn't change a day already being played.
//
// The first time a day needs a question, it is pinned: that day keeps the version current
// at that moment and the counts of answers players gave before it, which together decide
// every answer's points (lib/raro/rarity.ts). Everyone playing that day, and the ranking
// scoring it again, get exactly the same answers and points.
//
//   raro:v:{question}              JSON: the current version (id, source, when, size)
//   raro:set:{question}:{version}  JSON: the version's answers; old ones expire days after replaced
//   raro:pin:{day}:{question}      JSON: the day's version and earlier answer counts (3 days)
//   raro:hit:{question}            sorted set: answer id → times given, every day
//   raro:hit:{question}:{day}      sorted set: the same, that day only (3 days)
//
// Without the database (local development, CI) the bundled answers stand in, and nothing
// is fetched: tests never depend on Wikidata being reachable.

import "server-only";
import type { Redis } from "@upstash/redis";
import { addDays, hash32 } from "@/lib/daily";
import { redis } from "@/lib/ranking";
import type { RaroSetData } from "@/lib/rules/raro";
import { bundledData, bundledVersion, legacyData } from "./bundled";
import { CATEGORIES, isCategory, type CategoryId } from "./questions";
import { cleanEntries, dayRows, type Hits, type StoredEntry, type Version } from "./rarity";
import { questionsFor, SCHEDULE_FROM } from "./schedule";
import { ENDPOINT, parseRows, sparql, USER_AGENT, WIKIDATA } from "./wikidata";

const DAY_S = 86_400;
/** How long a day's pin and its answer counts are kept: today, and yesterday for late finishers. */
const PIN_TTL = 3 * DAY_S;
/** A replaced version lives this long, for days pinned to it. */
const OLD_VERSION_TTL = 3 * DAY_S;
/** A Wikidata version this old is fetched again. */
const REFRESH_MS = 7 * DAY_S * 1000;
/** After a failed fetch, wait this long before trying again. */
const RETRY_MS = 60 * 60 * 1000;
/** Fewer answers than this, or under half the last fetch, is an outage, not the real set. */
const MIN_ANSWERS = 15;
/**
 * Time the work after a reply may take: well inside any function time limit. What doesn't
 * fit is done by the next pin (the day's warm-up is tried again after an hour).
 */
const BUDGET_MS = 45_000;
/**
 * How long a cold Wikidata question (never fetched yet) waits for a live fetch before
 * falling back to the short bundled snapshot, so a day never gets stuck on 150 answers.
 */
const COLD_FETCH_MS = 12_000;

const metaKey = (q: CategoryId) => `raro:v:${q}`;
const versionKey = (q: CategoryId, id: string) => `raro:set:${q}:${id}`;
const pinKey = (day: string, q: CategoryId) => `raro:pin:${day}:${q}`;
export const hitKey = (q: CategoryId) => `raro:hit:${q}`;
export const dayHitKey = (q: CategoryId, day: string) => `raro:hit:${q}:${day}`;
const lockKey = (q: CategoryId) => `raro:lock:${q}`;
const warmKey = (day: string) => `raro:warm:${day}`;

interface Meta {
  id: string;
  source: Version["source"];
  /** When it was stored (ms). */
  at: number;
  /** Fetched from Wikidata, rather than the bundled answers standing in. */
  fetched: boolean;
  size: number;
  /** The last failed fetch (ms). */
  tried?: number;
}

interface Pin {
  v: string;
  hits: Hits;
}

/** Runs a task after the response is sent (`after` from next/server, in a route). */
export type Defer = (task: () => Promise<unknown>) => void;

// Versions never change and pins never change once made: each server instance keeps the
// ones it has read, so most requests never touch the database.
const days = new Map<string, RaroSetData>();
const versions = new Map<string, Version>();
const remember = <T>(map: Map<string, T>, key: string, value: T, cap: number) => {
  if (map.size >= cap) map.clear();
  map.set(key, value);
  return value;
};

const versionId = (v: Version) => `b${hash32(JSON.stringify(v.entries)).toString(36)}`;

/**
 * A question's answers for a day, with their points. Throws when the database fails, so
 * nobody is ever scored against different answers than the ones they were shown.
 * `defer` lets a route fetch stale Wikidata answers after it has replied.
 */
export async function daySet(day: string, question: CategoryId, defer?: Defer): Promise<RaroSetData> {
  if (!isCategory(question)) throw new Error(`Unknown question "${question}"`);
  if (day < SCHEDULE_FROM) {
    const legacy = legacyData(question);
    if (legacy) return legacy;
  }
  const memo = `${day}/${question}`;
  const known = days.get(memo);
  if (known) return known;

  const db = redis();
  if (!db) return remember(days, memo, bundledData(question), 500);

  let pin = await db.get<Pin>(pinKey(day, question));
  if (!pin) {
    let { meta, stale } = await currentVersion(db, question);
    // Should the database ever lose the current version, start again from the bundled answers
    if (!(await db.exists(versionKey(question, meta.id)))) ({ meta, stale } = await currentVersion(db, question, true));
    // Never fetched from Wikidata yet: fetch live before pinning (within a short timeout) so
    // the day gets the full catalog instead of the compact bundled snapshot.
    if (defer && stale && !meta.fetched) {
      const deadline = Date.now() + COLD_FETCH_MS;
      const outcome = await tryRefresh(question, deadline);
      if (outcome === "updated") {
        ({ meta, stale } = await currentVersion(db, question));
      } else if (outcome === "locked") {
        pin = await waitForCold(db, day, question, deadline);
        if (!pin) ({ meta, stale } = await currentVersion(db, question));
      }
    }
    if (!pin) {
      const fresh: Pin = { v: meta.id, hits: await earlierHits(db, question, day) };
      // Two first players at once: whoever pins first wins, the other reads that pin
      const won = await db.set(pinKey(day, question), fresh, { nx: true, ex: PIN_TTL });
      pin = won ? fresh : await db.get<Pin>(pinKey(day, question));
      if (!pin) throw new Error(`The pin for ${question} on ${day} vanished`);
      if (defer) defer(() => freshen(db, day, question, stale));
    }
  }
  const version = await loadVersion(db, question, pin.v);
  return remember(days, memo, { category: question, version: pin.v, entries: dayRows(version, pin.hits) }, 500);
}

/**
 * The question's current version, storing the bundled answers when it has none yet (or its
 * list changed, or `reset`).
 */
async function currentVersion(db: Redis, question: CategoryId, reset = false): Promise<{ meta: Meta; stale: boolean }> {
  const now = Date.now();
  const meta = reset ? null : await db.get<Meta>(metaKey(question));
  if (CATEGORIES[question].source === "wikidata" && meta) {
    const waited = now - (meta.tried ?? 0) > RETRY_MS;
    return { meta, stale: waited && (!meta.fetched || now - meta.at > REFRESH_MS) };
  }
  const bundled = bundledVersion(question);
  const id = versionId(bundled);
  if (meta?.id === id) return { meta, stale: false };
  const next: Meta = { id, source: bundled.source, at: now, fetched: false, size: bundled.entries.length };
  await db.set(versionKey(question, id), bundled);
  await db.set(metaKey(question), next);
  if (meta) await db.expire(versionKey(question, meta.id), OLD_VERSION_TTL);
  return { meta: next, stale: CATEGORIES[question].source === "wikidata" };
}

async function loadVersion(db: Redis, question: CategoryId, id: string): Promise<Version> {
  const key = `${question}/${id}`;
  const known = versions.get(key);
  if (known) return known;
  const stored = await db.get<Version>(versionKey(question, id));
  if (!stored) throw new Error(`Version ${id} of ${question} is missing`);
  return remember(versions, key, stored, 40);
}

/** How often each answer was given before `day`: every day's count, less that day's own. */
async function earlierHits(db: Redis, question: CategoryId, day: string): Promise<Hits> {
  const [all, today] = await Promise.all([
    db.zrange<(string | number)[]>(hitKey(question), 0, -1, { withScores: true }),
    db.zrange<(string | number)[]>(dayHitKey(question, day), 0, -1, { withScores: true }),
  ]);
  const hits: Hits = {};
  for (let i = 0; i < all.length; i += 2) hits[String(all[i])] = Number(all[i + 1]);
  for (let i = 0; i < today.length; i += 2) hits[String(today[i])] = (hits[String(today[i])] ?? 0) - Number(today[i + 1]);
  for (const id of Object.keys(hits)) if (!(hits[id] > 0)) delete hits[id];
  return hits;
}

/** Counts an answer a player gave (no name, no address: just the answer and the day). */
export async function countHit(question: CategoryId, id: string, day: string) {
  const db = redis();
  if (!db) return;
  await db.zincrby(hitKey(question), 1, id);
  await db.zincrby(dayHitKey(question, day), 1, id);
  await db.expire(dayHitKey(question, day), PIN_TTL);
}

/**
 * After a pin: fetches this question again if its answers are stale, and, once a day, the
 * stale ones among tomorrow's questions, so tomorrow pins fresh answers without anyone waiting.
 */
async function freshen(db: Redis, day: string, question: CategoryId, stale: boolean) {
  const deadline = Date.now() + BUDGET_MS;
  if (stale) await refresh(question, deadline);
  if (!(await db.set(warmKey(day), 1, { nx: true, ex: 3600 }))) return;
  const tomorrow = questionsFor(addDays(day, 1));
  for (const q of tomorrow ? [...tomorrow.facil, ...tomorrow.dificil] : []) {
    if (deadline - Date.now() < 5000) return;
    if (CATEGORIES[q].source !== "wikidata") continue;
    if ((await currentVersion(db, q)).stale) await refresh(q, deadline);
  }
}

/** The whole set from Wikidata, cleaned. */
export async function fetchWikidata(question: CategoryId, timeoutMs = 55_000): Promise<StoredEntry[]> {
  const q = WIKIDATA[question];
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/sparql-results+json",
      "user-agent": USER_AGENT,
    },
    body: new URLSearchParams({ query: sparql(q) }),
    signal: AbortSignal.timeout(Math.max(1000, timeoutMs)),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Wikidata answered ${res.status}`);
  const json = (await res.json()) as { results: { bindings: Parameters<typeof parseRows>[0] } };
  return cleanEntries(parseRows(json.results.bindings, q).map((e): StoredEntry => [e.id, e.pop, e.name, ...e.aliases]));
}

/** Waits briefly for another instance's in-flight cold Wikidata fetch to finish or pin. */
async function waitForCold(db: Redis, day: string, question: CategoryId, deadline: number): Promise<Pin | null> {
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 200));
    const existing = await db.get<Pin>(pinKey(day, question));
    if (existing) return existing;
    const meta = await db.get<Meta>(metaKey(question));
    if (meta?.fetched || !(await db.exists(lockKey(question)))) return null;
  }
  return null;
}

type RefreshOutcome = "updated" | "locked" | "failed";

async function tryRefresh(question: CategoryId, deadline: number): Promise<RefreshOutcome> {
  const db = redis();
  if (!db || !WIKIDATA[question]) return "failed";
  // One fetch at a time per question, however many instances notice it's stale
  if (!(await db.set(lockKey(question), 1, { nx: true, ex: 300 }))) return "locked";
  const meta = await db.get<Meta>(metaKey(question));
  const now = Date.now();
  try {
    const entries = await fetchWikidata(question, deadline - now);
    if (entries.length < MIN_ANSWERS || (meta?.fetched && entries.length < meta.size / 2)) {
      throw new Error(`Only ${entries.length} answers`);
    }
    const id = `w${now.toString(36)}`;
    await db.set(versionKey(question, id), { source: "wikidata", entries } satisfies Version);
    await db.set(metaKey(question), { id, source: "wikidata", at: now, fetched: true, size: entries.length } satisfies Meta);
    if (meta) await db.expire(versionKey(question, meta.id), OLD_VERSION_TTL);
    return "updated";
  } catch (e) {
    console.warn(`Raro: couldn't refresh ${question} from Wikidata:`, e instanceof Error ? e.message : e);
    if (meta) await db.set(metaKey(question), { ...meta, tried: now } satisfies Meta);
    return "failed";
  } finally {
    await db.del(lockKey(question));
  }
}

/**
 * Fetches a Wikidata question and makes it the current version. Days already pinned keep
 * theirs. On failure the current version stays and the next try waits an hour.
 * True when a new version was stored. `deadline` (ms) cuts the fetch short.
 */
export async function refresh(question: CategoryId, deadline = Date.now() + 55_000): Promise<boolean> {
  return (await tryRefresh(question, deadline)) === "updated";
}
