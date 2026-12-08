import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ROUNDS } from "@/lib/config";
import { dailyRng } from "@/lib/daily";
import { bundledData } from "@/lib/raro/bundled";
import { RULES, scoreDaily } from "@/lib/rules";
import { answerFor, RARO_CONTEXT } from "../support/answers";

// Sign-in, the rate limiter and the database are stand-ins; the scoring is the real one.
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  limit: vi.fn(),
  redis: vi.fn(),
  recordDaily: vi.fn(),
  recordCatedraDaily: vi.fn(),
  daySet: vi.fn(),
}));
vi.mock("@/lib/raro/source", () => ({ daySet: mocks.daySet }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@upstash/ratelimit", () => ({
  Ratelimit: class {
    static slidingWindow() {
      return {};
    }
    limit = mocks.limit;
  },
}));
vi.mock("@/lib/ranking", () => ({ redis: mocks.redis, recordDaily: mocks.recordDaily }));
vi.mock("@/lib/catedras", () => ({ recordCatedraDaily: mocks.recordCatedraDaily }));

let POST: (req: Request) => Promise<Response>;
beforeAll(async () => {
  // Accounts on, as in production
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_unit";
  ({ POST } = await import("@/app/api/ranking/submit/route"));
});

const NOON_DEC_3 = new Date("2026-12-03T15:00:00Z"); // 12:00 in Brasília
beforeEach(() => {
  vi.useFakeTimers({ now: NOON_DEC_3, toFake: ["Date"] });
  mocks.auth.mockResolvedValue({ userId: "user_1" });
  mocks.limit.mockResolvedValue({ success: true });
  mocks.redis.mockReturnValue({});
  mocks.recordDaily.mockImplementation(async (_db, _u, _s, _d, _day, total: number) => ({ added: true, total }));
  mocks.recordCatedraDaily.mockResolvedValue(undefined);
  mocks.daySet.mockImplementation(async (_day: string, q: string) => bundledData(q));
});
afterEach(() => vi.useRealTimers());

const answersFor = (day: string, step = 1) => {
  const rng = dailyRng("medida", "facil", day);
  return Array.from({ length: ROUNDS }, (_, i) => answerFor("medida", RULES.medida.makeTarget(rng, "facil", i, day), step));
};
const send = (body: unknown) =>
  POST(new Request("http://x/api/ranking/submit", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/ranking/submit", () => {
  it("records the total the server worked out from the answers", async () => {
    const answers = answersFor("2026-12-03");
    const res = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers });
    expect(res.status).toBe(200);
    const expected = (await scoreDaily("medida", "facil", "2026-12-03", answers))!.total;
    expect(mocks.recordDaily).toHaveBeenCalledWith({}, "user_1", "medida", "facil", "2026-12-03", expected);
    expect(await res.json()).toEqual({ added: true, total: expected });
  });

  it("ignores any score the browser claims", async () => {
    const answers = answersFor("2026-12-03", 4); // well off
    await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers, total: 500, scores: [10, 10, 10, 10, 10] });
    const recorded = mocks.recordDaily.mock.calls[0][5];
    expect(recorded).toBe((await scoreDaily("medida", "facil", "2026-12-03", answers))!.total);
    expect(recorded).toBeLessThan(500);
  });

  it("reports an entry that was already there", async () => {
    mocks.recordDaily.mockResolvedValueOnce({ added: false, total: 431 });
    const res = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers: answersFor("2026-12-03") });
    expect(await res.json()).toEqual({ added: false, total: 431 });
  });

  it("refuses signed-out players", async () => {
    mocks.auth.mockResolvedValue({ userId: null });
    const res = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers: answersFor("2026-12-03") });
    expect(res.status).toBe(401);
    expect(mocks.recordDaily).not.toHaveBeenCalled();
  });

  it("is unavailable without a database", async () => {
    mocks.redis.mockReturnValue(null);
    expect((await send({})).status).toBe(503);
  });

  it("slows down a player sending too often", async () => {
    mocks.limit.mockResolvedValue({ success: false });
    const res = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers: answersFor("2026-12-03") });
    expect(res.status).toBe(429);
    expect(mocks.recordDaily).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", "{oops"],
    ["no body fields", {}],
    ["an unknown game", { slug: "xadrez", difficulty: "facil", day: "2026-12-03", answers: [] }],
    ["an unknown difficulty", { slug: "medida", difficulty: "extremo", day: "2026-12-03", answers: [] }],
    ["a day that isn't text", { slug: "medida", difficulty: "facil", day: 20261203, answers: [] }],
    ["too few answers", { slug: "medida", difficulty: "facil", day: "2026-12-03", answers: [{ len: 50 }] }],
    ["impossible answers", { slug: "medida", difficulty: "facil", day: "2026-12-03", answers: Array(5).fill({ len: 9999 }) }],
  ])("refuses %s", async (_label, body) => {
    const res = await send(body);
    expect(res.status).toBe(400);
    expect(mocks.recordDaily).not.toHaveBeenCalled();
  });

  it.each([
    ["two days ago", "2026-12-01"],
    ["yesterday, past the grace hour", "2026-12-02"],
    ["tomorrow", "2026-12-04"],
  ])("refuses a challenge from %s", async (_label, day) => {
    const res = await send({ slug: "medida", difficulty: "facil", day, answers: answersFor(day) });
    expect(res.status).toBe(410);
    expect(mocks.recordDaily).not.toHaveBeenCalled();
  });

  it("accepts yesterday's challenge in the first hour after midnight", async () => {
    vi.setSystemTime(new Date("2026-12-04T03:30:00Z")); // 00:30 in Brasília
    const res = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers: answersFor("2026-12-03") });
    expect(res.status).toBe(200);
    vi.setSystemTime(new Date("2026-12-04T04:30:00Z")); // 01:30
    const late = await send({ slug: "medida", difficulty: "facil", day: "2026-12-03", answers: answersFor("2026-12-03") });
    expect(late.status).toBe(410);
  });

  it("scores Raro against the answers pinned for that day", async () => {
    vi.setSystemTime(new Date("2026-12-08T15:00:00Z"));
    const rng = dailyRng("raro", "facil", "2026-12-08");
    const targets = Array.from({ length: ROUNDS }, (_, i) => RULES.raro.makeTarget(rng, "facil", i, "2026-12-08"));
    const answers = targets.map((t, i) => answerFor("raro", t, i));
    const res = await send({ slug: "raro", difficulty: "facil", day: "2026-12-08", answers });
    expect(res.status).toBe(200);
    for (const t of targets) expect(mocks.daySet).toHaveBeenCalledWith("2026-12-08", (t as { category: string }).category);
    const expected = (await scoreDaily("raro", "facil", "2026-12-08", answers, RARO_CONTEXT))!.total;
    expect(mocks.recordDaily).toHaveBeenCalledWith({}, "user_1", "raro", "facil", "2026-12-08", expected);
  });

  it("is unavailable, to be sent again later, when Raro's answers can't be loaded", async () => {
    vi.setSystemTime(new Date("2026-12-08T15:00:00Z"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.daySet.mockRejectedValue(new Error("database down"));
    const answers = Array.from({ length: ROUNDS }, () => ({ text: "Brasil" }));
    const res = await send({ slug: "raro", difficulty: "facil", day: "2026-12-08", answers });
    expect(res.status).toBe(503);
    expect(mocks.recordDaily).not.toHaveBeenCalled();
  });
});
