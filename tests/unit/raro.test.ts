import { describe, expect, it } from "vitest";
import { ROUNDS } from "@/lib/config";
import { addDays, dailyRng } from "@/lib/daily";
import {
  CATEGORIES,
  editDistance,
  findAnswer,
  getList,
  normalize,
  raroRules,
  SHELVES,
  type CategoryId,
} from "@/lib/rules/raro";
import { MAX_METERS, metersAtShare, metersFor, shareOfMeters, zoneAt } from "@/games/raroScene";

const IDS = Object.keys(CATEGORIES) as CategoryId[];
const name = (id: CategoryId, text: string) => findAnswer(id, text)?.name ?? null;

describe("the answer lists", () => {
  it.each([
    ["pais-africa", 54],
    ["pais-americas", 35],
    ["pais-oceania", 14],
    ["elementos", 118],
    ["constelacoes", 88],
    ["biblia", 73],
    ["estado-br", 27],
    ["capital-br", 27],
  ] as [CategoryId, number][])("%s has all %i answers", (id, size) => {
    // Country lists also take a few widely recognised territories (Porto Rico, Groenlândia…)
    if (id.startsWith("pais-")) expect(getList(id).entries.length).toBeGreaterThanOrEqual(size);
    else expect(getList(id).entries).toHaveLength(size);
  });

  it.each(IDS)("%s: no spelling belongs to two answers, and every one finds its own", (id) => {
    const owner = new Map<string, string>();
    for (const line of CATEGORIES[id].lines()) {
      const names = line.split("|");
      for (const n of names) {
        const key = normalize(n).replace(/ /g, "");
        const prev = owner.get(key);
        expect(prev === undefined || prev === names[0], `"${n}" is in "${prev}" and "${names[0]}"`).toBe(true);
        owner.set(key, names[0]);
        expect(name(id, n)).toBe(names[0]);
      }
    }
  });

  it.each(IDS)("%s: points run from 1 (most common) to 10 (rarest)", (id) => {
    const { entries } = getList(id);
    expect(entries[0].points).toBe(1);
    expect(entries.at(-1)!.points).toBe(10);
    for (let i = 1; i < entries.length; i++) expect(entries[i].points).toBeGreaterThanOrEqual(entries[i - 1].points);
  });

  it("every category sits on exactly one shelf", () => {
    expect(SHELVES.flat().sort()).toEqual([...IDS].sort());
  });

  it("countries on two continents count in both", () => {
    for (const id of ["pais-europa", "pais-asia"] as const) {
      expect(name(id, "Rússia")).toBe("Rússia");
      expect(name(id, "Turquia")).toBe("Turquia");
    }
    expect(name("pais-europa", "Nigéria")).toBeNull();
  });
});

describe("reading what the player typed", () => {
  it("ignores accents, capitals, hyphens and spaces", () => {
    expect(name("pais", "brasil")).toBe("Brasil");
    expect(name("pais", "  MOÇAMBIQUE ")).toBe("Moçambique");
    expect(name("pais", "mocambique")).toBe("Moçambique");
    expect(name("pais", "guine bissau")).toBe("Guiné-Bissau");
    expect(name("pais", "GuinéBissau")).toBe("Guiné-Bissau");
    expect(name("caes", "pastor alemao")).toBe("Pastor-alemão");
  });

  it("takes other names, articles and plurals", () => {
    expect(name("pais", "EUA")).toBe("Estados Unidos");
    expect(name("pais", "o Brasil")).toBe("Brasil");
    expect(name("frutas", "bananas")).toBe("Banana");
    expect(name("frutas", "mexerica")).toBe("Tangerina");
    expect(name("frutas", "bergamota")).toBe("Tangerina");
  });

  it("reads the words people put before an answer", () => {
    expect(name("ossos", "osso frontal")).toBe("Frontal");
    expect(name("biblia", "livro de Rute")).toBe("Rute");
    expect(name("biblia", "Carta aos Romanos")).toBe("Romanos");
    expect(name("biblia", "Evangelho segundo São Mateus")).toBe("Mateus");
    expect(name("presidentes", "presidente Lula")).toBe("Lula");
    expect(name("deuses", "deusa Atena")).toBe("Atena");
    expect(name("caes", "cão pastor alemão")).toBe("Pastor-alemão");
    expect(name("estado-br", "estado do Pará")).toBe("Pará");
  });

  it("takes fruit varieties and common misspellings", () => {
    expect(name("frutas", "banana prata")).toBe("Banana");
    expect(name("frutas", "limão-taiti")).toBe("Limão");
    expect(name("frutas", "manga palmer")).toBe("Manga");
    expect(name("caes", "shitzu")).toBe("Shih-tzu");
    expect(name("caes", "daschund")).toBe("Dachshund");
    expect(name("instrumentos", "cavaco")).toBe("Cavaquinho");
  });

  it("knows the rarer breeds too, by either name", () => {
    expect(name("caes", "Sloughi")).toBe("Sloughi");
    expect(name("caes", "galgo arabe")).toBe("Sloughi");
    expect(name("caes", "Azawakh")).toBe("Azawakh");
    expect(name("caes", "irish wolfhound")).toBe("Wolfhound irlandês");
  });

  it("reads numbered books of the Bible any way they're written", () => {
    for (const t of ["1 Samuel", "I Samuel", "Primeiro Samuel", "1º Samuel", "Samuel"]) expect(name("biblia", t)).toBe("1 Samuel");
    for (const t of ["2 Samuel", "II Samuel", "segundo samuel"]) expect(name("biblia", t)).toBe("2 Samuel");
    expect(name("biblia", "III João")).toBe("3 João");
  });

  it("forgives one typo in longer answers, and says so", () => {
    const hit = findAnswer("pais", "Moçambiqe");
    expect(hit?.name).toBe("Moçambique");
    expect(hit?.corrected).toBe(true);
    expect(name("elementos", "Hidrgênio")).toBe("Hidrogênio");
    expect(name("pais", "Azerbaijao")).toBe("Azerbaijão");
    expect(findAnswer("pais", "Brasil")?.corrected).toBe(false);
  });

  it("forgives two typos only in long answers", () => {
    expect(name("pais", "Liechtenstien")).toBe("Liechtenstein");
    expect(name("pais", "Mocambke")).toBeNull();
  });

  it("does not guess between two answers a typo is equally close to", () => {
    // "Nigera" is one edit from both Níger and Nigéria
    expect(findAnswer("pais", "Nigera")).toBeNull();
    expect(name("pais", "Niger")).toBe("Níger");
    expect(name("pais", "Nigeria")).toBe("Nigéria");
  });

  it("does not stretch short answers into others", () => {
    expect(findAnswer("pais", "Pero")).toBeNull();
    expect(findAnswer("pais", "Iram")).toBeNull();
  });

  it("refuses what isn't on the list", () => {
    expect(findAnswer("pais", "Atlântida")).toBeNull();
    expect(findAnswer("pais", "")).toBeNull();
    expect(findAnswer("pais", "!!!")).toBeNull();
    expect(findAnswer("frutas", "Brócolis")).toBeNull();
  });

  it("measures edits, counting a swap of neighbours as one", () => {
    expect(editDistance("brasil", "brasil")).toBe(0);
    expect(editDistance("brasil", "brazil")).toBe(1);
    expect(editDistance("brasil", "barsil")).toBe(1);
    expect(editDistance("brasil", "bras")).toBe(2);
    expect(editDistance("", "abc")).toBe(3);
  });
});

describe("Raro's rules", () => {
  it("scores by rarity: the rarest 10, the most common 1, unknown 0", () => {
    const { entries } = getList("pais-oceania");
    const target = { category: "pais-oceania" as const };
    expect(raroRules.score(target, { text: entries.at(-1)!.name }, "facil")).toBe(10);
    expect(raroRules.score(target, { text: entries[0].name }, "facil")).toBe(1);
    expect(raroRules.score(target, { text: "Brasil" }, "facil")).toBe(0);
  });

  it("accepts plain text up to 60 characters, and empty for a skip worth 0", () => {
    expect(raroRules.parse({ text: " Tuvalu " }, "facil")).toEqual({ text: "Tuvalu" });
    expect(raroRules.parse({ text: "x".repeat(61) }, "facil")).toBeNull();
    expect(raroRules.parse({ text: "   " }, "facil")).toEqual({ text: "" });
    expect(raroRules.score({ category: "pais" }, { text: "" }, "facil")).toBe(0);
    expect(raroRules.parse({ text: 7 }, "facil")).toBeNull();
    expect(raroRules.parse({ text: "Tuvalu", score: 10 }, "facil")).toEqual({ text: "Tuvalu" });
  });

  it("asks five rounds from five different shelves every day", () => {
    for (let k = 0; k < 30; k++) {
      const day = addDays("2026-12-01", k);
      const rng = dailyRng("raro", "facil", day);
      const rounds = Array.from({ length: ROUNDS }, (_, i) => raroRules.makeTarget(rng, "facil", i));
      rounds.forEach((r, i) => expect(SHELVES[i]).toContain(r.category));
    }
  });
});

describe("the sounding chart's depth scale", () => {
  it("never fails on a share outside the chart, or not a number", () => {
    // An animation frame can report a moment just before the dive started: a tiny negative share
    expect(metersAtShare(-0.0001)).toBe(0);
    expect(metersAtShare(-5)).toBe(0);
    expect(metersAtShare(1.2)).toBe(MAX_METERS);
    expect(metersAtShare(Number.NaN)).toBe(0);
  });

  it("turns depth into a place on the chart and back", () => {
    for (const m of [0, 150, 200, 999, 1000, 2500, 4000, 6000, 9930, MAX_METERS]) {
      expect(metersAtShare(shareOfMeters(m))).toBeCloseTo(m, 6);
    }
  });

  it("keeps the common answers shallow and only the rarest in the trenches", () => {
    expect(metersFor(0)).toBe(0);
    expect(zoneAt(metersFor(0.1))).toBe("Zona iluminada");
    expect(zoneAt(metersFor(0.5))).toBe("Zona da meia-noite");
    expect(zoneAt(metersFor(1))).toBe("Zona hadal");
    expect(metersFor(1)).toBe(MAX_METERS);
  });
});
