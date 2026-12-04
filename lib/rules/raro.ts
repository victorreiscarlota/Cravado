import type { Difficulty } from "@/lib/config";
import { round1 } from "@/lib/format";
import { BIBLIA, DEUSES_GREGOS, ESPORTES_OLIMPICOS, IDIOMAS, PRESIDENTES } from "@/lib/raro/cultura";
import { CONSTELACOES, ELEMENTOS, OSSOS } from "@/lib/raro/ciencia";
import { FRUTAS, INSTRUMENTOS, RACAS_CAES } from "@/lib/raro/coisas";
import { CAPITAIS, CAPITAIS_BR, ESTADOS_BR, PAISES } from "@/lib/raro/mundo";
import { COMPOSITORES, ESCRITORES_BR, PINTORES, RITMOS_BR } from "@/lib/raro/arte";
import { CLUBES_BR, CLUBES_EUROPA } from "@/lib/raro/esporte";
import { ANIMAIS_BR, ARVORES, AVES_BR, FLORES, PEIXES } from "@/lib/raro/natureza";
import { CORES, MOEDAS, MUSCULOS, ORGAOS, PEDRAS, PLANETAS_LUAS, PRATOS_BR, RIOS, SIGNOS, VULCOES } from "@/lib/raro/variedades";
import { field, type Rules } from "./types";

// Raro: name something for a prompt; the rarer the answer, the more it's worth.
// Every list runs from the answer most people give first to the rarest, and an answer's
// points come from where it sits: the most common is worth 1, the rarest 10.

export type Continent = "af" | "am" | "as" | "eu" | "oc";

/** Lines from a tagged list ("Name|alias@af,eu"), only those counted in `tag` when given. */
const tagged = (lines: string[], tag?: Continent) =>
  lines.filter((l) => !tag || (l.split("@")[1] ?? "").split(",").includes(tag)).map((l) => l.split("@")[0]);

export const CATEGORIES: Record<string, { prompt: string; lines: () => string[] }> = {
  pais: { prompt: "Um país", lines: () => tagged(PAISES) },
  "pais-africa": { prompt: "Um país da África", lines: () => tagged(PAISES, "af") },
  "pais-americas": { prompt: "Um país das Américas", lines: () => tagged(PAISES, "am") },
  "pais-asia": { prompt: "Um país da Ásia", lines: () => tagged(PAISES, "as") },
  "pais-europa": { prompt: "Um país da Europa", lines: () => tagged(PAISES, "eu") },
  "pais-oceania": { prompt: "Um país da Oceania", lines: () => tagged(PAISES, "oc") },
  "capital-europa": { prompt: "Uma capital da Europa", lines: () => tagged(CAPITAIS, "eu") },
  "capital-americas": { prompt: "Uma capital das Américas", lines: () => tagged(CAPITAIS, "am") },
  "capital-asia": { prompt: "Uma capital da Ásia", lines: () => tagged(CAPITAIS, "as") },
  "capital-africa": { prompt: "Uma capital da África", lines: () => tagged(CAPITAIS, "af") },
  "estado-br": { prompt: "Um estado brasileiro", lines: () => ESTADOS_BR },
  "capital-br": { prompt: "Uma capital de estado brasileiro", lines: () => CAPITAIS_BR },
  elementos: { prompt: "Um elemento químico", lines: () => ELEMENTOS },
  constelacoes: { prompt: "Uma constelação", lines: () => CONSTELACOES },
  ossos: { prompt: "Um osso do corpo humano", lines: () => OSSOS },
  biblia: { prompt: "Um livro da Bíblia", lines: () => BIBLIA },
  deuses: { prompt: "Um deus da mitologia grega", lines: () => DEUSES_GREGOS },
  presidentes: { prompt: "Um presidente do Brasil", lines: () => PRESIDENTES },
  idiomas: { prompt: "Um idioma", lines: () => IDIOMAS },
  esportes: { prompt: "Um esporte olímpico", lines: () => ESPORTES_OLIMPICOS },
  frutas: { prompt: "Uma fruta", lines: () => FRUTAS },
  caes: { prompt: "Uma raça de cachorro", lines: () => RACAS_CAES },
  instrumentos: { prompt: "Um instrumento musical", lines: () => INSTRUMENTOS },
  rios: { prompt: "Um rio", lines: () => RIOS },
  vulcoes: { prompt: "Um vulcão", lines: () => VULCOES },
  orgaos: { prompt: "Um órgão do corpo humano", lines: () => ORGAOS },
  musculos: { prompt: "Um músculo do corpo humano", lines: () => MUSCULOS },
  planetas: { prompt: "Um planeta, planeta anão ou lua do Sistema Solar", lines: () => PLANETAS_LUAS },
  pedras: { prompt: "Uma pedra ou mineral", lines: () => PEDRAS },
  pintores: { prompt: "Um pintor ou pintora", lines: () => PINTORES },
  compositores: { prompt: "Um compositor de música clássica", lines: () => COMPOSITORES },
  escritores: { prompt: "Um escritor ou escritora brasileira", lines: () => ESCRITORES_BR },
  ritmos: { prompt: "Um ritmo musical brasileiro", lines: () => RITMOS_BR },
  signos: { prompt: "Um signo do zodíaco (ou do horóscopo chinês)", lines: () => SIGNOS },
  "clubes-br": { prompt: "Um clube de futebol brasileiro", lines: () => CLUBES_BR },
  "clubes-europa": { prompt: "Um clube de futebol europeu", lines: () => CLUBES_EUROPA },
  animais: { prompt: "Um animal da fauna brasileira", lines: () => ANIMAIS_BR },
  aves: { prompt: "Uma ave brasileira", lines: () => AVES_BR },
  peixes: { prompt: "Um peixe", lines: () => PEIXES },
  arvores: { prompt: "Uma árvore", lines: () => ARVORES },
  flores: { prompt: "Uma flor", lines: () => FLORES },
  cores: { prompt: "Uma cor", lines: () => CORES },
  pratos: { prompt: "Um prato ou doce brasileiro", lines: () => PRATOS_BR },
  moedas: { prompt: "Uma moeda, atual ou antiga", lines: () => MOEDAS },
};

export type CategoryId = keyof typeof CATEGORIES;

/**
 * A day's five rounds come from five different shelves, so no question repeats in a day.
 * Each shelf mixes every kind of topic, so any round can be anything; questions of one
 * family (countries, capitals) are spread one per shelf, so two of them in a day is rare.
 */
export const SHELVES: CategoryId[][] = [
  ["pais", "capital-americas", "elementos", "biblia", "frutas", "pintores", "cores", "clubes-br", "planetas"],
  ["pais-africa", "capital-europa", "estado-br", "constelacoes", "deuses", "caes", "compositores", "pratos", "rios"],
  ["pais-americas", "pais-europa", "capital-asia", "ossos", "presidentes", "aves", "ritmos", "moedas", "vulcoes", "clubes-europa"],
  ["pais-asia", "capital-africa", "orgaos", "idiomas", "peixes", "escritores", "instrumentos", "signos"],
  ["pais-oceania", "capital-br", "musculos", "esportes", "animais", "arvores", "flores", "pedras"],
];

/**
 * An answer that isn't on the list never counts: the game says so and you try another.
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

export interface RaroEntry {
  /** The name to show. */
  name: string;
  /** 0 is the most common answer. */
  rank: number;
  points: number;
}

export interface RaroList {
  prompt: string;
  entries: RaroEntry[];
  /** Every accepted spelling, squeezed (see `squeeze`), to the entry's rank. */
  keys: Map<string, number>;
}

/** Lower case, no accents, punctuation and hyphens as spaces. */
export function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The form spellings are compared in: normalized, without spaces ("Guiné-Bissau" is "guinebissau"). */
const squeeze = (words: string) => words.replace(/ /g, "");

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
 * Romanos", "presidente Lula", "deusa Atena", "cão pastor alemão". Longest first.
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
].map((l) => l.split(" "));

const cache = new Map<string, RaroList>();

export function getList(id: CategoryId): RaroList {
  const hit = cache.get(id);
  if (hit) return hit;
  const { prompt, lines } = CATEGORIES[id];
  const all = lines();
  const last = Math.max(1, all.length - 1);
  const keys = new Map<string, number>();
  const entries = all.map((line, rank) => {
    const names = line.split("|");
    for (const n of names) keys.set(squeeze(normalize(n)), rank);
    return { name: names[0], rank, points: round1(1 + (9 * rank) / last) };
  });
  const list = { prompt, entries, keys };
  cache.set(id, list);
  return list;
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

/** The ways an answer might be meant: as typed, numbers spelled out, without an article, singular. */
function readings(text: string): string[] {
  const words = normalize(text).split(" ").filter(Boolean);
  if (!words.length) return [];
  const out: string[][] = [words];
  if (words.length > 1 && NUMBERS[words[0]]) out.push([NUMBERS[words[0]], ...words.slice(1)]);
  if (words.length > 1 && ARTICLES.has(words[0])) out.push(words.slice(1));
  for (const w of [...out]) {
    const lead = LEADS.find((l) => l.length < w.length && l.every((x, i) => w[i] === x));
    if (lead) out.push(w.slice(lead.length));
  }
  const forms = out.map((w) => squeeze(w.join(" ")));
  for (const f of [...forms]) if (f.length > 3 && f.endsWith("s")) forms.push(f.slice(0, -1));
  return forms;
}

export interface RaroMatch extends RaroEntry {
  /** True when a small typo was forgiven. */
  corrected: boolean;
}

/**
 * The entry an answer names, or null. Exact spellings first (accents, case, hyphens and
 * spaces never matter); then one typo in answers of five letters or more, two from nine,
 * as long as only one entry is that close.
 */
export function findAnswer(id: CategoryId, text: string): RaroMatch | null {
  const list = getList(id);
  const forms = readings(text);
  for (const f of forms) {
    const rank = list.keys.get(f);
    if (rank !== undefined) return { ...list.entries[rank], corrected: false };
  }
  const typed = forms[0];
  if (!typed || typed.length < 5) return null;
  const allowed = typed.length >= 9 ? 2 : 1;
  let best = allowed + 1;
  let found = new Set<number>();
  for (const [key, rank] of list.keys) {
    if (key.length < 4 || Math.abs(key.length - typed.length) > allowed) continue;
    const d = editDistance(typed, key);
    if (d < best) {
      best = d;
      found = new Set([rank]);
    } else if (d === best) found.add(rank);
  }
  if (best > allowed || found.size !== 1) return null;
  return { ...list.entries[[...found][0]], corrected: true };
}

export const raroRules: Rules<RaroTarget, RaroAnswer> = {
  makeTarget(rng, _difficulty, index) {
    const shelf = SHELVES[index % SHELVES.length];
    return { category: shelf[Math.floor(rng() * shelf.length)] };
  },
  score: (target, answer) => findAnswer(target.category, answer.text)?.points ?? 0,
  parse(raw) {
    const text = field(raw, "text");
    if (typeof text !== "string") return null;
    // Empty is a skip (or the clock running out): a valid answer worth 0
    const t = text.trim();
    return t.length <= MAX_TEXT ? { text: t } : null;
  },
};
