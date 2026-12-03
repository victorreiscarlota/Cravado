"use client";

import { useState, type CSSProperties } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { fmt0, fmt1 } from "@/lib/format";
import { corRules, deltaE, SHOW_MS, type CorAnswer, type CorTarget, type Hsl } from "@/lib/rules/cor";
import { ReadyPrompt, RoundResult, TimerBar } from "./ui";

const impl: GameImpl<CorTarget, CorAnswer> = {
  makeTarget: corRules.makeTarget,
  Round: CorRound,
};

export function CorGame() {
  return <GameShell slug="cor" impl={impl} />;
}

const css = ({ h, s, l }: Hsl) => `hsl(${h.toFixed(1)} ${s.toFixed(1)}% ${l.toFixed(1)}%)`;

type Phase = "ready" | "show" | "mask" | "mix" | "result";

function CorRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<CorTarget, CorAnswer>) {
  const showMs = SHOW_MS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [color, setColor] = useState<Hsl>(target.start);
  const [touched, setTouched] = useState(false);

  useAfter(phase === "show", showMs, () => setPhase("mask"));
  useAfter(phase === "mask", 450, () => setPhase("mix"));

  const dE = deltaE(target, color);
  const score = corRules.score(target, color, difficulty);

  function set(part: Partial<Hsl>) {
    setColor((c) => ({ ...c, ...part }));
    setTouched(true);
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt text={`${showMs / 1000} segundos para olhar`} action="Ver a cor" onGo={() => setPhase("show")} />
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
            onSubmit(score, color);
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
