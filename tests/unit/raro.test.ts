import { describe, expect, it } from "vitest";
import { ROUNDS } from "@/lib/config";
import { addDays, dailyRng, mulberry32 } from "@/lib/daily";
import { round1 } from "@/lib/format";
import { bundledSet, bundledVersion, legacyData, LISTS } from "@/lib/raro/bundled";
import { CATEGORIES } from "@/lib/raro/questions";
import { cleanEntries, dayRows, type StoredEntry } from "@/lib/raro/rarity";
import { makeSchedule, questionsFor, SCHEDULE_FROM } from "@/lib/raro/schedule";
import { parseRows, sparql, WIKIDATA } from "@/lib/raro/wikidata";
import {
  buildSet,
  editDistance,
  findAnswer,
  LEGACY_SHELVES,
  MAX_TEXT,
  normalize,
  raroRules,
  suggest,
  type CategoryId,
} from "@/lib/rules/raro";
import { MAX_METERS, metersAtShare, metersFor, shareOfMeters, zoneAt } from "@/games/raroScene";

const IDS = Object.keys(CATEGORIES) as CategoryId[];
const name = (id: CategoryId, text: string) => findAnswer(bundledSet(id), text)?.name ?? null;

/** A set from plain rows: [name, points, ...other names], most common first. */
const setOf = (rows: [string, number, ...string[]][], version = "test"): ReturnType<typeof buildSet> =>
  buildSet({ category: "test", version, entries: rows.map(([n, p, ...a]) => [n, Math.round(p * 10), n, ...a]) });

describe("the questions", () => {
  it("are 100 or so, each with a source", () => {
    expect(IDS.length).toBeGreaterThanOrEqual(100);
    for (const id of IDS) expect(["wikidata", "list"]).toContain(CATEGORIES[id].source);
  });

  it("have a Wikidata query exactly when Wikidata is their source", () => {
    expect(Object.keys(WIKIDATA).sort()).toEqual(IDS.filter((id) => CATEGORIES[id].source === "wikidata").sort());
  });

  it("each have answers bundled to fall back on: a curated list, or a snapshot", () => {
    for (const id of IDS) {
      if (CATEGORIES[id].source === "list") expect(LISTS[id], id).toBeDefined();
      // Oceania has 14 countries; every other question has many more
      expect(bundledVersion(id).entries.length, id).toBeGreaterThanOrEqual(LISTS[id] ? 14 : 20);
    }
  });

  it("include every question the days before the schedule asked", () => {
    for (const id of LEGACY_SHELVES.flat()) expect(LISTS[id], id).toBeDefined();
  });
});

describe("the curated lists", () => {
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
    if (id.startsWith("pais-")) expect(bundledSet(id).entries.length).toBeGreaterThanOrEqual(size);
    else expect(bundledSet(id).entries).toHaveLength(size);
  });

  it.each(Object.keys(LISTS))("%s: no spelling belongs to two answers, and every one finds its own", (id) => {
    const owner = new Map<string, string>();
    for (const line of LISTS[id]()) {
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

  it("countries on two continents count in both", () => {
    for (const id of ["pais-europa", "pais-asia"] as const) {
      expect(name(id, "Rússia")).toBe("Rússia");
      expect(name(id, "Turquia")).toBe("Turquia");
    }
    expect(name("pais-europa", "Nigéria")).toBeNull();
  });
});

describe("every bundled set", () => {
  it.each(IDS)("%s: points run from 1 (most common) to 10 (rarest), and every name finds itself", (id) => {
    const set = bundledSet(id);
    // A name longer than the answer box could be chosen but never sent to the ranking
    for (const e of set.entries) expect(e.name.length, e.name).toBeLessThanOrEqual(MAX_TEXT);
    expect(set.entries[0].points).toBe(1);
    expect(set.entries.at(-1)!.points).toBe(10);
    for (let i = 1; i < set.entries.length; i++) expect(set.entries[i].points).toBeGreaterThanOrEqual(set.entries[i - 1].points);
    for (const e of set.entries) expect(findAnswer(set, e.name)?.index, e.name).toBe(e.index);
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
    const hit = findAnswer(bundledSet("pais"), "Moçambiqe");
    expect(hit?.name).toBe("Moçambique");
    expect(hit?.corrected).toBe(true);
    expect(name("elementos", "Hidrgênio")).toBe("Hidrogênio");
    expect(name("pais", "Azerbaijao")).toBe("Azerbaijão");
    expect(findAnswer(bundledSet("pais"), "Brasil")?.corrected).toBe(false);
  });

  it("forgives two typos only in long answers", () => {
    expect(name("pais", "Liechtenstien")).toBe("Liechtenstein");
    expect(name("pais", "Mocambke")).toBeNull();
  });

  it("does not guess between two answers a typo is equally close to", () => {
    // "Nigera" is one edit from both Níger and Nigéria
    expect(findAnswer(bundledSet("pais"), "Nigera")).toBeNull();
    expect(name("pais", "Niger")).toBe("Níger");
    expect(name("pais", "Nigeria")).toBe("Nigéria");
  });

  it("does not stretch short answers into others", () => {
    expect(name("pais", "Pero")).toBeNull();
    expect(name("pais", "Iram")).toBeNull();
  });

  it("refuses what isn't in the set", () => {
    expect(name("pais", "Atlântida")).toBeNull();
    expect(name("pais", "")).toBeNull();
    expect(name("pais", "!!!")).toBeNull();
    expect(name("frutas", "Brócolis")).toBeNull();
  });

  it("measures edits, counting a swap of neighbours as one", () => {
    expect(editDistance("brasil", "brasil")).toBe(0);
    expect(editDistance("brasil", "brazil")).toBe(1);
    expect(editDistance("brasil", "barsil")).toBe(1);
    expect(editDistance("brasil", "bras")).toBe(2);
    expect(editDistance("", "abc")).toBe(3);
  });
});

describe("part of a name", () => {
  const clubs = setOf([
    ["Clube de Regatas do Flamengo", 1, "Mengão"],
    ["Clube Atlético Mineiro", 2],
    ["Sport Club Corinthians Paulista", 3, "Corinthians"],
    ["Flamengo Esporte Clube de Arcoverde", 6],
    ["Clube Atlético Paranaense", 7],
    ["Atlético Clube Goianiense", 8],
    ["Clube Atlético Sorocaba", 8.5],
    ["Clube Atlético Tubarão", 9],
    ["Atlético Rio Negro Clube", 10],
  ]);

  it("is the most common answer with those words", () => {
    expect(findAnswer(clubs, "Flamengo")?.name).toBe("Clube de Regatas do Flamengo");
    expect(findAnswer(clubs, "flamengo arcoverde")).toBeNull(); // not side by side
    expect(findAnswer(clubs, "Flamengo Esporte Clube de Arcoverde")?.name).toBe("Flamengo Esporte Clube de Arcoverde");
    expect(findAnswer(clubs, "Arcoverde")?.name).toBe("Flamengo Esporte Clube de Arcoverde");
    expect(findAnswer(clubs, "o Corinthians")?.name).toBe("Sport Club Corinthians Paulista");
  });

  it("means nothing when too many answers share it, or it's only little words", () => {
    expect(findAnswer(clubs, "Atlético")).toBeNull();
    expect(findAnswer(clubs, "Clube")).toBeNull();
    expect(findAnswer(clubs, "de")).toBeNull();
  });

  it("isn't read on days before the schedule, which read answers as they did then", () => {
    const legacy = setOf([["Clube de Regatas do Flamengo", 1], ["Grêmio", 10]], "legacy");
    expect(findAnswer(legacy, "Flamengo")).toBeNull();
    expect(findAnswer(legacy, "Clube de Regatas do Flamengo")?.name).toBe("Clube de Regatas do Flamengo");
  });
});

describe("suggestions (post-submit 'Você quis dizer')", () => {
  const set = setOf([
    ["Brasil", 1],
    ["Argentina", 2],
    ["Estados Unidos", 3, "EUA", "Estados Unidos da América"],
    ["Bolívia", 4],
    ["Chade", 5.5],
    ["Chile", 5.6],
    ["Bósnia e Herzegovina", 6],
    ["Botsuana", 7],
    ["Bielorrússia", 7.5],
    ["Burkina Faso", 8],
    ["Burundi", 8.5],
    ["Butão", 9],
    ["Brunei", 10],
    ["Coreia do Norte", 4.5],
    ["Coreia do Sul", 5],
  ]);
  const names = (text: string, limit?: number) => suggest(set, text, limit).map((s) => s.name);

  it("refuses 1- or 2-letter inputs so players can't fish for rare answers", () => {
    expect(names("")).toEqual([]);
    expect(names("b")).toEqual([]);
    expect(names("br")).toEqual([]);
    expect(names("bo")).toEqual([]);
  });

  it("returns nothing for unrelated guesses", () => {
    expect(names("banana")).toEqual([]);
    expect(names("zzzzzz")).toEqual([]);
    expect(names("rasi")).toEqual([]);
  });

  it("suggests ambiguous whole-word matches and strong prefixes, never ordered by rarity", () => {
    expect(names("coreia")).toEqual(["Coreia do Sul", "Coreia do Norte"]);
    expect(names("sul")).toEqual(["Coreia do Sul"]);
    expect(names("estados")).toEqual(["Estados Unidos"]);
    expect(names("BOSNIA")).toEqual(["Bósnia e Herzegovina"]);
    expect(names("bielor")).toEqual(["Bielorrússia"]);
    expect(names("b r u")).toEqual(["Brunei"]);
    expect(names("bra")).toEqual(["Brasil"]);
  });

  it("finds answers by their other names, and says which matched", () => {
    expect(suggest(set, "eua")).toEqual([{ index: 2, name: "Estados Unidos", alias: "EUA" }]);
    expect(suggest(set, "estados")).toEqual([{ index: 2, name: "Estados Unidos" }]);
  });

  it("forgive larger typos, multi-word typos, and tied close answers", () => {
    expect(names("argemtinaa")).toEqual(["Argentina"]);
    expect(names("bielorusia")).toEqual(["Bielorrússia"]);
    expect(names("chale")).toEqual(["Chade", "Chile"]);
    expect(names("bosnea")).toEqual(["Bósnia e Herzegovina"]);
    expect(names("corea sul")).toEqual(["Coreia do Sul"]);
  });

  it("always names an answer the set reads back as itself, capped at four", () => {
    const set = bundledSet("pais");
    for (const text of ["guine", "ilhas", "republica", "coreia"]) {
      const out = suggest(set, text);
      expect(out.length).toBeGreaterThan(0);
      expect(out.length).toBeLessThanOrEqual(4);
      for (const s of out) expect(findAnswer(set, s.name)?.index).toBe(s.index);
    }
  });
});

describe("Raro's rules", () => {
  it("scores by rarity: the rarest 10, the most common 1, unknown 0", () => {
    const set = bundledSet("pais-oceania");
    const target = { category: "pais-oceania" };
    expect(raroRules.score(target, { text: set.entries.at(-1)!.name }, "facil", set)).toBe(10);
    expect(raroRules.score(target, { text: set.entries[0].name }, "facil", set)).toBe(1);
    expect(raroRules.score(target, { text: "Brasil" }, "facil", set)).toBe(0);
  });

  it("never scores without the question's own answers", () => {
    const target = { category: "pais-oceania" };
    expect(() => raroRules.score(target, { text: "Tuvalu" }, "facil")).toThrow();
    expect(() => raroRules.score(target, { text: "Tuvalu" }, "facil", bundledSet("pais"))).toThrow();
  });

  it("accepts plain text up to 60 characters, and empty for a skip worth 0", () => {
    expect(raroRules.parse({ text: " Tuvalu " }, "facil")).toEqual({ text: "Tuvalu" });
    expect(raroRules.parse({ text: "x".repeat(61) }, "facil")).toBeNull();
    expect(raroRules.parse({ text: "   " }, "facil")).toEqual({ text: "" });
    expect(raroRules.score({ category: "pais" }, { text: "" }, "facil", bundledSet("pais"))).toBe(0);
    expect(raroRules.parse({ text: 7 }, "facil")).toBeNull();
    expect(raroRules.parse({ text: "Tuvalu", score: 10 }, "facil")).toEqual({ text: "Tuvalu" });
  });

  // The shelves as they were before the schedule, copied here so a change to them shows up
  const OLD_SHELVES = [
    ["pais", "capital-americas", "elementos", "biblia", "frutas", "pintores", "cores", "clubes-br", "planetas"],
    ["pais-africa", "capital-europa", "estado-br", "constelacoes", "deuses", "caes", "compositores", "pratos", "rios"],
    ["pais-americas", "pais-europa", "capital-asia", "ossos", "presidentes", "aves", "ritmos", "moedas", "vulcoes", "clubes-europa"],
    ["pais-asia", "capital-africa", "orgaos", "idiomas", "peixes", "escritores", "instrumentos", "signos"],
    ["pais-oceania", "capital-br", "musculos", "esportes", "animais", "arvores", "flores", "pedras"],
  ];

  it("draws days before the schedule exactly as before: one round from each old shelf", () => {
    for (let k = 1; k <= 30; k++) {
      const day = addDays(SCHEDULE_FROM, -k);
      for (const difficulty of ["facil", "dificil"] as const) {
        const rng = dailyRng("raro", difficulty, day);
        const old = dailyRng("raro", difficulty, day);
        for (let i = 0; i < ROUNDS; i++) {
          const shelf = OLD_SHELVES[i % OLD_SHELVES.length];
          expect(raroRules.makeTarget(rng, difficulty, i, day)).toEqual({ category: shelf[Math.floor(old() * shelf.length)] });
        }
      }
    }
  });

  it("asks the schedule's questions from the switch on", () => {
    for (let k = 0; k < 30; k++) {
      const day = addDays(SCHEDULE_FROM, k);
      for (const difficulty of ["facil", "dificil"] as const) {
        const rng = dailyRng("raro", difficulty, day);
        const rounds = Array.from({ length: ROUNDS }, (_, i) => raroRules.makeTarget(rng, difficulty, i, day).category);
        expect(rounds).toEqual(questionsFor(day)![difficulty]);
      }
    }
  });

  it("practises five different questions, any of them", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      const rng = mulberry32(seed);
      const rounds = Array.from({ length: ROUNDS }, (_, i) => raroRules.makeTarget(rng, "facil", i).category);
      expect(new Set(rounds).size).toBe(ROUNDS);
      for (const r of rounds) {
        expect(IDS).toContain(r);
        seen.add(r);
      }
    }
    expect(seen.size).toBeGreaterThan(IDS.length * 0.9);
  });

  it("scores days before the schedule against the lists as they were, to the tenth", () => {
    for (const id of LEGACY_SHELVES.flat()) {
      const lines = LISTS[id]();
      const last = Math.max(1, lines.length - 1);
      const set = buildSet(legacyData(id)!);
      expect(set.legacy).toBe(true);
      lines.forEach((line, rank) => {
        expect(findAnswer(set, line.split("|")[0])!.points).toBe(round1(1 + (9 * rank) / last));
      });
    }
  });
});

describe("the schedule", () => {
  const DAYS = 400;
  const plan = Array.from({ length: DAYS }, (_, d) => questionsFor(addDays(SCHEDULE_FROM, d))!);
  const all = plan.map((q) => [...q.facil, ...q.dificil]);
  const family = (id: string) => CATEGORIES[id].family;

  it("asks five questions in each difficulty, never the same in both", () => {
    for (const q of plan) {
      expect(q.facil).toHaveLength(ROUNDS);
      expect(q.dificil).toHaveLength(ROUNDS);
      expect(new Set([...q.facil, ...q.dificil]).size).toBe(2 * ROUNDS);
      for (const id of [...q.facil, ...q.dificil]) expect(IDS).toContain(id);
    }
  });

  it("never asks two of a family on the same day", () => {
    for (const day of all) {
      const families = day.map(family).filter(Boolean);
      expect(new Set(families).size).toBe(families.length);
    }
  });

  it("asks every question once before asking any again", () => {
    const cycle = Math.floor(IDS.length / (2 * ROUNDS));
    const first = all.slice(0, cycle).flat();
    expect(new Set(first).size).toBe(first.length);
    // and by the cycle's end (give or take a day for families), every one has been asked
    expect(new Set(all.slice(0, cycle + 1).flat()).size).toBe(IDS.length);
  });

  it("never repeats a question soon: not the next day, not even across cycles", () => {
    const last = new Map<string, number>();
    const gaps: number[] = [];
    all.forEach((day, d) => {
      for (const id of day) {
        if (last.has(id)) gaps.push(d - last.get(id)!);
        last.set(id, d);
      }
    });
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(5);
    // Each question comes round about once a cycle
    expect(gaps.reduce((a, b) => a + b, 0) / gaps.length).toBeCloseTo(IDS.length / (2 * ROUNDS), 0);
  });

  it("puts each cycle in a new order", () => {
    const cycle = Math.floor(IDS.length / (2 * ROUNDS));
    const firstDay = new Set(all[0]);
    // The questions asked together on the first day are spread over other days next time
    const next = all.slice(cycle, 2 * cycle + 1).filter((day) => day.some((id) => firstDay.has(id)));
    expect(next.length).toBeGreaterThan(2);
  });

  it("is the same wherever it's worked out", () => {
    const again = makeSchedule(CATEGORIES, SCHEDULE_FROM);
    for (let d = DAYS - 1; d >= 0; d -= 37) expect(again(addDays(SCHEDULE_FROM, d))).toEqual(plan[d]);
  });

  it("keeps the days before a new question as they were", () => {
    const since = addDays(SCHEDULE_FROM, 50);
    const grown = makeSchedule({ ...CATEGORIES, nova: { prompt: "Uma pergunta nova", source: "list", since } }, SCHEDULE_FROM);
    for (let d = 0; d < 50; d++) expect(grown(addDays(SCHEDULE_FROM, d))).toEqual(plan[d]);
    // and asks it soon after it arrives
    const after = Array.from({ length: 15 }, (_, d) => grown(addDays(since, d))!);
    expect(after.some((q) => [...q.facil, ...q.dificil].includes("nova"))).toBe(true);
  });

  it("has no days before the switch", () => {
    expect(questionsFor(addDays(SCHEDULE_FROM, -1))).toBeNull();
  });
});

describe("rarity", () => {
  const e = (id: string, fame: number, ...names: string[]): StoredEntry => [id, fame, names[0] ?? id, ...names.slice(1)];

  it("gives every spelling to the more famous answer", () => {
    const cleaned = cleanEntries([
      e("Q1", 90, "Santos Futebol Clube", "Santos", "Peixe"),
      e("Q2", 20, "Santos", "Santos do Amapá"),
      e("Q3", 10, "Bom Jesus"),
      e("Q4", 5, "Bom Jesus"),
      e("Q5", 3, "Peixe Esporte Clube", "Peixe", "Peixinho"),
    ]);
    expect(cleaned).toEqual([
      e("Q1", 90, "Santos Futebol Clube", "Santos", "Peixe"),
      e("Q3", 10, "Bom Jesus"),
      e("Q5", 3, "Peixe Esporte Clube", "Peixinho"),
    ]);
  });

  it("gives an answer too long for the answer box a shorter name, or leaves it out", () => {
    const long = "Borat: Cultural Learnings of America for Make Benefit Glorious Nation of Kazakhstan";
    expect(cleanEntries([e("Q1", 9, long, "Borat"), e("Q2", 5, "x".repeat(61))])).toEqual([e("Q1", 9, "Borat")]);
  });

  it("scores a curated list by its order, 1 to 10", () => {
    const rows = dayRows({ source: "list", entries: ["A", "B", "C", "D"].map((n, i) => e(n, 4 - i)) });
    expect(rows.map((r) => [r[2], r[1] / 10])).toEqual([["A", 1], ["B", 4], ["C", 7], ["D", 10]]);
  });

  it("scores Wikidata answers by fame on a log scale, ties sharing points", () => {
    const rows = dayRows({ source: "wikidata", entries: [e("a", 999), e("b", 99), e("c", 99), e("d", 9), e("e", 0)] });
    const points = Object.fromEntries(rows.map((r) => [r[0], r[1] / 10]));
    expect(points).toEqual({ a: 1, b: round1(1 + 9 * (1 - 2 / 3)), c: round1(1 + 9 * (1 - 2 / 3)), d: round1(1 + 9 * (1 - 1 / 3)), e: 10 });
  });

  it("blends in what players answered, more as more answers come in", () => {
    const version = { source: "wikidata" as const, entries: [e("a", 1000), e("b", 300), e("c", 100), e("d", 30), e("e", 10)] };
    const points = (hits: Record<string, number>) => Object.fromEntries(dayRows(version, hits).map((r) => [r[0], r[1] / 10]));
    const fame = points({});
    // A few answers barely move anything
    const few = points({ e: 3 });
    expect(Math.abs(few.e - fame.e)).toBeLessThanOrEqual(0.3);
    // Many players giving the "rare" answer make it common, and the famous one nobody gives rare
    const many = points({ e: 3000, b: 1000, c: 500 });
    expect(many.e).toBeLessThan(fame.e - 4);
    expect(many.a).toBeGreaterThan(fame.a + 4);
    // Still 1 to 10
    expect(Math.min(...Object.values(many))).toBe(1);
    expect(Math.max(...Object.values(many))).toBe(10);
    // Answers that aren't in the set don't count
    expect(points({ zzz: 5000 })).toEqual(fame);
  });

  it("puts the few best-known answers of a big set all at the surface", () => {
    // One outlier (the Moon among moons) shouldn't push every other answer deep
    const entries = [e("moon", 360), ...Array.from({ length: 199 }, (_, i) => e(`m${i}`, 120 - Math.floor(i / 2)))];
    const points = Object.fromEntries(dayRows({ source: "wikidata", entries }).map((r) => [r[0], r[1] / 10]));
    expect([points.moon, points.m0, points.m1, points.m2, points.m3]).toEqual([1, 1, 1, 1, 1]);
    expect(points.m20).toBeGreaterThan(1);
    expect(points.m198).toBe(10);
  });

  it("orders the day's answers most common first", () => {
    const rows = dayRows({ source: "wikidata", entries: [e("a", 1000), e("b", 10)] }, { b: 5000 });
    expect(rows.map((r) => r[0])).toEqual(["b", "a"]);
  });
});

describe("Wikidata", () => {
  const row = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v }]));

  it("asks for the members, their names and their fame", () => {
    const q = sparql(WIKIDATA["clubes-br"]);
    expect(q).toContain("wd:Q476028");
    expect(q).toContain("wikibase:sitelinks");
    expect(q).toContain('"pt-br"');
    expect(sparql(WIKIDATA["cidade-br"])).toContain("wdt:P1082");
    expect(sparql(WIKIDATA.pintores)).toContain("FILTER(?links >= 30)");
  });

  it("reads the rows: the Brazilian name first, other names deduplicated, junk left out", () => {
    const rows = [
      row({ item: "http://www.wikidata.org/entity/Q1", links: "40", pt: "Rapariga com Brinco", ptbr: "Moça com Brinco", aliases: "moça com brinco|A Moça" }),
      row({ item: "http://www.wikidata.org/entity/Q2", links: "90", pt: "rio Amazonas", aliases: "" }),
      row({ item: "http://www.wikidata.org/entity/Q3", links: "5", pt: "Categoria:Rios", aliases: "" }),
      row({ item: "http://www.wikidata.org/entity/Q2", links: "90", pt: "rio Amazonas", aliases: "" }),
    ];
    expect(parseRows(rows, { where: "" })).toEqual([
      { id: "Q2", name: "Rio Amazonas", aliases: [], pop: 90 },
      { id: "Q1", name: "Moça com Brinco", aliases: ["Rapariga com Brinco", "A Moça"], pop: 40 },
    ]);
  });

  it("measures places by population, and lets Pokémon go by their English names", () => {
    const rows = [row({ item: "x/Q9", links: "300", ptbr: "Arara", people: "5000" }), row({ item: "x/Q8", links: "200", ptbr: "Recife", people: "1500000" })];
    expect(parseRows(rows, { where: "", by: "population" }).map((r) => [r.name, r.pop])).toEqual([["Recife", 1500000], ["Arara", 5000]]);
    expect(parseRows([row({ item: "x/Q7", links: "4", en: "Pikachu" })], { where: "", englishName: true })[0].name).toBe("Pikachu");
    expect(parseRows([row({ item: "x/Q7", links: "4", en: "Pikachu" })], { where: "" })).toEqual([]);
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

