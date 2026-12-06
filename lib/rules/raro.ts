import { ROUNDS, type Difficulty } from "@/lib/config";
import { round1 } from "@/lib/format";
import { CATEGORIES, type CategoryId } from "@/lib/raro/questions";
import { questionsFor, SCHEDULE_FROM } from "@/lib/raro/schedule";
import { field, type Rules } from "./types";

// Raro: name something for a prompt; the rarer the answer, the more it's worth.
//
// A question's answers are a set the server fetches and pins for the day (lib/raro/source.ts):
// every answer with its other names and its points, from 1 for the most common to 10 for
// the rarest. This file only reads sets, so the browser and the ranking's server, given
// the same set, always score an answer the same.

export { CATEGORIES, type CategoryId };

/**
 * How days before the schedule (lib/raro/schedule.ts) drew their questions: each round from
 * its own shelf, at random. Kept exactly as it was, so those days still rebuild and score
 * the same (the ranking accepts yesterday's challenge for an hour after midnight).
 */
export const LEGACY_SHELVES: CategoryId[][] = [
  ["pais", "capital-americas", "elementos", "biblia", "frutas", "pintores", "cores", "clubes-br", "planetas"],
  ["pais-africa", "capital-europa", "estado-br", "constelacoes", "deuses", "caes", "compositores", "pratos", "rios"],
  ["pais-americas", "pais-europa", "capital-asia", "ossos", "presidentes", "aves", "ritmos", "moedas", "vulcoes", "clubes-europa"],
  ["pais-asia", "capital-africa", "orgaos", "idiomas", "peixes", "escritores", "instrumentos", "signos"],
  ["pais-oceania", "capital-br", "musculos", "esportes", "animais", "arvores", "flores", "pedras"],
];

/** Practice rounds: five shelves of every live question, one round from each, so none repeats in a run. */
const PRACTICE: CategoryId[][] = (() => {
  const live = Object.keys(CATEGORIES).filter((id) => !CATEGORIES[id].until);
  return Array.from({ length: ROUNDS }, (_, s) => live.filter((_, i) => i % ROUNDS === s));
})();

/**
 * An answer that isn't in the set never counts: the game says so and you try another.
 * Easy mode has no clock; hard mode gives half a minute per question, and when it runs out
 * (or you skip) the round is worth nothing.
 */
export const RARO_PARAMS: Record<Difficulty, { seconds: number | null }> = {
  facil: { seconds: null },
  dificil: { seconds: 30 },
};

/** The longest answer accepted. */
export const MAX_TEXT = 60;

export interface RaroTarget {
  category: CategoryId;
}

/** What the player answered; empty when they skipped or ran out of time. */
export interface RaroAnswer {
  text: string;
}

// ---------- Answer sets ----------

/** An answer as sent: [id, points × 10, name, ...other accepted spellings]. */
export type SetRow = [id: string, tenths: number, name: string, ...aliases: string[]];

/** A question's answers for one day, as the server sends them: most common first. */
export interface RaroSetData {
  category: CategoryId;
  /** The stored version the day is pinned to; "legacy" for a day before the schedule. */
  version: string;
  entries: SetRow[];
}

export interface RaroEntry {
  id: string;
  /** The name to show. */
  name: string;
  points: number;
  /** How deep it sits: 0 the most common answer, 1 the rarest. */
  depth: number;
  /** Its place in the set, 0 being the most common. */
  index: number;
}

export interface RaroSet {
  category: CategoryId;
  version: string;
  /** Days before the schedule read answers exactly as they were read then (no partial names). */
  legacy: boolean;
  entries: RaroEntry[];
  /** Every accepted spelling, squeezed (see `squeeze`), to its entry. */
  keys: Map<string, number>;
  /** Each entry's spellings as written (the name first) and normalized, for suggestions. */
  spellings: string[][];
  forms: string[][];
  /** The same, squeezed. */
  flat: string[][];
  /** Each entry's normalized spellings in one string, " a | b ", to look for whole words in. */
  hay: string[];
}

/** Lower case, no accents, punctuation and hyphens as spaces. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The form spellings are compared in: normalized, without spaces ("Guiné-Bissau" is "guinebissau"). */
export const squeeze = (words: string) => words.replace(/ /g, "");

const built = new WeakMap<RaroSetData, RaroSet>();

/** Reads a set as sent by the server. Built once per set: big ones take a moment. */
export function buildSet(data: RaroSetData): RaroSet {
  const hit = built.get(data);
  if (hit) return hit;
  const keys = new Map<string, number>();
  const spellings: string[][] = [];
  const forms: string[][] = [];
  const entries = data.entries.map(([id, tenths, name, ...aliases], index) => {
    const all = [name, ...aliases];
    const normal = all.map(normalize);
    // The server makes every spelling unique; should two ever clash, the more common answer keeps it
    for (const n of normal) if (n && !keys.has(squeeze(n))) keys.set(squeeze(n), index);
    spellings.push(all);
    forms.push(normal);
    const points = tenths / 10;
    return { id, name, points, depth: (points - 1) / 9, index };
  });
  const set: RaroSet = {
    category: data.category,
    version: data.version,
    legacy: data.version === "legacy",
    entries,
    keys,
    spellings,
    forms,
    flat: forms.map((f) => f.map(squeeze)),
    hay: forms.map((f) => ` ${f.join(" | ")} `),
  };
  built.set(data, set);
  return set;
}

/** The points an answer is worth for how deep it sits (0 the most common, 1 the rarest), in tenths. */
export const tenthsFor = (depth: number) => Math.round((1 + 9 * depth) * 10);

/** Points for the n-th of a list ranked by hand, as lists have always been scored. */
export const listPoints = (rank: number, last: number) => round1(1 + (9 * rank) / Math.max(1, last));

// ---------- Reading what the player typed ----------

// "I Samuel", "primeiro Samuel", "1ª Samuel" are 1 Samuel
const NUMBERS: Record<string, string> = {
  i: "1", ii: "2", iii: "3",
  primeiro: "1", primeira: "1", "1o": "1", "1a": "1",
  segundo: "2", segunda: "2", "2o": "2", "2a": "2",
  terceiro: "3", terceira: "3", "3o": "3", "3a": "3",
};
const ARTICLES = new Set(["o", "a", "os", "as", "um", "uma", "the", "el", "la", "los", "las", "le", "les"]);

/**
 * Words people put before the answer itself: "osso frontal", "livro de Rute", "carta aos
 * Romanos", "presidente Lula", "deusa Atena", "cão pastor alemão". Longest first within each
 * group; the newer questions' words come after the first ones, so those read as they did.
 */
const LEADS = [
  "evangelho segundo sao", "evangelho segundo", "evangelho de sao", "evangelho de",
  "epistola aos", "epistola as", "epistola a", "epistola de", "carta aos", "carta as", "carta a", "carta de",
  "livro dos", "livro das", "livro de", "livro do", "livro da", "livro",
  "constelacao de", "constelacao do", "constelacao da", "constelacao",
  "estado de", "estado do", "estado da",
  "osso do", "osso da", "ossos", "osso",
  "presidente", "deusa", "deus", "cachorro", "cao", "raca",
  "lingua", "idioma", "elemento", "esporte", "instrumento",
  "rio da", "rio do", "rio das", "rio dos", "rio de", "rio", "vulcao", "monte",
  "planeta anao", "planeta", "lua", "signo de", "signo do", "signo",
  "time do", "time da", "time", "clube do", "clube", "pintor", "pintora", "compositor", "escritor", "escritora",
  "ritmo", "cor", "moeda", "pedra", "mineral", "musculo", "orgao", "flor de", "arvore", "peixe", "ave", "passaro",
  "ilha de", "ilha do", "ilha da", "ilha", "praia de", "praia do", "praia da", "praia", "lago", "lagoa",
  "pico do", "pico da", "pico", "serra do", "serra da", "serra", "deserto de", "deserto do", "deserto da", "deserto",
  "mar de", "mar do", "mar da", "cachoeira do", "cachoeira da", "cachoeira", "cataratas do", "cataratas de", "cataratas",
  "cidade de", "cidade do", "cidade da", "cidade", "cometa", "asteroide", "imperio", "dinastia",
  "filme", "serie", "desenho", "anime", "jogo", "opera", "banda", "cantora", "cantor", "papa", "imperador", "orixa",
  "estadio do", "estadio da", "estadio", "piloto", "tenista", "jogador", "religiao", "parque nacional do",
  "parque nacional da", "parque nacional de", "parque nacional", "escola de samba", "novela", "gato", "cavalo",
].map((l) => l.split(" "));

/** Little words that say nothing on their own. */
const STOP = new Set([
  "de", "do", "da", "dos", "das", "e", "o", "a", "os", "as", "em", "no", "na", "um", "uma",
  "the", "of", "and", "el", "la", "del", "di", "du", "des", "le", "les", "y", "von", "van", "der",
]);

/**
 * The ways an answer might be meant: as typed, numbers spelled out, without an article, without
 * the words before it, singular. `forms` are squeezed spellings; `words` the same readings word by word.
 */
function readings(text: string): { forms: string[]; words: string[][] } {
  const words = normalize(text).split(" ").filter(Boolean);
  if (!words.length) return { forms: [], words: [] };
  const out: string[][] = [words];
  if (words.length > 1 && NUMBERS[words[0]]) out.push([NUMBERS[words[0]], ...words.slice(1)]);
  if (words.length > 1 && ARTICLES.has(words[0])) out.push(words.slice(1));
  for (const w of [...out]) {
    const lead = LEADS.find((l) => l.length < w.length && l.every((x, i) => w[i] === x));
    if (lead) out.push(w.slice(lead.length));
  }
  const forms = out.map((w) => squeeze(w.join(" ")));
  for (const f of [...forms]) if (f.length > 3 && f.endsWith("s")) forms.push(f.slice(0, -1));
  return { forms, words: out };
}

/** Edits between two strings (insert, delete, change, or swap two neighbours). */
export function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/**
 * Part of a name, in whole words: "Flamengo" for "Clube de Regatas do Flamengo", "Picasso"
 * for "Pablo Picasso". It means the most common answer with those words, unless too many
 * answers share them to tell ("Rio", "Atlético"): then it means nothing.
 */
function byWords(set: RaroSet, readings: string[][]): number | null {
  const tooMany = Math.max(5, Math.ceil(set.entries.length * 0.02));
  for (const w of readings) {
    if (w.join("").length < 4 || !w.some((x) => x.length >= 3 && !STOP.has(x))) continue;
    const needle = ` ${w.join(" ")} `;
    let first = -1;
    let count = 0;
    for (let i = 0; i < set.hay.length && count <= tooMany; i++) {
      if (!set.hay[i].includes(needle)) continue;
      if (first < 0) first = i;
      count++;
    }
    if (first >= 0 && count <= tooMany) return first;
  }
  return null;
}

export interface RaroMatch extends RaroEntry {
  /** True when a small typo was forgiven. */
  corrected: boolean;
}

/**
 * The entry an answer names, or null. Exact spellings first (accents, case, hyphens and
 * spaces never matter); then part of a name in whole words; then one typo in answers of
 * five letters or more, two from nine, as long as only one entry is that close.
 */
export function findAnswer(set: RaroSet, text: string): RaroMatch | null {
  const { forms, words } = readings(text);
  for (const f of forms) {
    const i = set.keys.get(f);
    if (i !== undefined) return { ...set.entries[i], corrected: false };
  }
  if (!set.legacy) {
    const i = byWords(set, words);
    if (i !== null) return { ...set.entries[i], corrected: false };
  }
  const typed = forms[0];
  if (!typed || typed.length < 5) return null;
  const allowed = typed.length >= 9 ? 2 : 1;
  let best = allowed + 1;
  let found = new Set<number>();
  for (const [key, i] of set.keys) {
    if (key.length < 4 || Math.abs(key.length - typed.length) > allowed) continue;
    const d = editDistance(typed, key);
    if (d < best) {
      best = d;
      found = new Set([i]);
    } else if (d === best) found.add(i);
  }
  if (best > allowed || found.size !== 1) return null;
  return { ...set.entries[[...found][0]], corrected: true };
}

// ---------- Suggestions ----------

export interface Suggestion {
  index: number;
  name: string;
  /** The other name that matched, when it wasn't the name itself ("Mengão" for Flamengo). */
  alias?: string;
}

/** Typed letters before suggestions show. */
export const SUGGEST_FROM = 2;

/** How well a spelling fits what was typed: 0 starts with it, 1 a word starts with it, 2 contains it, 3 a typo away. */
function fit(form: string, flat: string, typed: string, squeezedTyped: string, typos: boolean): number {
  if (form.startsWith(typed) || flat.startsWith(squeezedTyped)) return 0;
  if (` ${form}`.includes(` ${typed}`)) return 1;
  // Two letters are inside half the names: only from the third do they narrow anything
  if (squeezedTyped.length >= 3 && flat.includes(squeezedTyped)) return 2;
  if (!typos) return 9;
  // From the start of any word, about as many letters as were typed, a letter or two off
  // (a dropped or doubled letter changes the length too: "bielorusia" is "Bielorrússia")
  const n = squeezedTyped.length;
  const allowed = n >= 8 ? 2 : 1;
  let at = 0;
  for (const word of form.split(" ")) {
    const tail = squeeze(form.slice(at));
    at += word.length + 1;
    if (tail.length < n - allowed) break;
    for (let len = n - allowed; len <= Math.min(tail.length, n + allowed); len++) {
      if (editDistance(squeezedTyped, tail.slice(0, len)) <= allowed) return 3;
    }
  }
  return 9;
}

/**
 * Answers from the set that fit what's typed, the best fits first: names and other names
 * that start with it, then a word that does, then (from three letters) any that contain it,
 * then (from four) a letter or two off. Among equal fits, names before other names, then
 * the shorter first: never by rarity, which would give the points away.
 */
export function suggest(set: RaroSet, text: string, limit = 6): Suggestion[] {
  const typed = normalize(text);
  const squeezed = squeeze(typed);
  if (squeezed.length < SUGGEST_FROM) return [];
  const rank = (typos: boolean) => {
    const found: { index: number; tier: number; via: number }[] = [];
    for (let i = 0; i < set.forms.length; i++) {
      let tier = 9;
      let via = 0;
      set.forms[i].forEach((form, k) => {
        if (!form) return;
        const t = fit(form, set.flat[i][k], typed, squeezed, typos);
        if (t < tier) {
          tier = t;
          via = k;
        }
      });
      if (tier < 9) found.push({ index: i, tier, via });
    }
    return found;
  };
  let found = rank(false);
  if (found.length < limit && squeezed.length >= 4) found = rank(true);
  const name = (i: number) => set.entries[i].name;
  return found
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        Number(a.via > 0) - Number(b.via > 0) ||
        name(a.index).length - name(b.index).length ||
        name(a.index).localeCompare(name(b.index), "pt-BR"),
    )
    .slice(0, limit)
    .map(({ index, via }) => ({ index, name: name(index), ...(via > 0 ? { alias: set.spellings[index][via] } : {}) }));
}

// ---------- The rules ----------

export const raroRules: Rules<RaroTarget, RaroAnswer, RaroSet> = {
  makeTarget(rng, difficulty, index, day) {
    if (day && day >= SCHEDULE_FROM) return { category: questionsFor(day)![difficulty][index] };
    // Before the schedule, and in practice: a question from this round's shelf
    const shelf = (day ? LEGACY_SHELVES : PRACTICE)[index % ROUNDS];
    return { category: shelf[Math.floor(rng() * shelf.length)] };
  },
  load: (target, day, context) => context.raroSet(target.category, day),
  score(target, answer, _difficulty, set) {
    // Scoring against another question's answers would be a quiet, wrong 0: fail loudly
    if (set?.category !== target.category) throw new Error(`Raro needs the answers to "${target.category}"`);
    return findAnswer(set, answer.text)?.points ?? 0;
  },
  parse(raw) {
    const text = field(raw, "text");
    if (typeof text !== "string") return null;
    // Empty is a skip (or the clock running out): a valid answer worth 0
    const t = text.trim();
    return t.length <= MAX_TEXT ? { text: t } : null;
  },
};
