"use client";

import { Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { cyclesFor, Waves, wavePath } from "@/components/Waves";
import { playTone, Voice } from "@/lib/audio";
import type { Difficulty } from "@/lib/config";
import { clamp, closeness, fmt0, fmt1 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { RoundResult } from "./ui";

interface TomTarget {
  freq: number;
  start: number;
}

const PARAMS: Record<Difficulty, { lo: number; hi: number; seconds: number; replays: number }> = {
  facil: { lo: 220, hi: 660, seconds: 2.2, replays: 1 },
  dificil: { lo: 130, hi: 1000, seconds: 1.2, replays: 0 },
};

// The player can tune anywhere in this range.
const MIN_HZ = 110;
const MAX_HZ = 1100;
/** Dragging across the whole pad moves this many octaves. */
const OCTAVES_PER_PAD = 2;

const cents = (a: number, b: number) => 1200 * Math.log2(a / b);
const shift = (f: number, c: number) => clamp(f * Math.pow(2, c / 1200), MIN_HZ, MAX_HZ);
const position = (f: number) => Math.log(f / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ);

const impl: GameImpl<TomTarget> = {
  makeTarget(rng, difficulty) {
    const { lo, hi } = PARAMS[difficulty];
    const freq = lo * Math.pow(hi / lo, rng());
    let start = 150 * Math.pow(800 / 150, rng());
    // Never start within a perfect fourth of the answer.
    while (Math.abs(cents(start, freq)) < 500) start = 150 * Math.pow(800 / 150, rng());
    return { freq, start };
  },
  Round: TomRound,
};

export function TomGame() {
  return <GameShell slug="tom" impl={impl} />;
}

type Phase = "ready" | "listening" | "gap" | "tune" | "result";

function TomRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<TomTarget>) {
  const params = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [freq, setFreq] = useState(target.start);
  const [touched, setTouched] = useState(false);
  const [holding, setHolding] = useState(false);
  const [replaysLeft, setReplaysLeft] = useState(params.replays);
  const [replaying, setReplaying] = useState(false);
  const voice = useRef<Voice | null>(null);
  const drag = useRef<{ x: number; freq: number; width: number } | null>(null);

  useEffect(() => {
    const v = new Voice();
    voice.current = v;
    return () => v.stop(0.2);
  }, []);

  useAfter(phase === "gap", 900, () => setPhase("tune"));

  const diff = cents(freq, target.freq);
  const score = closeness(Math.abs(diff), 160);

  async function listen() {
    setPhase("listening");
    await playTone(target.freq, params.seconds);
    setPhase("gap");
  }

  async function replay() {
    if (replaysLeft <= 0 || replaying) return;
    voice.current?.stop(0.2);
    setHolding(false);
    setReplaysLeft((n) => n - 1);
    setReplaying(true);
    await playTone(target.freq, params.seconds);
    setReplaying(false);
  }

  function beginHold() {
    setTouched(true);
    setHolding(true);
    buzz(8);
    voice.current?.start(freq);
  }

  function endHold() {
    setHolding(false);
    drag.current = null;
    voice.current?.stop();
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (replaying) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, freq, width: e.currentTarget.getBoundingClientRect().width };
    beginHold();
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const octaves = ((e.clientX - drag.current.x) / drag.current.width) * OCTAVES_PER_PAD;
    const f = shift(drag.current.freq, octaves * 1200);
    setFreq(f);
    voice.current?.setFreq(f);
  }

  function nudge(c: number) {
    const f = shift(freq, c);
    setFreq(f);
    setTouched(true);
    if (voice.current?.playing) voice.current.setFreq(f);
    else void playTone(f, 0.5, 0.22);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      if (!holding) beginHold();
      return;
    }
    const step = e.shiftKey ? 100 : 10;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") nudge(step);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") nudge(-step);
    else return;
    e.preventDefault();
  }

  function onKeyUp(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === " " || e.key === "Enter") endHold();
  }

  function confirm() {
    voice.current?.stop(0.3);
    onSubmit(score);
    setPhase("result");
  }

  if (phase === "ready" || phase === "listening" || phase === "gap") {
    const text =
      phase === "ready"
        ? params.replays
          ? "O tom toca agora e você pode ouvir de novo uma vez"
          : "O tom toca uma única vez"
        : phase === "listening"
          ? "Escutando…"
          : "Guarde na memória";
    return (
      <div className="ready">
        <Waves className="waves-listen" idle={phase === "ready" ? 0.08 : 0.03} />
        <p className="ready-text">{text}</p>
        <button
          type="button"
          className="btn btn-game btn-lg"
          onClick={listen}
          disabled={phase !== "ready"}
          style={{ visibility: phase === "ready" ? "visible" : "hidden" }}
        >
          Ouvir o tom
        </button>
      </div>
    );
  }

  if (phase === "result") {
    const direction = Math.abs(diff) < 1 ? "na mosca" : diff > 0 ? "mais agudo" : "mais grave";
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Tom original", value: `${fmt1(target.freq)} Hz` },
          { label: "Seu tom", value: `${fmt1(freq)} Hz` },
          { label: "Diferença", value: `${fmt0(Math.abs(diff))} cents, ${direction}` },
        ]}
        extra={
          <button
            type="button"
            className="btn btn-ghost"
            onClick={async () => {
              await playTone(target.freq, 1.1);
              await new Promise((r) => setTimeout(r, 350));
              await playTone(freq, 1.1);
            }}
          >
            Ouvir os dois
          </button>
        }
      >
        <svg className="wave-compare" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden>
          <path d={wavePath(cyclesFor(target.freq))} className="wave-target" />
          <path d={wavePath(cyclesFor(freq))} className="wave-guess" />
        </svg>
        <div className="legend small">
          <span><i className="key target" /> original</span>
          <span><i className="key guess" /> você</span>
        </div>
      </RoundResult>
    );
  }

  return (
    <div className="tune">
      <p className="readout">
        <span className="num">{touched ? fmt1(freq) : "—"}</span>
        <span className="muted"> Hz</span>
      </p>
      <div
        className={`hold-pad ${holding ? "is-holding" : ""}`}
        role="slider"
        tabIndex={0}
        aria-label="Altura do tom. Segure espaço para ouvir, setas para ajustar."
        aria-valuemin={MIN_HZ}
        aria-valuemax={MAX_HZ}
        aria-valuenow={Math.round(freq)}
        aria-valuetext={`${Math.round(freq)} hertz`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endHold}
        onPointerCancel={endHold}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={() => holding && endHold()}
      >
        <Waves freq={freq} idle={0.05} />
        <span className="hold-hint">{holding ? "arraste para os lados" : "segure para ouvir"}</span>
      </div>
      <div className="pitch-meter" aria-hidden>
        <span className="small muted">grave</span>
        <span className="pitch-track ruler">
          <span className="pitch-dot" style={{ left: `${position(freq) * 100}%` }} />
        </span>
        <span className="small muted">agudo</span>
      </div>
      <div className="actions">
        <button type="button" className="btn btn-ghost btn-square" onClick={() => nudge(-10)} aria-label="Um pouco mais grave">
          <Minus size={18} strokeWidth={1.5} aria-hidden />
        </button>
        <button type="button" className="btn btn-ghost btn-square" onClick={() => nudge(10)} aria-label="Um pouco mais agudo">
          <Plus size={18} strokeWidth={1.5} aria-hidden />
        </button>
        {params.replays > 0 && (
          <button type="button" className="btn btn-ghost" disabled={replaysLeft <= 0 || replaying} onClick={replay}>
            {replaying ? "Tocando…" : replaysLeft > 0 ? "Ouvir original de novo" : "Já ouviu de novo"}
          </button>
        )}
        <button type="button" className="btn btn-game" disabled={!touched || replaying} onClick={confirm}>
          Confirmar
        </button>
      </div>
    </div>
  );
}
