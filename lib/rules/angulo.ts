import type { Difficulty } from "@/lib/config";
import { closeness } from "@/lib/format";
import { field, num, type Rules } from "./types";

export interface Shown {
  x: number;
  y: number;
  scale: number;
}

export interface AnguloTarget {
  deg: number;
  /** Where the pointer is shown: a smaller dial moved off centre, in fractions of the dial's width. */
  shown: Shown;
}

/** Where the player pointed the hand, in degrees clockwise from straight up. */
export interface AnguloAnswer {
  deg: number;
}

export const ANGULO_PARAMS: Record<Difficulty, { showMs: number; half: number; avoid: number }> = {
  facil: { showMs: 2000, half: 10, avoid: 0 },
  dificil: { showMs: 900, half: 11, avoid: 8 },
};
/** A degree either way is within the width of the hand itself: it counts as exact. */
export const ANGULO_GRACE = 1;

/** Signed shortest difference a → b in degrees, in (-180, 180]. */
export const angleDiff = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

export const anguloRules: Rules<AnguloTarget, AnguloAnswer> = {
  makeTarget(rng, difficulty) {
    // Hard mode skips the easy ones: anything near the vertical, the horizontal or a diagonal.
    const { avoid } = ANGULO_PARAMS[difficulty];
    let deg = rng() * 360;
    while (deg % 45 < avoid || deg % 45 > 45 - avoid) deg = rng() * 360;
    // Shown smaller and off centre, so the answer can't be a remembered spot on the screen.
    // The shrunken dial always stays inside the space of the full one.
    const scale = 0.55 + rng() * 0.1;
    const reach = (0.5 - scale / 2) * (0.6 + rng() * 0.4);
    const turn = rng() * Math.PI * 2;
    const shown = { x: Math.cos(turn) * reach, y: Math.sin(turn) * reach, scale };
    return { deg, shown };
  },
  score: (target, answer, difficulty) =>
    closeness(angleDiff(target.deg, answer.deg), ANGULO_PARAMS[difficulty].half, ANGULO_GRACE),
  parse(raw) {
    const deg = num(field(raw, "deg"), 0, 360);
    return deg === null ? null : { deg };
  },
};
