"use client";

import { useState, type CSSProperties } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import type { Difficulty } from "@/lib/config";
import { closeness, fmt0, fmt1 } from "@/lib/format";
import { ReadyPrompt, RoundResult, TimerBar } from "./ui";

interface Hsl {
  h: number;
  s: number;
  l: number;
}

interface CorTarget extends Hsl {
  start: Hsl;
}

const SHOW_MS: Record<Difficulty, number> = { facil: 4000, dificil: 2000 };

const impl: GameImpl<CorTarget> = {
  makeTarget(rng, difficulty) {
    const h = rng() * 360;
    const s = 40 + rng() * 50;
    const l = 35 + rng() * 35;
    const startS = 25 + rng() * 60;
    return {
      h,
      s,
      l,
      // Sliders start somewhere clearly different from the answer.
      // Easy mode locks saturation to the right value, leaving two controls.
      start: { h: (h + 90 + rng() * 180) % 360, s: difficulty === "facil" ? s : startS, l: 28 + rng() * 48 },
    };
  },
  Round: CorRound,
};

export function CorGame() {
  return <GameShell slug="cor" impl={impl} />;
}

const css = ({ h, s, l }: Hsl) => `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;

// HSL → sRGB → CIELAB, then CIE76 ΔE: a simple, perceptual-enough color distance.
function hslToRgb({ h, s, l }: Hsl): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function toLab(color: Hsl): [number, number, number] {
  const [r, g, b] = hslToRgb(color).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

function deltaE(a: Hsl, b: Hsl) {
  const [l1, a1, b1] = toLab(a);
  const [l2, a2, b2] = toLab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

type Phase = "ready" | "show" | "mask" | "mix" | "result";

function CorRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<CorTarget>) {
  const showMs = SHOW_MS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [color, setColor] = useState<Hsl>(target.start);
  const [touched, setTouched] = useState(false);

  useAfter(phase === "show", showMs, () => setPhase("mask"));
  useAfter(phase === "mask", 450, () => setPhase("mix"));

  const dE = deltaE(target, color);
  const score = closeness(dE, 18);

  function set(part: Partial<Hsl>) {
    setColor((c) => ({ ...c, ...part }));
    setTouched(true);
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt text={`A cor fica na tela por ${showMs / 1000} segundos`} action="Ver a cor" onGo={() => setPhase("show")} />
    );
  }

  if (phase === "show" || phase === "mask") {
    return (
      <div className="memorize">
        <div className="swatch-big" style={{ background: phase === "show" ? css(target) : "var(--line)" }} />
        {phase === "show" ? <TimerBar ms={showMs} /> : <div className="timer-bar ruler" />}
      </div>
    );
  }

  if (phase === "result") {
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Diferença (ΔE)", value: fmt1(dE) },
          { label: "Original", value: `${fmt0(target.h)}° · ${fmt0(target.s)}% · ${fmt0(target.l)}%` },
          { label: "Você", value: `${fmt0(color.h)}° · ${fmt0(color.s)}% · ${fmt0(color.l)}%` },
        ]}
      >
        <div className="swatch-pair">
          <figure>
            <div className="swatch-half" style={{ background: css(target) }} />
            <figcaption className="small muted">Original</figcaption>
          </figure>
          <figure>
            <div className="swatch-half" style={{ background: css(color) }} />
            <figcaption className="small muted">Você</figcaption>
          </figure>
        </div>
      </RoundResult>
    );
  }

  const { h, s, l } = color;
  const hueStops = [0, 60, 120, 180, 240, 300, 360].map((d) => css({ h: d, s, l })).join(", ");

  return (
    <div className="mix">
      <div className="swatch-big" style={{ background: css(color) }} />
      <div className="sliders">
        <ColorSlider
          label="Matiz"
          value={h}
          max={360}
          track={`linear-gradient(to right, ${hueStops})`}
          onChange={(v) => set({ h: v })}
        />
        {difficulty === "dificil" && (
          <ColorSlider
            label="Saturação"
            value={s}
            max={100}
            track={`linear-gradient(to right, ${css({ h, s: 0, l })}, ${css({ h, s: 100, l })})`}
            onChange={(v) => set({ s: v })}
          />
        )}
        <ColorSlider
          label="Luz"
          value={l}
          max={100}
          track={`linear-gradient(to right, ${css({ h, s, l: 0 })}, ${css({ h, s, l: 50 })}, ${css({ h, s, l: 100 })})`}
          onChange={(v) => set({ l: v })}
        />
      </div>
      <div className="actions">
        <button
          type="button"
          className="btn btn-game"
          disabled={!touched}
          onClick={() => {
            onSubmit(score);
            setPhase("result");
          }}
        >
          Confirmar
        </button>
      </div>
    </div>
  );
}

function ColorSlider({
  label,
  value,
  max,
  track,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  track: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="color-slider">
      <span className="small">{label}</span>
      <input
        type="range"
        min={0}
        max={max}
        step={0.5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--track": track } as CSSProperties}
      />
    </label>
  );
}
