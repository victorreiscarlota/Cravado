import { LAUNCH_DATE, TIME_ZONE, TZ_OFFSET_HOURS } from "./config";

const DAY = 86_400_000;

const keyFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Today's date in Brasília as `YYYY-MM-DD`. */
export function dateKey(date: Date = new Date()): string {
  const parts = Object.fromEntries(keyFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function keyToUTC(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from one date key to another (negative when `to` comes first). */
export function daysBetween(from: string, to: string): number {
  return Math.round((keyToUTC(to) - keyToUTC(from)) / DAY);
}

export function addDays(key: string, days: number): string {
  return new Date(keyToUTC(key) + days * DAY).toISOString().slice(0, 10);
}

/** Puzzle #1 is the launch day. */
export function puzzleNumber(key: string): number {
  return Math.round((keyToUTC(key) - keyToUTC(LAUNCH_DATE)) / DAY) + 1;
}

/** Milliseconds until the next challenge unlocks (midnight in Brasília). */
export function msUntilNextDay(now: number): number {
  const tomorrow = addDays(dateKey(new Date(now)), 1);
  return keyToUTC(tomorrow) + TZ_OFFSET_HOURS * 3_600_000 - now;
}

const longDate = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

export function formatLongDate(key: string): string {
  return longDate.format(new Date(keyToUTC(key)));
}

// ---------- Seeded randomness: same challenge for everyone on the same day ----------

export type Rng = () => number;

/** A well-mixed 32-bit hash of a string: the seed for everything drawn from the date. */
export function hash32(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailyRng(slug: string, difficulty: string, key: string): Rng {
  return mulberry32(hash32(`cravado/${slug}/${difficulty}/${key}`));
}
