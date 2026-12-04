import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface Point {
  x: number;
  y: number;
}

export interface CentroTarget {
  cx: number;
  cy: number;
  r: number;
  /** Where the arc starts, in degrees clockwise from straight up. */
  start: number;
  /** How much of the circle is drawn, in degrees. */
  span: number;
}

/** Where the player put the mark, on the -100…100 plane. */
export type CentroAnswer = Point;

export const CENTRO_PARAMS: Record<Difficulty, { span: [number, number]; showMs: number | null; half: number }> = {
  facil: { span: [200, 270], showMs: null, half: 12 },
  dificil: { span: [70, 115], showMs: 2000, half: 28 },
};
/** A plane unit and a half, about the size of the mark itself: a miss this small counts as exact. */
export const CENTRO_GRACE = 1.5;

/** The plane runs from -100 to 100; the arc stays inside ±LIMIT and the centre inside ±CENTER_LIMIT. */
const LIMIT = 90;
const CENTER_LIMIT = 84;
/** The mark can go anywhere on the plane, short of its very edge. */
export const MARK_LIMIT = 99;

export const at = (cx: number, cy: number, r: number, deg: number): Point => {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.sin(rad) * r, y: cy - Math.cos(rad) * r };
};

function arcFits(t: CentroTarget) {
  if (Math.abs(t.cx) > CENTER_LIMIT || Math.abs(t.cy) > CENTER_LIMIT) return false;
  for (let d = 0; d <= t.span; d += 5) {
    const p = at(t.cx, t.cy, t.r, t.start + d);
    if (Math.abs(p.x) > LIMIT || Math.abs(p.y) > LIMIT) return false;
  }
  return true;
}

function pick(rng: Rng, [lo, hi]: [number, number]) {
  return lo + rng() * (hi - lo);
}

/** How far the mark is from the true centre, as a percentage of the radius. */
export const centroError = (target: CentroTarget, answer: Point) =>
  (Math.hypot(answer.x - target.cx, answer.y - target.cy) / target.r) * 100;

export const centroRules: Rules<CentroTarget, CentroAnswer> = {
  makeTarget(rng, difficulty) {
    const span = pick(rng, CENTRO_PARAMS[difficulty].span);
    // Try circles of any size and place until the arc fits on the plane. Always the same draws for a seed.
    for (let i = 0; i < 400; i++) {
      const t = {
        r: pick(rng, [42, 88]),
        start: rng() * 360,
        span,
        cx: pick(rng, [-CENTER_LIMIT, CENTER_LIMIT]),
        cy: pick(rng, [-CENTER_LIMIT, CENTER_LIMIT]),
      };
      if (arcFits(t)) return t;
    }
    return { cx: 0, cy: 0, r: 60, start: rng() * 360, span };
  },
  // The margin is in plane units, so it is the same size on screen for small and big circles
  score: (target, answer, difficulty) =>
    closeness(centroError(target, answer), CENTRO_PARAMS[difficulty].half, (CENTRO_GRACE / target.r) * 100),
  parse(raw) {
    const x = num(field(raw, "x"), -MARK_LIMIT, MARK_LIMIT);
    const y = num(field(raw, "y"), -MARK_LIMIT, MARK_LIMIT);
    return x === null || y === null ? null : { x, y };
  },
};
