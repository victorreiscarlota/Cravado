"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import type { Difficulty } from "@/lib/config";
import { clamp, closeness, fmt0, signed } from "@/lib/format";
import { ReadyPrompt, RoundResult, TimerBar } from "./ui";

interface QuantosTarget {
  n: number;
  dots: [number, number][];
}

const PARAMS: Record<Difficulty, { showMs: number; min: number; max: number }> = {
  facil: { showMs: 1800, min: 8, max: 80 },
  dificil: { showMs: 850, min: 30, max: 400 },
};
const INPUT_MAX = 600;

const impl: GameImpl<QuantosTarget> = {
  makeTarget(rng, difficulty) {
    const { min, max } = PARAMS[difficulty];
    const n = Math.round(min * Math.pow(max / min, rng()));
    // Scatter dots inside a 100×100 box, keeping them from touching.
    const minDist = Math.min(9, 0.72 * Math.sqrt(8100 / n));
    const dots: [number, number][] = [];
    let tries = 0;
    while (dots.length < n) {
      const x = 5 + rng() * 90;
      const y = 5 + rng() * 90;
      tries++;
      if (tries < 20000 && dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < minDist)) continue;
      dots.push([x, y]);
    }
    return { n, dots };
  },
  Round: QuantosRound,
};

export function QuantosGame() {
  return <GameShell slug="quantos" impl={impl} />;
}

// Log scale for the slider: small numbers get as much room as big ones.
const toPos = (v: number) => Math.log(v) / Math.log(INPUT_MAX);
const fromPos = (p: number) => Math.max(1, Math.round(Math.pow(INPUT_MAX, p)));

type Phase = "ready" | "show" | "mask" | "guess" | "result";

function QuantosRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<QuantosTarget>) {
  const { showMs } = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [text, setText] = useState("");

  useAfter(phase === "show", showMs, () => setPhase("mask"));
  useAfter(phase === "mask", 400, () => setPhase("guess"));

  const value = clamp(Math.round(Number(text) || 0), 0, INPUT_MAX * 10);
  const valid = value >= 1;
  const ratio = valid ? Math.log(value / target.n) : 0;
  const score = closeness(Math.abs(ratio), 0.3);

  function step(delta: number) {
    setText(String(clamp((valid ? value : 50) + delta, 1, INPUT_MAX)));
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt
        text={showMs > 1000 ? "Os pontos aparecem por quase 2 segundos" : "Os pontos piscam por menos de 1 segundo"}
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
        onSubmit(score);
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
