"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { Waves } from "@/components/Waves";
import { hum, sequence, tick, Voice, type ScheduledEvent } from "@/lib/audio";
import type { Difficulty } from "@/lib/config";
import { clamp, closeness, fmt0, fmt2 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { RoundResult } from "./ui";

interface TempoTarget {
  /** The duration to reproduce, in milliseconds. */
  ms: number;
  /** Pitch of the tone that fills it (easy mode). */
  freq: number;
}

const PARAMS: Record<
  Difficulty,
  { lo: number; hi: number; filled: boolean; replays: number; half: number }
> = {
  // A continuous tone you can hear again once.
  facil: { lo: 1000, hi: 4000, filled: true, replays: 1, half: 18 },
  // Only a click at each end, and you hold in silence.
  dificil: { lo: 600, hi: 9000, filled: false, replays: 0, half: 16 },
};

// Warm notes, one per round.
const NOTES = [220, 246.94, 261.63, 293.66, 329.63, 392];
/** Holds shorter than this are treated as a slip of the finger. */
const MIN_HOLD = 120;
/** Holds stop by themselves after this long. */
const MAX_HOLD = 20000;

const impl: GameImpl<TempoTarget> = {
  makeTarget(rng, difficulty) {
    const { lo, hi } = PARAMS[difficulty];
    const ms = Math.round((lo * Math.pow(hi / lo, rng())) / 10) * 10;
    const freq = NOTES[Math.floor(rng() * NOTES.length)];
    return { ms, freq };
  },
  Round: TempoRound,
};

export function TempoGame() {
  return <GameShell slug="tempo" impl={impl} />;
}

type Phase = "ready" | "listening" | "gap" | "hold" | "result";

/** Plays a duration the way the difficulty presents it, starting `at` seconds into a sequence. */
function durationEvents(ms: number, freq: number, filled: boolean, at: number, onLight?: (on: boolean) => void) {
  const seconds = ms / 1000;
  const events: ScheduledEvent[] = filled
    ? [
        { at, play: (w) => hum(freq, w, seconds), onTime: () => onLight?.(true) },
        { at: at + seconds, play: () => {}, onTime: () => onLight?.(false) },
      ]
    : [
        { at, play: (w) => tick(w, true), onTime: () => onLight?.(true) },
        { at: at + 0.12, play: () => {}, onTime: () => onLight?.(false) },
        { at: at + seconds, play: (w) => tick(w, true), onTime: () => onLight?.(true) },
        { at: at + seconds + 0.12, play: () => {}, onTime: () => onLight?.(false) },
      ];
  return events;
}

function TempoRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<TempoTarget>) {
  const params = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [lit, setLit] = useState(false);
  const [holding, setHolding] = useState(false);
  const [held, setHeld] = useState<number | null>(null);
  const [replaysLeft, setReplaysLeft] = useState(params.replays);
  const cancel = useRef<(() => void) | null>(null);
  const voice = useRef<Voice | null>(null);
  const pressedAt = useRef<number | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const v = new Voice();
    voice.current = v;
    return () => {
      cancel.current?.();
      v.stop(0.1);
      if (limit.current) clearTimeout(limit.current);
    };
  }, []);

  useAfter(phase === "gap", 700, () => setPhase("hold"));

  function listen() {
    cancel.current?.();
    setPhase("listening");
    setLit(false);
    cancel.current = sequence(
      durationEvents(target.ms, target.freq, params.filled, 0, setLit),
      () => {
        setLit(false);
        setPhase("gap");
      },
      0.5,
    );
  }

  function replay() {
    if (replaysLeft <= 0) return;
    setReplaysLeft((r) => r - 1);
    listen();
  }

  function press(at: number) {
    if (phase !== "hold" || pressedAt.current !== null) return;
    pressedAt.current = at;
    setHolding(true);
    buzz(10);
    if (params.filled) voice.current?.start(target.freq, { attack: 0.03, volume: 0.24 });
    else tick(undefined, true);
    limit.current = setTimeout(() => release(performance.now()), MAX_HOLD);
  }

  function release(at: number) {
    const start = pressedAt.current;
    if (start === null) return;
    pressedAt.current = null;
    if (limit.current) clearTimeout(limit.current);
    setHolding(false);
    if (params.filled) voice.current?.stop(0.08);
    else tick(undefined, true);
    buzz(6);
    const ms = at - start;
    if (ms < MIN_HOLD) return;
    const guess = Math.round(ms);
    setHeld(guess);
    onSubmit(scoreFor(guess));
    setPhase("result");
  }

  const scoreFor = (guess: number) => closeness(Math.abs(guess / target.ms - 1) * 100, params.half);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.code !== "Space") return;
    e.preventDefault();
    if (e.type === "keydown" && !e.repeat) press(e.timeStamp);
    if (e.type === "keyup") release(e.timeStamp);
  });

  useEffect(() => {
    if (phase !== "hold") return;
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    window.addEventListener("keyup", handler);
    return () => {
      window.removeEventListener("keydown", handler);
      window.removeEventListener("keyup", handler);
    };
  }, [phase]);

  if (phase === "ready" || phase === "listening" || phase === "gap") {
    const text =
      phase === "ready"
        ? params.filled
          ? "Um som contínuo vai tocar. Guarde quanto ele dura"
          : "Duas batidas marcam o começo e o fim. Guarde o espaço entre elas"
        : phase === "listening"
          ? "Escute…"
          : "Agora é sua vez";
    return (
      <div className="ready">
        <div className={`scope ${lit ? "is-on" : ""}`}>
          <Waves idle={0.025} />
          <span className="scope-dot" aria-hidden />
        </div>
        <p className="ready-text">{text}</p>
        <button
          type="button"
          className="btn btn-game btn-lg"
          onClick={listen}
          disabled={phase !== "ready"}
          style={{ visibility: phase === "ready" ? "visible" : "hidden" }}
        >
          Ouvir a duração
        </button>
      </div>
    );
  }

  if (phase === "result" && held !== null) {
    const diff = (held / target.ms - 1) * 100;
    const direction = Math.abs(diff) < 1 ? "na mosca" : diff > 0 ? "mais longo" : "mais curto";
    return (
      <RoundResult
        score={scoreFor(held)}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Duração original", value: `${fmt2(target.ms / 1000)} s` },
          { label: "Você segurou", value: `${fmt2(held / 1000)} s` },
          { label: "Diferença", value: `${fmt0(Math.abs(diff))}%, ${direction}` },
        ]}
        extra={
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              cancel.current?.();
              const gap = target.ms / 1000 + 1;
              cancel.current = sequence([
                ...durationEvents(target.ms, target.freq, params.filled, 0),
                ...durationEvents(held, target.freq, params.filled, gap),
              ]);
            }}
          >
            Ouvir os dois
          </button>
        }
      >
        <TimeCompare target={target.ms} guess={held} />
      </RoundResult>
    );
  }

  return (
    <div className="tap-area">
      <button
        type="button"
        className={`tap-pad hold-button ${holding ? "is-holding" : ""}`}
        onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          press(e.timeStamp);
        }}
        onPointerUp={(e) => release(e.timeStamp)}
        onPointerCancel={(e) => release(e.timeStamp)}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        aria-label="Segure pelo mesmo tempo e solte"
      >
        {params.filled ? <Waves className="pad-waves" idle={0.02} /> : null}
        <Lamp on={holding} />
        <span className="tap-pad-label">{holding ? "Solte no tempo certo" : "Segure"}</span>
        <span className="small tap-pad-hint">
          segure o botão ou <kbd>Espaço</kbd>
        </span>
      </button>
      {params.replays > 0 && (
        <div className="actions">
          <button type="button" className="btn btn-ghost" disabled={replaysLeft <= 0 || holding} onClick={replay}>
            {replaysLeft > 0 ? "Ouvir de novo" : "Já ouviu de novo"}
          </button>
        </div>
      )}
    </div>
  );
}

/** A round light that is on while you hold. It never pulses on its own, so it can't be used to count. */
function Lamp({ on }: { on: boolean }) {
  return <span className={`lamp ${on ? "is-on" : ""}`} aria-hidden />;
}

/** Two bars on a seconds ruler: the original duration and the player's. */
function TimeCompare({ target, guess }: { target: number; guess: number }) {
  const seconds = Math.max(1, Math.ceil((Math.max(target, guess) * 1.06) / 1000));
  const span = seconds * 1000;
  const every = seconds > 6 ? 2 : 1;
  const pct = (ms: number) => `${clamp((ms / span) * 100, 0, 100)}%`;
  return (
    <div className="time-compare">
      <div className="time-row">
        <span className="small muted">original</span>
        <span className="time-track">
          <i className="time-bar target" style={{ width: pct(target) }} />
        </span>
      </div>
      <div className="time-row">
        <span className="small muted">você</span>
        <span className="time-track">
          <i className="time-bar guess" style={{ width: pct(guess) }} />
        </span>
      </div>
      <div className="time-axis">
        <span className="ruler time-ruler" style={{ "--step": `${100 / (seconds * (seconds > 6 ? 2 : 4))}%` } as CSSProperties}>
          {Array.from({ length: seconds + 1 }, (_, s) => (
            <i key={s} className="time-major" style={{ left: `${(s / seconds) * 100}%` }} />
          ))}
        </span>
        <span className="time-labels num">
          {Array.from({ length: Math.floor(seconds / every) + 1 }, (_, k) => k * every).map((s) => (
            <span key={s} style={{ left: `${(s / seconds) * 100}%` }}>
              {s} s
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}
