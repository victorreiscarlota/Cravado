// How rare each answer is on a given day: its fame first (Wikipedia editions, or a curated
// list's order), then, as players accumulate, how often they have actually given it.
// Pure: the server runs it once per question and day, when it pins the day's answers.

import { MAX_TEXT, normalize, squeeze, tenthsFor, type SetRow } from "@/lib/rules/raro";

/** An answer as stored: [id, fame, name, ...other names]. Most famous first. */
export type StoredEntry = [id: string, fame: number, name: string, ...aliases: string[]];

/**
 * A question's answers as fetched. For "wikidata", fame is a number (sitelinks, or
 * population for places); for "list", the curated order is what counts.
 */
export interface Version {
  source: "wikidata" | "list";
  entries: StoredEntry[];
}

/** Answers given on earlier days: entry id → times. */
export type Hits = Record<string, number>;

/**
 * Gives every spelling to one answer, the more famous first: a name already taken (two
 * towns called Bom Jesus, a club whose name is another's nickname) drops the lesser answer,
 * which could never be told apart; a taken nickname is dropped from the lesser one. After
 * this, any spelling a player types points to exactly one answer.
 *
 * Every name also fits the answer box (MAX_TEXT): a longer one goes by its first other name
 * that fits, or the answer is left out, since it could never be sent whole.
 */
export function cleanEntries(entries: StoredEntry[]): StoredEntry[] {
  const taken = new Set<string>();
  const out: StoredEntry[] = [];
  for (const [id, fame, full, ...others] of entries) {
    const short = full.length <= MAX_TEXT ? full : others.find((a) => a.length <= MAX_TEXT);
    if (!short) continue;
    const name = short;
    const aliases = (short === full ? others : [full, ...others.filter((a) => a !== short)]).filter((a) => a.length <= MAX_TEXT);
    const key = squeeze(normalize(name));
    if (!key || taken.has(key)) continue;
    taken.add(key);
    const kept: string[] = [];
    for (const a of aliases) {
      const k = squeeze(normalize(a));
      if (!k || taken.has(k)) continue;
      taken.add(k);
      kept.push(a);
    }
    out.push([id, fame, name, ...kept]);
  }
  return out;
}

/** How many of the most famous answers share the surface (1 point) in a large set. */
export const FAMOUS = 5;

/** Answers counted before players' choices weigh as much as fame: the blend's half-way point. */
export const HITS_HALF = 300;

/**
 * The day's answers with their points, most common first.
 *
 * Each answer gets a depth from 0 (most common) to 1 (rarest):
 *
 *   fame     f = (ln(1 + top) − ln(1 + fame)) / (ln(1 + top) − ln(1 + bottom)), within 0–1
 *              where bottom is the set's lowest fame and top the fifth highest (the
 *              size/20-th in sets under 100), so the few answers everyone knows all sit at
 *              the surface and one outlier (the Moon, among moons) doesn't push the rest deep.
 *              Ten times fewer Wikipedia editions sits the same distance deeper anywhere.
 *              A curated list has no numbers, so f = place / (size − 1), as it always had.
 *   players  p = 1 − ln(1 + c) / ln(1 + cMax)
 *              c is how many times the answer was given on earlier days, cMax the most any
 *              answer was; never given is 1.
 *   blend    d = (1 − w) · f + w · p,   w = H / (H + HITS_HALF)
 *              H is the question's answers counted so far: with none, fame alone decides;
 *              at 300 they weigh the same; with thousands, players decide.
 *
 * The blend is then stretched back to 0–1, so the most common answer is still worth 1 and
 * the rarest 10, and points = 1 + 9 · d, to the tenth. Equal depths are equal points.
 * Only earlier days' answers go in (the caller pins them at the start of the day), so a
 * day's points never move while it's played and the server can score it again identically.
 */
export function dayRows(version: Version, hits: Hits = {}): SetRow[] {
  const { entries } = version;
  const n = entries.length;
  let fame: number[];
  if (version.source === "list") {
    fame = entries.map((_, i) => i / Math.max(1, n - 1));
  } else {
    const logs = entries.map((e) => Math.log1p(Math.max(0, e[1])));
    const top = [...logs].sort((a, b) => b - a)[Math.max(1, Math.min(FAMOUS, Math.floor(n / 20))) - 1];
    const bottom = Math.min(...logs);
    fame = logs.map((l) => (top > bottom ? Math.min(1, Math.max(0, (top - l) / (top - bottom))) : 0));
  }

  const counts = entries.map((e) => Math.max(0, hits[e[0]] ?? 0));
  const total = counts.reduce((a, b) => a + b, 0);
  const most = Math.max(0, ...counts);
  const w = total / (total + HITS_HALF);
  let depth = fame;
  if (w > 0) {
    const blend = counts.map((c, i) => (1 - w) * fame[i] + w * (1 - Math.log1p(c) / Math.log1p(most)));
    const lo = Math.min(...blend);
    const hi = Math.max(...blend);
    depth = blend.map((b) => (hi > lo ? (b - lo) / (hi - lo) : 0));
  }

  return entries
    .map(([id, , name, ...aliases], i): [SetRow, number] => [[id, tenthsFor(depth[i]), name, ...aliases], i])
    .sort((a, b) => a[0][1] - b[0][1] || a[1] - b[1])
    .map(([row]) => row);
}
