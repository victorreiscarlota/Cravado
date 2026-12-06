// Fetches every Raro question that Wikidata answers, prints how many answers each has, and
// writes lib/raro/snapshot.json: the most famous answers of each question that has no
// curated list, which the game falls back on when the database or Wikidata can't be reached
// (local development, CI, a Wikidata outage on a question's first day).
//
//   node scripts/raro-snapshot.mjs              all questions, rewrite the snapshot
//   node scripts/raro-snapshot.mjs lua gato     only these (the snapshot keeps the others)
//   node scripts/raro-snapshot.mjs --check      sizes only, write nothing
//
// One query at a time, with a pause between them: Wikidata's service is shared.
import { readFileSync, writeFileSync } from "node:fs";
import { CATEGORIES } from "../lib/raro/questions.ts";
import { ENDPOINT, parseRows, sparql, USER_AGENT, WIKIDATA } from "../lib/raro/wikidata.ts";

/** Questions with a curated list in lib/raro/*.ts: that list is their fallback. */
const CURATED = new Set(["idiomas", "caes", "rios", "vulcoes", "pintores", "compositores", "escritores", "clubes-br", "clubes-europa", "moedas"]);
/** How many answers of each question the snapshot keeps, and how many other names each. */
const KEEP = 150;
const ALIASES = 3;

const file = new URL("../lib/raro/snapshot.json", import.meta.url);
const args = process.argv.slice(2);
const check = args.includes("--check");
const only = args.filter((a) => !a.startsWith("--"));
const snapshot = JSON.parse(readFileSync(file, "utf8"));

for (const id of Object.keys(CATEGORIES)) {
  if (CATEGORIES[id].source !== "wikidata" || (only.length && !only.includes(id))) continue;
  const q = WIKIDATA[id];
  const started = Date.now();
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/sparql-results+json", "user-agent": USER_AGENT },
      body: new URLSearchParams({ query: sparql(q) }),
      signal: AbortSignal.timeout(65_000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const entries = parseRows((await res.json()).results.bindings, q);
    const secs = ((Date.now() - started) / 1000).toFixed(1);
    console.log(`${id.padEnd(16)} ${String(entries.length).padStart(5)}  ${secs}s  ${entries.slice(0, 4).map((e) => e.name).join(", ")}`);
    if (!CURATED.has(id)) snapshot[id] = entries.slice(0, KEEP).map((e) => [e.id, e.pop, e.name, ...e.aliases.slice(0, ALIASES)]);
  } catch (e) {
    console.log(`${id.padEnd(16)} failed: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 1500));
}

if (!check) {
  // One question per line: small diffs when a refresh changes a few answers
  const lines = Object.keys(snapshot)
    .filter((id) => CATEGORIES[id]?.source === "wikidata" && !CURATED.has(id))
    .sort()
    .map((id) => `${JSON.stringify(id)}: ${JSON.stringify(snapshot[id])}`);
  writeFileSync(file, `{\n${lines.join(",\n")}\n}\n`);
  console.log(`\nWrote ${lines.length} questions to lib/raro/snapshot.json`);
}
