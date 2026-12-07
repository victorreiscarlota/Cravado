// Which questions Raro asks each day. Client-safe and deterministic: the browser and the
// ranking's server work out the same days from the date alone.
//
// Every day asks ten questions, five in Fácil and five in Difícil, never the same one in
// both. The questions go round in cycles: one that has been asked fewer times always goes
// first, so none comes back until every other has had its turn, and each cycle is in a
// new order (a hash of the question and the cycle). A question also rests for a few days
// after it's asked, so the end of one cycle and the start of the next never repeat one
// from the day before, and two of a family (the "Um país de …" questions) never share a day.
//
// Days are planned in order from SCHEDULE_FROM, so each depends on the ones before it.
// That is why questions are never removed (they get `until`) and new ones get `since`:
// the days already played keep their questions.

import { ROUNDS, type Difficulty } from "@/lib/config";
import { addDays, daysBetween, hash32 } from "@/lib/daily";
import { CATEGORIES, type CategoryId, type Question } from "./questions";

/** The first day planned here. Days before it drew their questions the old way (lib/rules/raro.ts). */
export const SCHEDULE_FROM = "2026-12-07";

const PER_DAY = ROUNDS * 2;

export type DayQuestions = Record<Difficulty, CategoryId[]>;

export function makeSchedule(questions: Record<string, Question>, from: string) {
  // Sorted, so the plan never depends on the order the questions are written in
  const ids = Object.keys(questions).sort();
  const asked = new Map<string, number>();
  const lastDay = new Map<string, number>();
  const days: CategoryId[][] = [];

  function planDay(d: number) {
    const date = addDays(from, d);
    const open = ids.filter((id) => {
      const q = questions[id];
      return (!q.since || q.since <= date) && (!q.until || q.until >= date);
    });
    // About half a cycle of rest: long enough that a question never returns soon after the
    // cycle turns, short enough to always leave plenty to choose from
    const rest = Math.max(1, Math.floor(open.length / PER_DAY / 2));
    const times = (id: string) => asked.get(id) ?? 0;
    const order = open
      .map((id) => ({ id, times: times(id), mix: hash32(`raro/${id}/${times(id)}`) }))
      .sort((a, b) => a.times - b.times || a.mix - b.mix || (a.id < b.id ? -1 : 1))
      .map((o) => o.id);

    const picked: CategoryId[] = [];
    const families = new Set<string>();
    // Every rule first; if that can't fill the day (never, with this many questions), give
    // up the family rule, then the rest, and last of all only refuse yesterday's
    for (let pass = 0; pass < 3 && picked.length < PER_DAY; pass++) {
      for (const id of order) {
        if (picked.length === PER_DAY) break;
        if (picked.includes(id)) continue;
        const since = d - (lastDay.get(id) ?? -Infinity);
        if (pass < 2 ? since <= rest : since <= 1) continue;
        const family = questions[id].family;
        if (pass === 0 && family && families.has(family)) continue;
        picked.push(id);
        if (family) families.add(family);
      }
    }
    for (const id of picked) {
      asked.set(id, times(id) + 1);
      lastDay.set(id, d);
    }
    days.push(picked);
  }

  /** The day's questions, or null for a day before the schedule. */
  return (day: string): DayQuestions | null => {
    const d = daysBetween(from, day);
    if (d < 0) return null;
    while (days.length <= d) planDay(days.length);
    // Alternate, so both difficulties get a mix of the longest-waiting questions
    const all = days[d];
    return { facil: all.filter((_, i) => i % 2 === 0), dificil: all.filter((_, i) => i % 2 === 1) };
  };
}

/** The live schedule, planned as far as it has been asked for (kept in memory). */
export const questionsFor = makeSchedule(CATEGORIES, SCHEDULE_FROM);
