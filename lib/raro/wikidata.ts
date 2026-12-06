// Raro questions answered by Wikidata: one SPARQL query per question, fetched whole by the
// server (lib/raro/source.ts) and cached, never per keystroke. Each query was checked
// against https://query.wikidata.org/sparql; the sizes beside them are what it returned
// (members with a Portuguese name) when written.
//
// No imports on purpose: `node scripts/raro-snapshot.mjs` loads this file as it is.

export interface WikidataQuery {
  /**
   * SPARQL patterns that bind ?item to the members. The query optimiser is switched off
   * (it times out on these shapes), so put the most selective pattern first.
   */
  where: string;
  /** Leaves out members with fewer sitelinks (Wikipedia and sister editions) than this. */
  minLinks?: number;
  /** How a member's fame is measured: sitelinks (the default), or population for places. */
  by?: "links" | "population";
  /** Also accepts the English name (films and games are often known by their original title). */
  english?: boolean;
  /** Members with no Portuguese name may go by their English one (Pokémon names are the same). */
  englishName?: boolean;
  /** Names to leave out (a regular expression, case-insensitive). */
  skip?: string;
  /** Most members kept, the most famous first. */
  max?: number;
}

/** A member as fetched: its Wikidata id, its Portuguese name, other names, and fame. */
export interface WikiEntry {
  id: string;
  name: string;
  aliases: string[];
  pop: number;
}

// Shorthands
const instance = (q: string) => `?item wdt:P31 wd:${q} .`;
const subclassesOf = (q: string) => `?t wdt:P279* wd:${q} . hint:Prior hint:gearing "reverse" . ?item wdt:P31 ?t .`;
const descendantsOf = (taxon: string, rank: string) =>
  `?parent wdt:P171* wd:${taxon} . hint:Prior hint:gearing "reverse" . ?item wdt:P171 ?parent . ?item wdt:P105 wd:${rank} .`;
const BRAZIL = "wd:Q155";
const SPECIES = "Q7432";
const GENUS = "Q34740";

export const WIKIDATA: Record<string, WikidataQuery> = {
  // ---------- Lists that grew ----------
  idiomas: { where: instance("Q33742"), minLinks: 30 }, // natural languages: 380
  caes: { where: instance("Q39367") }, // dog breeds: 471
  rios: { where: instance("Q4022"), minLinks: 30 }, // 712
  vulcoes: { where: subclassesOf("Q8072"), minLinks: 12 }, // 355
  pintores: { where: "?item wdt:P106 wd:Q1028181 .", minLinks: 30 }, // 1,147
  compositores: { where: "?item wdt:P106 wd:Q36834 . ?item wdt:P136 wd:Q9730 ." }, // composers of classical music: 1,694
  // Novelists and poets: "writer" alone takes in every footballer who signed a memoir
  escritores: { where: `VALUES ?o { wd:Q6625963 wd:Q49757 } ?item wdt:P106 ?o . ?item wdt:P27 ${BRAZIL} .` }, // 1,776
  "clubes-br": { where: `${instance("Q476028")} ?item wdt:P17 ${BRAZIL} .` }, // 1,699
  "clubes-europa": { where: `${instance("Q476028")} ?item wdt:P17 ?country . ?country wdt:P30 wd:Q46 .`, minLinks: 20 }, // 1,414
  moedas: { where: instance("Q8142"), minLinks: 10 }, // 264

  // ---------- Brasil ----------
  // Bot-made articles give tiny towns hundreds of sitelinks: population says more
  "cidade-br": { where: instance("Q3184121"), by: "population", max: 6000 }, // municipalities: 5,571
  "ilha-br": { where: `${instance("Q23442")} ?item wdt:P17 ${BRAZIL} .` }, // 338
  "praia-br": { where: `${instance("Q40080")} ?item wdt:P17 ${BRAZIL} .` }, // 709
  "rio-br": { where: `${instance("Q4022")} ?item wdt:P17 ${BRAZIL} .` }, // 2,139
  "parque-br": { where: `${instance("Q46169")} ?item wdt:P17 ${BRAZIL} .` }, // 86
  "montanha-br": { where: `${instance("Q8502")} ?item wdt:P17 ${BRAZIL} .` }, // 221
  novela: { where: `?item wdt:P136 wd:Q23745 . ?item wdt:P495 ${BRAZIL} .` }, // 608
  "filme-br": { where: `${instance("Q11424")} ?item wdt:P495 ${BRAZIL} .` }, // 2,925
  "cantor-br": { where: `VALUES ?o { wd:Q177220 wd:Q488205 } ?item wdt:P106 ?o . ?item wdt:P27 ${BRAZIL} .` }, // 2,244
  "banda-br": { where: `VALUES ?t { wd:Q215380 wd:Q5741069 } ?item wdt:P31 ?t . ?item wdt:P495 ${BRAZIL} .` }, // 1,381
  "escola-samba": { where: instance("Q2641403") }, // 904
  selecao: { where: "?item wdt:P54 wd:Q83459 ." }, // 826
  "estadio-br": { where: `${instance("Q1154710")} ?item wdt:P17 ${BRAZIL} .` }, // 520

  // ---------- Mundo e natureza ----------
  ilha: { where: instance("Q23442"), minLinks: 25 }, // 938
  montanha: { where: instance("Q8502"), minLinks: 25 }, // 519
  lago: { where: instance("Q23397"), minLinks: 25 }, // 197
  mar: { where: instance("Q165") }, // 85
  cachoeira: { where: instance("Q34038"), minLinks: 5 }, // 125
  deserto: { where: instance("Q8514") }, // 94
  "cidade-grande": {
    where: `VALUES ?t { wd:Q515 wd:Q1549591 wd:Q200250 wd:Q174844 wd:Q5119 wd:Q1637706 } ?item wdt:P31 ?t . ?item wdt:P1082 ?size . FILTER(?size >= 1000000)`,
    by: "population",
  }, // 522
  // Bodies orbiting the Earth, Mars, the giants and Pluto that are natural satellites
  lua: {
    where: `VALUES ?planet { wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 wd:Q339 } ?item wdt:P397 ?planet . ?item wdt:P31 ?t . ?t wdt:P279* wd:Q2537 . hint:Prior hint:gearing "forward" .`,
  }, // 196
  // Comets with a few articles; asteroids only the well-known ones (bots wrote thousands)
  cometa: {
    where: `{ ?t wdt:P279* wd:Q3559 . hint:Prior hint:gearing "reverse" . ?item wdt:P31 ?t . ?item wikibase:sitelinks ?l . FILTER(?l >= 10) } UNION { ?t wdt:P279* wd:Q3863 . hint:Prior hint:gearing "reverse" . ?item wdt:P31 ?t . ?item wikibase:sitelinks ?l . FILTER(?l >= 40) }`,
  }, // 290
  // Fossil genera: Dinosauria takes in today's birds, which aren't fossils
  dinossauro: { where: `${descendantsOf("Q430", GENUS)} VALUES ?f { wd:Q23038290 wd:Q47487597 } ?item wdt:P31 ?f .` }, // 2,216
  tubarao: { where: descendantsOf("Q7372", SPECIES) }, // 1,583
  cetaceo: { where: descendantsOf("Q160", SPECIES) }, // 464
  gato: { where: instance("Q43577") }, // 50
  cavalo: { where: instance("Q1160573") }, // 63

  // ---------- Cultura e história ----------
  filosofo: { where: "?item wdt:P106 wd:Q4964182 .", minLinks: 30 }, // 1,468
  nobel: {
    where: "VALUES ?prize { wd:Q38104 wd:Q44585 wd:Q80061 wd:Q37922 wd:Q35637 wd:Q47170 } ?item wdt:P166 ?prize . ?item wdt:P31 wd:Q5 .",
  }, // ~950
  livro: { where: "VALUES ?t { wd:Q7725634 wd:Q8261 } ?item wdt:P31 ?t .", minLinks: 30 }, // 817
  pintura: { where: instance("Q3305213"), minLinks: 15, english: true }, // 523
  opera: {
    where: `{ ${instance("Q58483083")} ?item wdt:P136 ?genre . ?genre wdt:P279* wd:Q1344 . } UNION { VALUES ?t { wd:Q1344 wd:Q785522 wd:Q2743 wd:Q1129612 wd:Q186286 wd:Q31390 } ?item wdt:P31 ?t . }`,
    minLinks: 5,
    english: true,
  }, // 210
  imperio: { where: "VALUES ?t { wd:Q48349 wd:Q164950 wd:Q12857432 } ?item wdt:P31 ?t .", minLinks: 10 }, // 295
  "imperador-romano": { where: "?item wdt:P39 wd:Q842606 ." }, // 104
  guerra: { where: "VALUES ?t { wd:Q198 wd:Q8465 wd:Q103495 wd:Q1006311 } ?item wdt:P31 ?t .", minLinks: 15 }, // 555
  batalha: { where: instance("Q178561"), minLinks: 40 }, // 144
  revolucao: { where: instance("Q10931"), minLinks: 10 }, // 75
  papa: { where: "?item wdt:P39 wd:Q19546 .", skip: "^antipapa" }, // 269
  religiao: { where: instance("Q9174"), minLinks: 5 }, // 102
  nordica: { where: instance("Q16513881") }, // 51
  egipcia: { where: instance("Q146083") }, // 91
  orixa: { where: instance("Q290460") }, // 23
  criatura: { where: instance("Q2239243"), minLinks: 8 }, // 101

  // ---------- Cultura pop e esporte ----------
  filme: { where: instance("Q11424"), minLinks: 40, english: true }, // 1,524
  serie: { where: instance("Q5398426"), minLinks: 25, english: true }, // 736
  desenho: { where: "VALUES ?t { wd:Q581714 wd:Q117467246 } ?item wdt:P31 ?t .", minLinks: 15, english: true }, // 590
  anime: { where: instance("Q63952888"), minLinks: 12, english: true }, // 263
  videogame: { where: instance("Q7889"), minLinks: 20, english: true }, // 1,165
  tabuleiro: { where: instance("Q131436"), english: true }, // 153
  pokemon: { where: subclassesOf("Q3966183"), englishName: true }, // 1,234
  heroi: {
    where: `VALUES ?u { wd:Q931597 wd:Q1152150 wd:Q2246088 wd:Q1323497 } ?item wdt:P1080 ?u . VALUES ?t { wd:Q1114461 wd:Q188784 wd:Q6498903 wd:Q15773347 wd:Q14831768 wd:Q95074 } ?item wdt:P31 ?t .`,
    minLinks: 15,
    english: true,
  }, // 275
  "banda-rock": { where: instance("Q5741069"), minLinks: 20, english: true }, // 191
  "marca-carro": { where: "VALUES ?t { wd:Q786820 wd:Q10429667 } ?item wdt:P31 ?t .", minLinks: 10 }, // 335
  futebolista: { where: "?item wdt:P106 wd:Q937857 .", minLinks: 60 }, // 452
  estadio: { where: instance("Q1154710"), minLinks: 20 }, // 409
  "piloto-f1": { where: "?item wdt:P106 wd:Q10841764 ." }, // 944
  tenista: { where: "?item wdt:P106 wd:Q10833314 .", minLinks: 35 }, // 278
};

/** The most members any question keeps: enough for every real answer, small enough to send. */
export const MAX_MEMBERS = 4000;

/** Wikimedia pages that slip into classes: categories, lists, templates. */
const NOT_A_MEMBER = /^(category|categoria|lista|list|template|predefinição|wikipédia|wikipedia)\b/i;

/** The query for a question: every member with a Portuguese name, its other names and its fame. */
export function sparql(q: WikidataQuery): string {
  const en = q.english || q.englishName;
  const fame = q.by === "population" ? "OPTIONAL { ?item wdt:P1082 ?pop . }" : "";
  return `SELECT ?item ?links ?pt ?ptbr${en ? " ?en" : ""} (GROUP_CONCAT(DISTINCT ?alias; separator="|") AS ?aliases) (MAX(?pop) AS ?people) WHERE {
  hint:Query hint:optimizer "None" .
  ${q.where}
  ?item wikibase:sitelinks ?links .
  ${q.minLinks ? `FILTER(?links >= ${q.minLinks})` : ""}
  ${fame}
  OPTIONAL { ?item rdfs:label ?pt . FILTER(LANG(?pt) = "pt") }
  OPTIONAL { ?item rdfs:label ?ptbr . FILTER(LANG(?ptbr) = "pt-br") }
  ${en ? `OPTIONAL { ?item rdfs:label ?en . FILTER(LANG(?en) = "en") }` : ""}
  OPTIONAL { ?item skos:altLabel ?alias . FILTER(LANG(?alias) IN ("pt", "pt-br")) }
  FILTER(BOUND(?pt) || BOUND(?ptbr)${q.englishName ? " || BOUND(?en)" : ""})
} GROUP BY ?item ?links ?pt ?ptbr${en ? " ?en" : ""} ORDER BY DESC(${q.by === "population" ? "?people" : "?links"}) LIMIT ${Math.min(q.max ?? MAX_MEMBERS, 6000)}`;
}

type Binding = Record<string, { value: string } | undefined>;

/** "rio Amazonas" reads as "Rio Amazonas"; names like "eBay" keep their case. */
const capitalised = (s: string) => (/^\p{Ll}\p{Ll}/u.test(s) ? s[0].toLocaleUpperCase("pt-BR") + s.slice(1) : s);

/** Turns the endpoint's rows into members, the most famous first. */
export function parseRows(rows: Binding[], q: WikidataQuery): WikiEntry[] {
  const skip = q.skip ? new RegExp(q.skip, "i") : null;
  const out: WikiEntry[] = [];
  const seen = new Set<string>();
  for (const b of rows) {
    const id = b.item?.value.split("/").pop();
    const pt = b.pt?.value.trim();
    const ptbr = b.ptbr?.value.trim();
    const en = b.en?.value.trim();
    // The Brazilian name first ("Moça com o Brinco de Pérola", not "Rapariga…"), then the Portuguese one
    const label = ptbr || pt || (q.englishName ? en : undefined);
    if (!id || !label || seen.has(id) || NOT_A_MEMBER.test(label) || skip?.test(label)) continue;
    seen.add(id);
    const name = capitalised(label);
    const others = [pt, ptbr, ...(q.english || q.englishName ? [en] : []), ...(b.aliases?.value.split("|") ?? [])];
    const aliases: string[] = [];
    const lower = new Set([name.toLowerCase()]);
    for (const raw of others) {
      const a = raw?.trim();
      if (!a || a.length > 60 || lower.has(a.toLowerCase())) continue;
      lower.add(a.toLowerCase());
      aliases.push(a);
    }
    const fame = Number(q.by === "population" ? b.people?.value : b.links?.value);
    out.push({ id, name, aliases: aliases.slice(0, 8), pop: Number.isFinite(fame) && fame > 0 ? fame : 0 });
  }
  return out.sort((a, b) => b.pop - a.pop).slice(0, q.max ?? MAX_MEMBERS);
}

/** Who is asking, on every request: Wikidata asks bots to say so. */
export const USER_AGENT = "Cravado/1.0 (https://ocravado.com.br; Raro)";
export const ENDPOINT = "https://query.wikidata.org/sparql";
