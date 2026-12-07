// Answers for each game built from the round's own target: a perfect one, and ones that
// miss by a growing amount (step 1 is a little off, step 4 is far off).

import type { GameSlug } from "@/lib/games";
import { CENTRO_GRACE, type CentroTarget } from "@/lib/rules/centro";
import type { CorTarget } from "@/lib/rules/cor";
import { ANGULO_GRACE, type AnguloTarget } from "@/lib/rules/angulo";
import { CHEGADA_GRACE, type ChegadaTarget } from "@/lib/rules/chegada";
import { medidaGrace, type MedidaTarget } from "@/lib/rules/medida";
import { QUANTOS_GRACE, type QuantosTarget } from "@/lib/rules/quantos";
import { bundledSet, legacyData } from "@/lib/raro/bundled";
import { SCHEDULE_FROM } from "@/lib/raro/schedule";
import type { ScoreContext } from "@/lib/rules";
import { buildSet, type RaroTarget } from "@/lib/rules/raro";
import { RITMO_GRACE, targetTimes, type RitmoTarget } from "@/lib/rules/ritmo";
import { TEMPO_GRACE, type TempoTarget } from "@/lib/rules/tempo";
import { TOM_GRACE, type TomTarget } from "@/lib/rules/tom";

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
    case "raro": {
      // The rarest answer, then ones further and further towards the common end (of the
      // bundled answers: tests score against those, see RARO_CONTEXT)
      const { entries } = bundledSet((target as RaroTarget).category);
      const last = entries.length - 1;
      return { text: entries[Math.max(0, last - Math.round((step * last) / 6))].name };
    }
  }
}

/** An answer off by a little less than the game's "counts as exact" margin. */
export function answerInsideMargin(slug: GameSlug, target: unknown): unknown {
  const inside = 0.9;
  switch (slug) {
    case "tom": {
      const t = target as TomTarget;
      return { freq: t.freq * Math.pow(2, (TOM_GRACE * inside) / 1200) };
    }
    case "cor": {
      // A third of a lightness step: well under one ΔE
      const t = target as CorTarget;
      return { h: t.h, s: t.s, l: t.l + 0.3 };
    }
    case "angulo": {
      const t = target as AnguloTarget;
      return { deg: (t.deg + ANGULO_GRACE * inside) % 360 };
    }
    case "quantos": {
      const t = target as QuantosTarget;
      return { n: Math.floor(t.n * Math.exp(QUANTOS_GRACE * inside)) };
    }
    case "ritmo": {
      const t = target as RitmoTarget;
      return { taps: targetTimes(t).map((ms, i) => (i === 0 ? 0 : ms + RITMO_GRACE * inside)) };
    }
    case "tempo": {
      const t = target as TempoTarget;
      return { ms: Math.floor(t.ms * (1 + (TEMPO_GRACE * inside) / 100)) };
    }
    case "centro": {
      const t = target as CentroTarget;
      return { x: t.cx + CENTRO_GRACE * inside, y: t.cy };
    }
    case "medida": {
      const t = target as MedidaTarget;
      return { len: t.len * Math.exp((medidaGrace(t.len) * inside) / 100) };
    }
    case "chegada": {
      const t = target as ChegadaTarget;
      return { delta: ((CHEGADA_GRACE * inside) / 100) * Math.max(t.hiddenMs, 1000) };
    }
    case "raro": {
      // The rarest answer typed in capitals with no accents: spelling never costs points
      const { entries } = bundledSet((target as RaroTarget).category);
      return { text: entries.at(-1)!.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() };
    }
  }
}

/**
 * Raro's answers in tests: the bundled ones, as the server uses where there is no database.
 * Days before the schedule read them as they were read then.
 */
export const RARO_CONTEXT: ScoreContext = {
  raroSet: async (category, day) => (day < SCHEDULE_FROM && legacyData(category) ? buildSet(legacyData(category)!) : bundledSet(category)),
};
