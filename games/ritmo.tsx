"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { pluck, sequence, tick, type ScheduledEvent } from "@/lib/audio";
import { fmt0 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { BAR_BEATS, RITMO_PARAMS, ritmoResult, ritmoRules, targetTimes, type RitmoAnswer, type RitmoTarget } from "@/lib/rules/ritmo";
import { RoundResult } from "./ui";

const PARAMS = RITMO_PARAMS;

const impl: GameImpl<RitmoTarget, RitmoAnswer> = {
  makeTarget: ritmoRules.makeTarget,
  Round: RitmoRound,
};

export function RitmoGame() {
  return <GameShell slug="ritmo" impl={impl} />;
}

type Phase = "ready" | "listening" | "tap" | "result";

function RitmoRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<RitmoTarget, RitmoAnswer>) {
  const params = PARAMS[difficulty];
  const n = target.steps.length;
  const beat = 60 / target.bpm;
  const targetMs = targetTimes(target);

  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(-1);
  const [played, setPlayed] = useState(0);
  const [taps, setTaps] = useState<number[]>([]);
  const [replaysLeft, setReplaysLeft] = useState(params.replays);
  const [result, setResult] = useState<{ score: number; compared: number[]; raw: number[]; meanError: number } | null>(
    null,
  );
  const cancel = useRef<(() => void) | null>(null);

  useEffect(() => () => cancel.current?.(), []);

  function listen() {
    cancel.current?.();
    setPhase("listening");
    setCount(-1);
    setPlayed(0);
    setTaps([]);
    const events: ScheduledEvent[] = [];
    for (let i = 0; i < BAR_BEATS; i++) {
      events.push({ at: i * beat, play: (w) => tick(w, i === 0), onTime: () => setCount(i) });
    }
    const start = BAR_BEATS * beat;
    target.steps.forEach((s, i) => {
      events.push({
        at: start + s * target.stepBeats * beat,
        play: (w) => pluck(target.notes[i], w),
        onTime: () => setPlayed(i + 1),
      });
    });
    cancel.current = sequence(events, () => setPhase("tap"), 0.9);
  }

  function replay() {
    if (replaysLeft <= 0) return;
    setReplaysLeft((r) => r - 1);
    listen();
  }

  function finish(times: number[]) {
    const raw = times.map((t) => t - times[0]);
    const { score, compared, meanError } = ritmoResult(target, raw, difficulty);
    setResult({ score, compared, raw, meanError });
    onSubmit(score, { taps: raw });
    setPhase("result");
  }

  function tap() {
    const i = taps.length;
    if (i >= n) return;
    pluck(target.notes[i]);
    buzz(8);
    const next = [...taps, performance.now()];
    setTaps(next);
    if (next.length === n) setTimeout(() => finish(next), 350);
  }

  const onSpace = useEffectEvent((e: KeyboardEvent) => {
    if (e.code !== "Space" || e.repeat) return;
    e.preventDefault();
    tap();
  });

  useEffect(() => {
    if (phase !== "tap") return;
    const handler = (e: KeyboardEvent) => onSpace(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [phase]);

  if (phase === "ready") {
    return (
      <div className="ready">
        <Pulse active={false} label="" />
        <p className="ready-text">
          {n} notas depois da contagem. {params.replays ? "Dá para ouvir de novo" : "Toca uma vez só"}
        </p>
        <button type="button" className="btn btn-game btn-lg" onClick={listen}>
          Ouvir a frase
        </button>
      </div>
    );
  }

  if (phase === "listening") {
    const counting = played === 0;
    return (
      <div className="ready">
        <Pulse active key={`${count}-${played}`} label={counting ? (count >= 0 ? String(count + 1) : "") : `${played}/${n}`} />
        {difficulty === "facil" ? (
          <Timeline
            notes={played > 0 ? targetMs.slice(0, played) : []}
            spanMs={BAR_BEATS * beat * 1000}
            playhead={played > 0 ? BAR_BEATS * beat : null}
          />
        ) : (
          <Dots total={n} filled={played} />
        )}
        <p className="ready-text">{counting ? "Contagem…" : "Escute a frase…"}</p>
      </div>
    );
  }

  if (phase === "result" && result) {
    const span = Math.max(targetMs[n - 1], result.compared[n - 1]) * 1.08 || 1;
    return (
      <RoundResult
        score={result.score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Erro médio por nota", value: `${fmt0(result.meanError)} ms` },
          { label: "Andamento", value: `${fmt0(target.bpm)} BPM` },
          ...(params.normalize
            ? [{ label: "Sua velocidade", value: `${fmt0((result.raw[n - 1] / targetMs[n - 1]) * 100)}% da original` }]
            : []),
        ]}
        extra={
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              cancel.current?.();
              const gap = targetMs[n - 1] / 1000 + 1.2;
              cancel.current = sequence([
                ...target.notes.map((f, i) => ({ at: targetMs[i] / 1000, play: (w: number) => pluck(f, w) })),
                ...target.notes.map((f, i) => ({ at: gap + result.raw[i] / 1000, play: (w: number) => pluck(f, w) })),
              ]);
            }}
          >
            Ouvir os dois
          </button>
        }
      >
        <div className="rhythm-compare">
          <CompareRow label="original" times={targetMs} span={span} kind="target" />
          <CompareRow label={params.normalize ? "você (na mesma velocidade)" : "você"} times={result.compared} span={span} kind="guess" />
        </div>
      </RoundResult>
    );
  }

  return (
    <div className="tap-area">
      <Dots total={n} filled={taps.length} />
      <button
        type="button"
        className="tap-pad"
        onPointerDown={(e) => {
          e.preventDefault();
          tap();
        }}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      >
        {taps.map((_, i) => (
          <span key={i} className="ripple" aria-hidden />
        ))}
        <span className="tap-pad-label">{taps.length === 0 ? "Sua vez" : `${taps.length}/${n}`}</span>
        <span className="small tap-pad-hint">
          toque no ritmo ou use <kbd>Espaço</kbd>
        </span>
      </button>
      <div className="actions">
        <button type="button" className="btn btn-ghost" disabled={taps.length === 0 || taps.length === n} onClick={() => setTaps([])}>
          Recomeçar
        </button>
        {params.replays > 0 && (
          <button type="button" className="btn btn-ghost" disabled={replaysLeft <= 0 || taps.length > 0} onClick={replay}>
            {replaysLeft > 0 ? "Ouvir de novo" : "Já ouviu de novo"}
          </button>
        )}
      </div>
    </div>
  );
}

/** A circle that blooms each time it re-mounts (keyed by the parent on every beat or note). */
function Pulse({ active, label }: { active: boolean; label: string }) {
  return (
    <div className={`pulse ${active ? "is-active" : ""}`} aria-hidden>
      <span className="pulse-ring" />
      <span className="pulse-core">{label}</span>
    </div>
  );
}

function Dots({ total, filled }: { total: number; filled: number }) {
  return (
    <ol className="beats" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={`beat ${i < filled ? "on" : ""} ${i === filled - 1 ? "lit" : ""}`} />
      ))}
    </ol>
  );
}

/** Easy mode: notes appear on a bar as they play, so you can see the shape of the phrase. */
function Timeline({ notes, spanMs, playhead }: { notes: number[]; spanMs: number; playhead: number | null }) {
  return (
    <div className="timeline" aria-hidden>
      <div className="timeline-inner">
        {Array.from({ length: BAR_BEATS }, (_, i) => (
          <i key={i} className="timeline-beat" style={{ left: `${(i / BAR_BEATS) * 100}%` }} />
        ))}
        {playhead !== null && (
          <span className="timeline-sweep" style={{ "--dur": `${playhead}s` } as CSSProperties}>
            <span className="timeline-head" />
          </span>
        )}
        {notes.map((t) => (
          <span key={t} className="timeline-note" style={{ left: `${(t / spanMs) * 100}%` }} />
        ))}
      </div>
    </div>
  );
}

function CompareRow({ label, times, span, kind }: { label: string; times: number[]; span: number; kind: "target" | "guess" }) {
  return (
    <div className="tempo-row">
      <span className="small muted">{label}</span>
      <div className="tempo-track">
        {times.map((t, i) => (
          <i key={i} className={`note-dot ${kind}`} style={{ left: `${(t / span) * 100}%`, "--i": i } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}
