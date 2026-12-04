import { describe, expect, it } from "vitest";
import { DIFFICULTIES, ROUNDS } from "@/lib/config";
import { addDays, dailyRng } from "@/lib/daily";
import { GAMES, type GameSlug } from "@/lib/games";
import { RULES, scoreDaily, totalTenths } from "@/lib/rules";
import { deltaE, type CorTarget, type Hsl } from "@/lib/rules/cor";
import { MAX_HOLD, MIN_HOLD } from "@/lib/rules/tempo";
import { answerFor } from "../support/answers";

const WEEK = Array.from({ length: 7 }, (_, i) => addDays("2026-12-01", i));
const roundsFor = (slug: GameSlug, difficulty: (typeof DIFFICULTIES)[number]["id"], day: string) => {
  const rng = dailyRng(slug, difficulty, day);
  return Array.from({ length: ROUNDS }, (_, i) => RULES[slug].makeTarget(rng, difficulty, i));
};

describe.each(GAMES.map((g) => g.slug))("%s", (slug) => {
  const rules = RULES[slug];

  describe.each(DIFFICULTIES.map((d) => d.id))("%s", (difficulty) => {
    it("rebuilds the same rounds for the same day, and different ones on other days", () => {
      for (const day of WEEK) expect(roundsFor(slug, difficulty, day)).toEqual(roundsFor(slug, difficulty, day));
      const distinct = new Set(WEEK.map((day) => JSON.stringify(roundsFor(slug, difficulty, day))));
      expect(distinct.size).toBe(WEEK.length);
    });

    it("gives 10 for the exact answer on every round of the week", () => {
      for (const day of WEEK) {
        for (const target of roundsFor(slug, difficulty, day)) {
          const answer = rules.parse(answerFor(slug, target, 0), difficulty);
          expect(answer, `perfect answer refused on ${day}`).not.toBeNull();
          expect(rules.score(target as never, answer as never, difficulty)).toBe(10);
        }
      }
    });

    it("never scores higher for a worse answer, and stays within 0–10", () => {
      for (const day of WEEK) {
        for (const target of roundsFor(slug, difficulty, day)) {
          const tried: { miss: number; score: number }[] = [];
          for (let step = 1; step <= 6; step++) {
            const answer = rules.parse(answerFor(slug, target, step), difficulty);
            if (answer === null) break; // ran past what the game accepts
            const score = rules.score(target as never, answer as never, difficulty);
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

    it("scores a whole day like the browser does, round by round", () => {
      const day = WEEK[2];
      const targets = roundsFor(slug, difficulty, day);
      const answers = targets.map((t, i) => answerFor(slug, t, i % 3));
      const scored = scoreDaily(slug, difficulty, day, answers);
      expect(scored).not.toBeNull();
      const expected = targets.map((t, i) =>
        rules.score(t as never, rules.parse(answers[i], difficulty) as never, difficulty),
      );
      expect(scored!.scores).toEqual(expected);
      expect(scored!.total).toBe(totalTenths(expected));
      // JSON round trip, as the answers travel to the server
      expect(scoreDaily(slug, difficulty, day, JSON.parse(JSON.stringify(answers)))).toEqual(scored);
    });

    it("refuses answer sets of the wrong shape", () => {
      const day = WEEK[0];
      const answers = roundsFor(slug, difficulty, day).map((t) => answerFor(slug, t, 1));
      expect(scoreDaily(slug, difficulty, day, answers.slice(0, ROUNDS - 1))).toBeNull();
      expect(scoreDaily(slug, difficulty, day, [...answers, answers[0]])).toBeNull();
      expect(scoreDaily(slug, difficulty, day, "answers")).toBeNull();
      expect(scoreDaily(slug, difficulty, day, null)).toBeNull();
      expect(scoreDaily(slug, difficulty, day, { 0: answers[0] })).toBeNull();
      for (const junk of [null, undefined, 7, "x", [], {}, { other: 1 }]) {
        expect(scoreDaily(slug, difficulty, day, [...answers.slice(0, ROUNDS - 1), junk])).toBeNull();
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
