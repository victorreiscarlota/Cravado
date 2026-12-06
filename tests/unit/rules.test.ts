import { describe, expect, it } from "vitest";
import { DIFFICULTIES, ROUNDS } from "@/lib/config";
import { addDays, dailyRng } from "@/lib/daily";
import { GAMES, type GameSlug } from "@/lib/games";
import { RULES, scoreDaily, totalTenths } from "@/lib/rules";
import type { Difficulty } from "@/lib/config";
import type { CentroTarget } from "@/lib/rules/centro";
import type { ChegadaTarget } from "@/lib/rules/chegada";
import { ciede2000, deltaE, type CorTarget, type Hsl } from "@/lib/rules/cor";
import type { MedidaTarget } from "@/lib/rules/medida";
import { targetTimes, type RitmoTarget } from "@/lib/rules/ritmo";
import { MAX_HOLD, MIN_HOLD } from "@/lib/rules/tempo";
import { answerFor, answerInsideMargin, RARO_CONTEXT } from "../support/answers";

// A week across Raro's switch to its schedule (2026-12-07): both ways of drawing rounds
const WEEK = Array.from({ length: 7 }, (_, i) => addDays("2026-12-04", i));
const roundsFor = (slug: GameSlug, difficulty: (typeof DIFFICULTIES)[number]["id"], day: string) => {
  const rng = dailyRng(slug, difficulty, day);
  return Array.from({ length: ROUNDS }, (_, i) => RULES[slug].makeTarget(rng, difficulty, i, day));
};
/** A round's score, with Raro's answers for that day loaded first. */
const scoreRound = async (slug: GameSlug, day: string, target: unknown, answer: unknown, difficulty: Difficulty) => {
  const rules = RULES[slug];
  const context = rules.load ? await rules.load(target as never, day, RARO_CONTEXT) : undefined;
  return rules.score(target as never, answer as never, difficulty, context as never);
};

describe.each(GAMES.map((g) => g.slug))("%s", (slug) => {
  const rules = RULES[slug];

  describe.each(DIFFICULTIES.map((d) => d.id))("%s", (difficulty) => {
    it("rebuilds the same rounds for the same day, and different ones on other days", () => {
      for (const day of WEEK) expect(roundsFor(slug, difficulty, day)).toEqual(roundsFor(slug, difficulty, day));
      const distinct = new Set(WEEK.map((day) => JSON.stringify(roundsFor(slug, difficulty, day))));
      expect(distinct.size).toBe(WEEK.length);
    });

    it("gives 10 for the exact answer on every round of the week", async () => {
      for (const day of WEEK) {
        for (const target of roundsFor(slug, difficulty, day)) {
          const answer = rules.parse(answerFor(slug, target, 0), difficulty);
          expect(answer, `perfect answer refused on ${day}`).not.toBeNull();
          expect(await scoreRound(slug, day, target, answer, difficulty)).toBe(10);
        }
      }
    });

    it("gives 10 for a miss too small to notice (inside the game's margin)", async () => {
      for (const day of WEEK) {
        for (const target of roundsFor(slug, difficulty, day)) {
          const answer = rules.parse(answerInsideMargin(slug, target), difficulty);
          expect(answer).not.toBeNull();
          expect(await scoreRound(slug, day, target, answer, difficulty)).toBe(10);
        }
      }
    });

    it("never scores higher for a worse answer, and stays within 0–10", async () => {
      for (const day of WEEK) {
        for (const target of roundsFor(slug, difficulty, day)) {
          const tried: { miss: number; score: number }[] = [];
          for (let step = 1; step <= 6; step++) {
            const answer = rules.parse(answerFor(slug, target, step), difficulty);
            if (answer === null) break; // ran past what the game accepts
            const score = await scoreRound(slug, day, target, answer, difficulty);
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(10);
            // How far off the answer really is. For Cor that is the colour distance (ΔE),
            // which a step along a slider doesn't always grow; for the rest, the step itself.
            tried.push({ miss: slug === "cor" ? deltaE(target as CorTarget, answer as Hsl) : step, score });
          }
          tried.sort((a, b) => a.miss - b.miss);
          for (let i = 1; i < tried.length; i++) expect(tried[i].score).toBeLessThanOrEqual(tried[i - 1].score);
          expect(tried.at(-1)!.score, "a far-off answer should lose points").toBeLessThan(10);
        }
      }
    });

    it.each([WEEK[2], WEEK[4]])("scores a whole day (%s) like the browser does, round by round", async (day) => {
      const targets = roundsFor(slug, difficulty, day);
      const answers = targets.map((t, i) => answerFor(slug, t, i % 3));
      const scored = await scoreDaily(slug, difficulty, day, answers, RARO_CONTEXT);
      expect(scored).not.toBeNull();
      const expected = await Promise.all(
        targets.map((t, i) => scoreRound(slug, day, t, rules.parse(answers[i], difficulty), difficulty)),
      );
      expect(scored!.scores).toEqual(expected);
      expect(scored!.total).toBe(totalTenths(expected));
      // JSON round trip, as the answers travel to the server
      expect(await scoreDaily(slug, difficulty, day, JSON.parse(JSON.stringify(answers)), RARO_CONTEXT)).toEqual(scored);
    });

    it("refuses answer sets of the wrong shape", async () => {
      const day = WEEK[0];
      const answers = roundsFor(slug, difficulty, day).map((t) => answerFor(slug, t, 1));
      const score = (a: unknown) => scoreDaily(slug, difficulty, day, a, RARO_CONTEXT);
      expect(await score(answers.slice(0, ROUNDS - 1))).toBeNull();
      expect(await score([...answers, answers[0]])).toBeNull();
      expect(await score("answers")).toBeNull();
      expect(await score(null)).toBeNull();
      expect(await score({ 0: answers[0] })).toBeNull();
      for (const junk of [null, undefined, 7, "x", [], {}, { other: 1 }]) {
        expect(await score([...answers.slice(0, ROUNDS - 1), junk])).toBeNull();
      }
    });
  });
});

describe("answers out of range or of the wrong type are refused", () => {
  const refused: [GameSlug, unknown][] = [
    ["tom", { freq: 109 }],
    ["tom", { freq: 1101 }],
    ["tom", { freq: "440" }],
    ["tom", { freq: NaN }],
    ["tom", { freq: Infinity }],
    ["cor", { h: -1, s: 50, l: 50 }],
    ["cor", { h: 361, s: 50, l: 50 }],
    ["cor", { h: 10, s: 101, l: 50 }],
    ["cor", { h: 10, s: 50 }],
    ["angulo", { deg: -0.1 }],
    ["angulo", { deg: 360.1 }],
    ["quantos", { n: 0 }],
    ["quantos", { n: 6001 }],
    ["quantos", { n: 12.5 }],
    ["ritmo", { taps: [10, 200, 400, 600] }],
    ["ritmo", { taps: [0, 400, 200, 600] }],
    ["ritmo", { taps: [0, 200, 400] }],
    ["ritmo", { taps: [0, 200, 400, 40_000] }],
    ["ritmo", { taps: "0,200,400,600" }],
    ["tempo", { ms: MIN_HOLD - 1 }],
    ["tempo", { ms: MAX_HOLD + 1001 }],
    ["tempo", { ms: 1500.5 }],
    ["centro", { x: 99.5, y: 0 }],
    ["centro", { x: 0 }],
    ["medida", { len: 5.9 }],
    ["medida", { len: 180.1 }],
    ["chegada", { delta: -6001 }],
    ["chegada", { delta: 4001 }],
    ["chegada", { delta: "0" }],
  ];
  it.each(refused)("%s %j", (slug, raw) => {
    expect(RULES[slug].parse(raw, "facil")).toBeNull();
  });

  it("ritmo needs the right number of taps for the difficulty", () => {
    expect(RULES.ritmo.parse({ taps: [0, 200, 400, 600] }, "facil")).not.toBeNull();
    expect(RULES.ritmo.parse({ taps: [0, 200, 400, 600] }, "dificil")).toBeNull();
    expect(RULES.ritmo.parse({ taps: [0, 100, 200, 300, 400, 500] }, "dificil")).not.toBeNull();
  });

  it("parse keeps only the known fields", () => {
    expect(RULES.tom.parse({ freq: 440, score: 10 }, "facil")).toEqual({ freq: 440 });
    expect(RULES.chegada.parse({ delta: 0, total: 50 }, "facil")).toEqual({ delta: 0 });
  });
});

describe("Cor measures colour difference with CIEDE2000", () => {
  // Reference pairs from Sharma, Wu & Dalal (2005), the formula's published test data
  const pairs: [[number, number, number], [number, number, number], number][] = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, 0, 0], [50, -1, 2], 2.3669],
    [[50, 2.5, 0], [50, 3.2972, 0], 1.0],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
  ];
  it.each(pairs)("%j vs %j is %d", (a, b, expected) => {
    expect(ciede2000(a, b)).toBeCloseTo(expected, 4);
    expect(ciede2000(b, a)).toBeCloseTo(expected, 4);
  });

  it("is 0 for the same colour", () => {
    expect(deltaE({ h: 210, s: 70, l: 45 }, { h: 210, s: 70, l: 45 })).toBe(0);
  });
});

/**
 * The games should be equally fair: a careful player's usual miss (about what attentive
 * people manage on each task) is worth roughly the same in every game. Easy around 8 to 9.8,
 * hard around 7 to 8.7. A change that makes one game much harsher than the rest fails here.
 */
describe("a typical careful miss is worth about the same in every game", () => {
  const score = (slug: GameSlug, target: unknown, answer: unknown, d: Difficulty) =>
    RULES[slug].score(target as never, RULES[slug].parse(answer, d) as never, d);
  const ritmoEasy: RitmoTarget = { bpm: 90, steps: [0, 2, 3, 6], stepBeats: 0.5, notes: [] };
  const ritmoHard: RitmoTarget = { bpm: 100, steps: [0, 3, 5, 8, 11, 14], stepBeats: 0.25, notes: [] };
  const off = (t: RitmoTarget, ms: number, pinLast: boolean) =>
    targetTimes(t).map((x, i, all) => (i === 0 || (pinLast && i === all.length - 1) ? x : x + (i % 2 ? ms : -ms)));
  const circle: CentroTarget = { cx: 0, cy: 0, r: 60, start: 0, span: 240 };
  const line = { len: 100 } as MedidaTarget;
  const color = { h: 200, s: 60, l: 50, start: { h: 0, s: 0, l: 0 } };
  const cases: [GameSlug, Difficulty, unknown, unknown][] = [
    ["tom", "facil", { freq: 440, start: 200 }, { freq: 440 * 2 ** (70 / 1200) }],
    ["tom", "dificil", { freq: 440, start: 200 }, { freq: 440 * 2 ** (110 / 1200) }],
    ["cor", "facil", color, { h: 210, s: 60, l: 55 }],
    ["cor", "dificil", color, { h: 212, s: 66, l: 56 }],
    ["angulo", "facil", { deg: 37, shown: { x: 0, y: 0, scale: 0.6 } }, { deg: 41 }],
    ["angulo", "dificil", { deg: 37, shown: { x: 0, y: 0, scale: 0.6 } }, { deg: 44 }],
    ["quantos", "facil", { n: 50, dots: [] }, { n: 56 }],
    ["quantos", "dificil", { n: 200, dots: [] }, { n: 156 }],
    ["ritmo", "facil", ritmoEasy, { taps: off(ritmoEasy, 50, true) }],
    ["ritmo", "dificil", ritmoHard, { taps: off(ritmoHard, 70, false) }],
    ["tempo", "facil", { ms: 2000, freq: 220 }, { ms: 2160 }],
    ["tempo", "dificil", { ms: 4000, freq: 220 }, { ms: 4560 }],
    ["centro", "facil", circle, { x: 3, y: 0 }],
    ["centro", "dificil", circle, { x: 10.8, y: 0 }],
    ["medida", "facil", line, { len: 100 * Math.exp(0.05) }],
    ["medida", "dificil", line, { len: 100 * Math.exp(0.1) }],
    ["chegada", "facil", { visibleMs: 2000, hiddenMs: 1000, reverse: false } satisfies ChegadaTarget, { delta: 80 }],
    ["chegada", "dificil", { visibleMs: 1000, hiddenMs: 1500, reverse: false } satisfies ChegadaTarget, { delta: -150 }],
  ];
  it.each(cases)("%s %s", (slug, d, target, answer) => {
    const s = score(slug, target, answer, d);
    if (d === "facil") {
      expect(s).toBeGreaterThanOrEqual(8);
      expect(s).toBeLessThanOrEqual(9.8);
    } else {
      expect(s).toBeGreaterThanOrEqual(7);
      expect(s).toBeLessThanOrEqual(8.7);
    }
  });
});
