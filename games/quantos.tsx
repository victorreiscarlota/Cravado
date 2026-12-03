"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { clamp, fmt0, signed } from "@/lib/format";
import { INPUT_MAX, QUANTOS_PARAMS, quantosRules, TYPED_MAX, type QuantosAnswer, type QuantosTarget } from "@/lib/rules/quantos";
import { ReadyPrompt, RoundResult, TimerBar } from "./ui";

const PARAMS = QUANTOS_PARAMS;

const impl: GameImpl<QuantosTarget, QuantosAnswer> = {
  makeTarget: quantosRules.makeTarget,
  Round: QuantosRound,
};

export function QuantosGame() {
  return <GameShell slug="quantos" impl={impl} />;
}

// Log scale for the slider: small numbers get as much room as big ones.
const toPos = (v: number) => Math.log(v) / Math.log(INPUT_MAX);
const fromPos = (p: number) => Math.max(1, Math.round(Math.pow(INPUT_MAX, p)));

type Phase = "ready" | "show" | "mask" | "guess" | "result";

function QuantosRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<QuantosTarget, QuantosAnswer>) {
  const { showMs } = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [text, setText] = useState("");

  useAfter(phase === "show", showMs, () => setPhase("mask"));
  useAfter(phase === "mask", 400, () => setPhase("guess"));

  const value = clamp(Math.round(Number(text) || 0), 0, TYPED_MAX);
  const valid = value >= 1;
  const score = valid ? quantosRules.score(target, { n: value }, difficulty) : 0;

  function step(delta: number) {
    setText(String(clamp((valid ? value : 50) + delta, 1, INPUT_MAX)));
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt
        text={showMs > 1000 ? "Quase 2 segundos" : "Menos de 1 segundo"}
        action="Mostrar"
        onGo={() => setPhase("show")}
      />
    );
  }

  if (phase === "show" || phase === "mask") {
    return (
      <div className="memorize">
        <Field dots={phase === "show" ? target.dots : []} />
        {phase === "show" ? <TimerBar ms={showMs} /> : <div className="timer-bar ruler" />}
      </div>
    );
  }

  if (phase === "result") {
    const pct = (value / target.n - 1) * 100;
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Eram", value: fmt0(target.n) },
          { label: "Você disse", value: fmt0(value) },
          { label: "Erro", value: `${signed(pct)}%` },
        ]}
      >
        <Field dots={target.dots} small />
      </RoundResult>
    );
  }

  return (
    <form
      className="count"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSubmit(score, { n: value });
        setPhase("result");
      }}
    >
      <label className="count-label">
        <span className="small muted">Quantos pontos?</span>
        <input
          className="count-input num"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          placeholder="?"
          value={text}
          onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />
      </label>
      <input
        type="range"
        className="plain-range"
        min={0}
        max={1}
        step={0.001}
        value={valid ? toPos(Math.min(value, INPUT_MAX)) : 0.63}
        onChange={(e) => setText(String(fromPos(Number(e.target.value))))}
        aria-label="Estimativa"
      />
      <div className="actions">
        <button type="button" className="btn btn-ghost btn-square" onClick={() => step(-1)} aria-label="Menos um">
          <Minus size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button type="button" className="btn btn-ghost btn-square" onClick={() => step(1)} aria-label="Mais um">
          <Plus size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button type="submit" className="btn btn-game" disabled={!valid}>
          Confirmar
        </button>
      </div>
    </form>
  );
}

function Field({ dots, small }: { dots: [number, number][]; small?: boolean }) {
  // Dense fields get smaller dots so they never touch.
  const radius = Math.min(1.8, Math.max(1, 1.6 * Math.sqrt(150 / Math.max(dots.length, 1))));
  return (
    <svg className={`field ${small ? "field-small" : ""}`} viewBox="0 0 100 100" aria-hidden>
      <rect width="100" height="100" rx="6" className="field-bg" />
      {dots.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={radius} className="field-dot" />
      ))}
    </svg>
  );
}
