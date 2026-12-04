// Answers for each game built from the round's own target: a perfect one, and ones that
// miss by a growing amount (step 1 is a little off, step 4 is far off).

import type { GameSlug } from "@/lib/games";
import type { CentroTarget } from "@/lib/rules/centro";
import type { CorTarget } from "@/lib/rules/cor";
import type { AnguloTarget } from "@/lib/rules/angulo";
import type { ChegadaTarget } from "@/lib/rules/chegada";
import type { MedidaTarget } from "@/lib/rules/medida";
import type { QuantosTarget } from "@/lib/rules/quantos";
import { targetTimes, type RitmoTarget } from "@/lib/rules/ritmo";
import type { TempoTarget } from "@/lib/rules/tempo";
import type { TomTarget } from "@/lib/rules/tom";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** An answer `step` steps away from perfect (0 = perfect). */
export function answerFor(slug: GameSlug, target: unknown, step: number): unknown {
  switch (slug) {
    case "tom": {
      const t = target as TomTarget;
      return { freq: clamp(t.freq * Math.pow(2, (step * 40) / 1200), 110, 1100) };
    }
    case "cor": {
      // Lightness only, away from the target: turning the hue far enough can bring a colour
      // back towards one that looks alike, so hue steps aren't steadily worse.
      const t = target as CorTarget;
      return { h: t.h, s: t.s, l: clamp(t.l + (t.l < 50 ? 1 : -1) * step * 5, 0, 100) };
    }
    case "angulo": {
      const t = target as AnguloTarget;
      return { deg: (t.deg + step * 6) % 360 };
    }
    case "quantos": {
      const t = target as QuantosTarget;
      return { n: Math.max(1, Math.round(t.n * (1 + step * 0.15))) };
    }
    case "ritmo": {
      const t = target as RitmoTarget;
      // Every note after the first lands late by a growing amount, and the gaps grow unevenly
      return { taps: targetTimes(t).map((ms, i) => (i === 0 ? 0 : ms + step * 35 * i)) };
    }
    case "tempo": {
      const t = target as TempoTarget;
      return { ms: Math.round(t.ms * (1 + step * 0.08)) };
    }
    case "centro": {
      const t = target as CentroTarget;
      return { x: clamp(t.cx + step * 6, -99, 99), y: t.cy };
    }
    case "medida": {
      const t = target as MedidaTarget;
      return { len: clamp(t.len * (1 + step * 0.06), 6, 180) };
    }
    case "chegada": {
      const t = target as ChegadaTarget;
      return { delta: step * 0.08 * Math.max(t.hiddenMs, 1000) };
    }
  }
}
