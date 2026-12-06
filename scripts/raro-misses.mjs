// Lists the answers Raro players typed that weren't on the lists, most typed first, per
// question: `node scripts/raro-misses.mjs [question] [how many]`. Reads the database keys
// from .env.local (never printed). Add the real ones to the curated lists (lib/raro/*.ts),
// or, for a question answered by Wikidata (lib/raro/questions.ts), to Wikidata itself or its query.
import { readFileSync } from "node:fs";
import { Redis } from "@upstash/redis";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/)
    .map((l) => l.match(/^(KV_REST_API_URL|KV_REST_API_TOKEN)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^"|"$/g, "")]),
);
const db = new Redis({ url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN });
const [only, howMany = "30"] = process.argv.slice(2);

const keys = [];
let cursor = "0";
do {
  const [next, batch] = await db.scan(cursor, { match: "raro:miss:*", count: 200 });
  cursor = String(next);
  keys.push(...batch);
} while (cursor !== "0");

for (const key of keys.sort()) {
  const question = key.slice("raro:miss:".length);
  if (only && question !== only) continue;
  const rows = await db.zrange(key, 0, Number(howMany) - 1, { rev: true, withScores: true });
  console.log(`\n${question}`);
  for (let i = 0; i < rows.length; i += 2) console.log(`  ${String(rows[i + 1]).padStart(4)}  ${rows[i]}`);
}
if (!keys.length) console.log("No missed answers yet.");
