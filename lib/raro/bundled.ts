// The answers that ship with the code: the curated lists (lib/raro/*.ts) and a snapshot of
// the most famous answers to each Wikidata question that has no list (snapshot.json, from
// `node scripts/raro-snapshot.mjs`). They answer where the database isn't set up (local
// development, CI, previews without it), stand in until Wikidata is first reached, and keep
// days before the schedule exactly as they were played.
//
// Not for the browser: the game loads a day's answers from /api/raro/set instead.

import { buildSet, CATEGORIES, listPoints, type CategoryId, type RaroSet, type RaroSetData } from "@/lib/rules/raro";
import { COMPOSITORES, ESCRITORES_BR, PINTORES, RITMOS_BR } from "./arte";
import { CONSTELACOES, ELEMENTOS, OSSOS } from "./ciencia";
import { FRUTAS, INSTRUMENTOS, RACAS_CAES } from "./coisas";
import { BIBLIA, DEUSES_GREGOS, ESPORTES_OLIMPICOS, IDIOMAS, PRESIDENTES } from "./cultura";
import { CLUBES_BR, CLUBES_EUROPA } from "./esporte";
import { CAPITAIS, CAPITAIS_BR, ESTADOS_BR, PAISES } from "./mundo";
import { ANIMAIS_BR, ARVORES, AVES_BR, FLORES, PEIXES } from "./natureza";
import { cleanEntries, dayRows, type StoredEntry, type Version } from "./rarity";
import snapshot from "./snapshot.json";
import { CORES, MOEDAS, MUSCULOS, ORGAOS, PEDRAS, PLANETAS_LUAS, PRATOS_BR, RIOS, SIGNOS, VULCOES } from "./variedades";

export type Continent = "af" | "am" | "as" | "eu" | "oc";

/** Lines from a tagged list ("Name|alias@af,eu"), only those counted in `tag` when given. */
const tagged = (lines: string[], tag?: Continent) =>
  lines.filter((l) => !tag || (l.split("@")[1] ?? "").split(",").includes(tag)).map((l) => l.split("@")[0]);

/** The curated lists, "Name|other name" per line, from the answer most people give first to the rarest. */
export const LISTS: Record<CategoryId, () => string[]> = {
  pais: () => tagged(PAISES),
  "pais-africa": () => tagged(PAISES, "af"),
  "pais-americas": () => tagged(PAISES, "am"),
  "pais-asia": () => tagged(PAISES, "as"),
  "pais-europa": () => tagged(PAISES, "eu"),
  "pais-oceania": () => tagged(PAISES, "oc"),
  "capital-europa": () => tagged(CAPITAIS, "eu"),
  "capital-americas": () => tagged(CAPITAIS, "am"),
  "capital-asia": () => tagged(CAPITAIS, "as"),
  "capital-africa": () => tagged(CAPITAIS, "af"),
  "estado-br": () => ESTADOS_BR,
  "capital-br": () => CAPITAIS_BR,
  elementos: () => ELEMENTOS,
  constelacoes: () => CONSTELACOES,
  ossos: () => OSSOS,
  biblia: () => BIBLIA,
  deuses: () => DEUSES_GREGOS,
  presidentes: () => PRESIDENTES,
  idiomas: () => IDIOMAS,
  esportes: () => ESPORTES_OLIMPICOS,
  frutas: () => FRUTAS,
  caes: () => RACAS_CAES,
  instrumentos: () => INSTRUMENTOS,
  rios: () => RIOS,
  vulcoes: () => VULCOES,
  orgaos: () => ORGAOS,
  musculos: () => MUSCULOS,
  planetas: () => PLANETAS_LUAS,
  pedras: () => PEDRAS,
  pintores: () => PINTORES,
  compositores: () => COMPOSITORES,
  escritores: () => ESCRITORES_BR,
  ritmos: () => RITMOS_BR,
  signos: () => SIGNOS,
  "clubes-br": () => CLUBES_BR,
  "clubes-europa": () => CLUBES_EUROPA,
  animais: () => ANIMAIS_BR,
  aves: () => AVES_BR,
  peixes: () => PEIXES,
  arvores: () => ARVORES,
  flores: () => FLORES,
  cores: () => CORES,
  pratos: () => PRATOS_BR,
  moedas: () => MOEDAS,
};

const SNAPSHOT = snapshot as unknown as Record<CategoryId, StoredEntry[]>;

/** A curated list as stored answers: the name doubles as the id, and the order is the fame. */
function fromList(lines: string[]): StoredEntry[] {
  return lines.map((line, i) => {
    const [name, ...aliases] = line.split("|");
    return [name, lines.length - i, name, ...aliases];
  });
}

/** A question's bundled answers: its curated list, or else its snapshot. */
export function bundledVersion(category: CategoryId): Version {
  const list = LISTS[category];
  if (list) return { source: "list", entries: cleanEntries(fromList(list())) };
  const snap = SNAPSHOT[category];
  if (snap?.length) return { source: "wikidata", entries: cleanEntries(snap) };
  throw new Error(`No bundled answers for "${category}"`);
}

/** The bundled answers as a day's set, scored on fame alone. */
export function bundledData(category: CategoryId): RaroSetData {
  return { category, version: "bundled", entries: dayRows(bundledVersion(category)) };
}

/**
 * A day before the schedule: the curated list exactly as the game read it then, worth what
 * it was worth then. Null for a question that came later.
 */
export function legacyData(category: CategoryId): RaroSetData | null {
  const list = LISTS[category];
  if (!list || !Object.hasOwn(CATEGORIES, category)) return null;
  const lines = list();
  const last = Math.max(1, lines.length - 1);
  return {
    category,
    version: "legacy",
    entries: lines.map((line, rank) => {
      const [name, ...aliases] = line.split("|");
      // The same sum as before, so every point lands on the same tenth
      return [name, Math.round(listPoints(rank, last) * 10), name, ...aliases];
    }),
  };
}

const sets = new Map<CategoryId, RaroSet>();

/** The bundled set of a question, ready to read answers with (tests, and the server without a database). */
export function bundledSet(category: CategoryId): RaroSet {
  let set = sets.get(category);
  if (!set) {
    set = buildSet(bundledData(category));
    sets.set(category, set);
  }
  return set;
}
