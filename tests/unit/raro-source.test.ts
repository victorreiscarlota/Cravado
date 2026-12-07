import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/daily";
import { bundledData, legacyData } from "@/lib/raro/bundled";
import { SCHEDULE_FROM } from "@/lib/raro/schedule";
import { USER_AGENT } from "@/lib/raro/wikidata";
import { FakeRedis } from "../support/fakeRedis";

// The database is an in-memory stand-in and Wikidata a canned answer; the pinning, the
// counts and the points are the real ones. Each `instance()` is a fresh server instance
// (nothing remembered in memory), sharing the same database.

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/ranking", () => ({ redis: () => state.db }));

const DAY = addDays(SCHEDULE_FROM, 3);
const NEXT = addDays(DAY, 1);

async function instance() {
  vi.resetModules();
  return import("@/lib/raro/source");
}

/** Wikidata's reply: `n` lunar answers, the first the most famous. */
function wikidataReply(n: number) {
  const bindings = Array.from({ length: n }, (_, i) => ({
    item: { value: `http://www.wikidata.org/entity/Q${1000 + i}` },
    links: { value: String(200 - i) },
    ptbr: { value: `Lua ${i}` },
    aliases: { value: i === 0 ? "Satélite Zero" : "" },
  }));
  return new Response(JSON.stringify({ results: { bindings } }), { status: 200 });
}

let db: FakeRedis;
const fetchMock = vi.fn();
beforeEach(() => {
  db = new FakeRedis();
  state.db = db;
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("a day's answers", () => {
  it("are the bundled ones where there is no database, and nothing is fetched", async () => {
    state.db = null;
    const { daySet } = await instance();
    expect(await daySet(DAY, "lua")).toEqual(bundledData("lua"));
    expect(await daySet(DAY, "pais")).toEqual(bundledData("pais"));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("are the old lists, as they were, on days before the schedule", async () => {
    const { daySet } = await instance();
    const before = addDays(SCHEDULE_FROM, -1);
    expect(await daySet(before, "clubes-br")).toEqual(legacyData("clubes-br"));
    expect(db.strings.size).toBe(0);
  });

  it("refuse questions that don't exist", async () => {
    const { daySet } = await instance();
    await expect(daySet(DAY, "xadrez")).rejects.toThrow();
  });

  it("are pinned the first time the day needs them, and stay put", async () => {
    const { daySet, refresh } = await instance();
    const first = await daySet(DAY, "lua");
    expect(first.entries).toEqual(bundledData("lua").entries);
    expect(db.strings.has(`raro:pin:${DAY}:lua`)).toBe(true);
    expect(db.ttl.get(`raro:pin:${DAY}:lua`)).toBe(3 * 86_400);

    // Wikidata is reached later that day: a new version, but the day keeps its own
    fetchMock.mockResolvedValue(wikidataReply(40));
    expect(await refresh("lua")).toBe(true);
    const other = await instance();
    expect(await other.daySet(DAY, "lua")).toEqual(first);
    // The next day takes the new answers
    const next = await other.daySet(NEXT, "lua");
    expect(next.entries).toHaveLength(40);
    expect(next.entries[0]).toEqual(["Q1000", 10, "Lua 0", "Satélite Zero"]);
    expect(next.entries.at(-1)![1]).toBe(100);
  });

  it("count only earlier days' answers", async () => {
    const yesterday = addDays(DAY, -1);
    const { daySet, countHit } = await instance();
    const common = bundledData("pais").entries[0][0];
    const rare = bundledData("pais").entries.at(-1)![0];
    // Yesterday, everybody answered the rarest country; today, before the pin, the most common one
    for (let i = 0; i < 2000; i++) await countHit("pais", rare, yesterday);
    for (let i = 0; i < 2000; i++) await countHit("pais", common, DAY);
    const today = await daySet(DAY, "pais");
    const points = Object.fromEntries(today.entries.map((e) => [e[0], e[1] / 10]));
    // The answer everyone gave sank to the surface; the famous one nobody had given went deeper
    expect(points[rare]).toBe(1);
    expect(points[common]).toBeGreaterThan(5);
    // Answers given after the pin change nothing that day
    for (let i = 0; i < 2000; i++) await countHit("pais", common, DAY);
    expect(await (await instance()).daySet(DAY, "pais")).toEqual(today);
    // Counts keep no player: just the answer, per question and per day
    expect([...db.zsets.keys()].sort()).toEqual([`raro:hit:pais`, `raro:hit:pais:${DAY}`, `raro:hit:pais:${yesterday}`].sort());
  });

  it("fail loudly when the database does, rather than score against other answers", async () => {
    const { daySet } = await instance();
    db.down = true;
    await expect(daySet(DAY, "pais")).rejects.toThrow();
  });

  it("start again from the bundled answers if the database lost the current version", async () => {
    const { daySet } = await instance();
    await daySet(DAY, "lua");
    const { id } = (await db.get<{ id: string }>("raro:v:lua"))!;
    db.strings.delete(`raro:set:lua:${id}`);
    expect((await (await instance()).daySet(NEXT, "lua")).entries).toEqual(bundledData("lua").entries);
  });

  it("go to whoever pins first when two players arrive together", async () => {
    const [a, b] = [await instance(), await instance()];
    const [x, y] = await Promise.all([a.daySet(DAY, "orixa"), b.daySet(DAY, "orixa")]);
    expect(x).toEqual(y);
  });
});

describe("fetching from Wikidata", () => {
  it("fetches live before pinning on a cold question, and says who's asking", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const { daySet } = await instance();
    fetchMock.mockImplementation(async () => wikidataReply(30));
    const set = await daySet(DAY, "lua", (task) => tasks.push(task));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://query.wikidata.org/sparql");
    expect(init.headers["user-agent"]).toBe(USER_AGENT);
    expect(String(init.body)).toContain("wd%3AQ2537");
    expect(set.entries).toHaveLength(30);
    expect(set.version).toMatch(/^w/);
    expect((await db.get<{ fetched: boolean }>("raro:v:lua"))?.fetched).toBe(true);
    for (const t of tasks) await t();
  });

  it("falls back to the bundled snapshot if the cold Wikidata fetch fails", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const { daySet } = await instance();
    fetchMock.mockResolvedValueOnce(new Response("busy", { status: 503 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const set = await daySet(DAY, "lua", (task) => tasks.push(task));
    expect(set.entries).toEqual(bundledData("lua").entries);
    expect(set.version).toMatch(/^b/);
  });

  it("waits for an in-flight cold fetch instead of racing past with the bundled snapshot", async () => {
    const [a, b] = [await instance(), await instance()];
    let release!: () => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(wikidataReply(35));
        }),
    );
    const p1 = a.daySet(DAY, "lua", () => {});
    await new Promise((r) => setTimeout(r, 30));
    const p2 = b.daySet(DAY, "lua", () => {});
    await new Promise((r) => setTimeout(r, 30));
    release();
    const [s1, s2] = await Promise.all([p1, p2]);
    expect(s1).toEqual(s2);
    expect(s1.entries).toHaveLength(35);
    expect(s1.version).toMatch(/^w/);
  });

  it("refreshes an already-fetched stale version after the reply without blocking", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const { refresh } = await instance();
    fetchMock.mockResolvedValueOnce(wikidataReply(30));
    await refresh("lua");
    // Age the stored Wikidata version past REFRESH_MS (7 days)
    const meta = (await db.get<{ id: string; source: string; at: number; fetched: boolean; size: number }>("raro:v:lua"))!;
    await db.set("raro:v:lua", { ...meta, at: Date.now() - 8 * 86_400 * 1000 });

    fetchMock.mockImplementation(async () => wikidataReply(40));
    const set = await (await instance()).daySet(DAY, "lua", (task) => tasks.push(task));
    // Replied immediately with the existing 30-entry Wikidata version
    expect(set.entries).toHaveLength(30);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Deferred freshen updates Redis to the 40-entry version for future days
    for (const t of tasks) await t();
    expect((await db.get<{ size: number }>("raro:v:lua"))?.size).toBe(40);
  });

  it("warms tomorrow's questions once a day", async () => {
    const tasks: (() => Promise<unknown>)[] = [];
    const { daySet } = await instance();
    fetchMock.mockImplementation(async () => wikidataReply(30));
    await daySet(DAY, "pais", (task) => tasks.push(task));
    await daySet(DAY, "cores", (task) => tasks.push(task));
    for (const t of tasks) await t();
    const { questionsFor } = await import("@/lib/raro/schedule");
    const { CATEGORIES } = await import("@/lib/raro/questions");
    const tomorrow = questionsFor(NEXT)!;
    const wikidata = [...tomorrow.facil, ...tomorrow.dificil].filter((q) => CATEGORIES[q].source === "wikidata");
    expect(fetchMock).toHaveBeenCalledTimes(wikidata.length);
  });

  it("keeps the answers it has when Wikidata fails or sends too few, and waits before trying again", async () => {
    const { daySet, refresh } = await instance();
    await daySet(DAY, "lua");
    const before = await db.get<{ id: string }>("raro:v:lua");
    fetchMock.mockResolvedValueOnce(new Response("busy", { status: 503 }));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await refresh("lua")).toBe(false);
    fetchMock.mockResolvedValueOnce(wikidataReply(3));
    expect(await refresh("lua")).toBe(false);
    const after = await db.get<{ id: string; tried?: number }>("raro:v:lua");
    expect(after?.id).toBe(before?.id);
    expect(after?.tried).toBeGreaterThan(0);
    expect(db.strings.has("raro:lock:lua")).toBe(false);
  });

  it("lets an old version expire once replaced", async () => {
    const { daySet, refresh } = await instance();
    await daySet(DAY, "lua");
    const old = (await db.get<{ id: string }>("raro:v:lua"))!.id;
    fetchMock.mockResolvedValue(wikidataReply(30));
    await refresh("lua");
    expect(db.ttl.get(`raro:set:lua:${old}`)).toBe(3 * 86_400);
  });
});
