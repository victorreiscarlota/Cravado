"use client";

import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { chime, hush, swoosh, tick } from "@/lib/audio";
import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { clamp, closeness, fmt1 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { Plane, ReadyPrompt, RoundResult, TimerBar, svgPoint } from "./ui";

interface Point {
  x: number;
  y: number;
}

interface MedidaTarget {
  len: number;
  /** The line to memorize: its middle and its direction in degrees. */
  shown: Point;
  shownDeg: number;
  /** Where the answer starts and which way it runs. */
  anchor: Point;
  answerDeg: number;
}

const PARAMS: Record<Difficulty, { showMs: number; len: [number, number]; turn: [number, number]; half: number }> = {
  facil: { showMs: 2000, len: [50, 150], turn: [0, 0], half: 10 },
  dificil: { showMs: 900, len: [45, 165], turn: [60, 120], half: 12 },
};
const MASK_MS = 500;
/** The longest line the answer guide allows. */
const MAX_LEN = 180;
const MIN_LEN = 6;

const dir = (deg: number): Point => ({ x: Math.cos((deg * Math.PI) / 180), y: Math.sin((deg * Math.PI) / 180) });
const pick = (rng: Rng, [lo, hi]: [number, number]) => lo + rng() * (hi - lo);

const impl: GameImpl<MedidaTarget> = {
  makeTarget(rng, difficulty) {
    const { len: range, turn } = PARAMS[difficulty];
    const len = pick(rng, range);
    const shownDeg = rng() * 180;
    const d = dir(shownDeg);
    // The line to memorize sits somewhere on the plane, never where the answer starts.
    let shown = { x: 0, y: 0 };
    for (let i = 0; i < 100; i++) {
      const c = { x: pick(rng, [-50, 50]), y: pick(rng, [-50, 50]) };
      const ends = [c.x + (d.x * len) / 2, c.x - (d.x * len) / 2, c.y + (d.y * len) / 2, c.y - (d.y * len) / 2];
      if (ends.every((v) => Math.abs(v) <= 88)) {
        shown = c;
        break;
      }
    }
    // Hard mode turns the answer 60 to 120 degrees, either way.
    const sign = rng() < 0.5 ? -1 : 1;
    const answerDeg = shownDeg + sign * pick(rng, turn);
    const a = dir(answerDeg);
    // The answer runs from one side of the plane towards the other, nudged off the middle line.
    const off = pick(rng, [-14, 14]);
    const anchor = { x: -a.x * 88 - a.y * off, y: -a.y * 88 + a.x * off };
    return { len, shown, shownDeg, anchor, answerDeg };
  },
  Round: MedidaRound,
};

export function MedidaGame() {
  return <GameShell slug="medida" impl={impl} />;
}

/** A segment with short caps at both ends, like a measured span on a drawing. The segment comes first, then the caps. */
function Span({ from, deg, len, className, offset = 0 }: { from: Point; deg: number; len: number; className: string; offset?: number }) {
  const d = dir(deg);
  const n = { x: -d.y, y: d.x };
  const a = { x: from.x + n.x * offset, y: from.y + n.y * offset };
  const b = { x: a.x + d.x * len, y: a.y + d.y * len };
  const cap = 7;
  return (
    <g className={className}>
      <path d={`M${a.x} ${a.y}L${b.x} ${b.y}`} pathLength={1} />
      <line x1={a.x - n.x * cap} y1={a.y - n.y * cap} x2={a.x + n.x * cap} y2={a.y + n.y * cap} />
      <line x1={b.x - n.x * cap} y1={b.y - n.y * cap} x2={b.x + n.x * cap} y2={b.y + n.y * cap} />
    </g>
  );
}

/**
 * Short strokes that flicker while the line is gone, like the masks in perception tests.
 * Placed from the target's own numbers, so every render draws the same ones.
 */
function maskStrokes(t: MedidaTarget) {
  let seed = Math.floor((t.len * 7919 + t.shownDeg * 104729) % 2147483646) + 1;
  const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: 16 }, () => {
    const c = { x: -82 + r() * 164, y: -82 + r() * 164 };
    const a = r() * Math.PI;
    const half = 6 + r() * 14;
    return {
      x1: c.x - Math.cos(a) * half,
      y1: c.y - Math.sin(a) * half,
      x2: c.x + Math.cos(a) * half,
      y2: c.y + Math.sin(a) * half,
      delay: Math.round(r() * 240),
    };
  });
}

type Phase = "ready" | "show" | "mask" | "aim" | "result";

function MedidaRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<MedidaTarget>) {
  const { showMs, half } = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>("ready");
  const [guess, setGuess] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  /** The ten-unit step of the last ruler tick. */
  const lastStep = useRef<number | null>(null);
  const strokes = useMemo(() => maskStrokes(target), [target]);

  useAfter(phase === "show", showMs, () => {
    setPhase("mask");
    hush(0.45);
  });
  useAfter(phase === "mask", MASK_MS, () => setPhase("aim"));

  const ratio = guess ? guess / target.len : 1;
  const score = closeness(Math.abs(Math.log(ratio)) * 100, half);
  const d = dir(target.answerDeg);
  const shownStart = {
    x: target.shown.x - (dir(target.shownDeg).x * target.len) / 2,
    y: target.shown.y - (dir(target.shownDeg).y * target.len) / 2,
  };

  /** Sets the length, with a faint tick each time it crosses a ten-unit mark, like a ruler. */
  function setLength(len: number) {
    setGuess(len);
    const step = Math.floor(len / 10);
    if (lastStep.current !== null && step !== lastStep.current) tick(undefined, false, 0.05);
    lastStep.current = step;
  }

  function measure(e: PointerEvent<SVGSVGElement>) {
    const p = svgPoint(e);
    const along = (p.x - target.anchor.x) * d.x + (p.y - target.anchor.y) * d.y;
    setLength(clamp(along, MIN_LEN, MAX_LEN));
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    const step = e.shiftKey ? 10 : 1;
    const g = guess ?? 90;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") setLength(clamp(g + step, MIN_LEN, MAX_LEN));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setLength(clamp(g - step, MIN_LEN, MAX_LEN));
    else return;
    e.preventDefault();
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt
        text={showMs >= 2000 ? "2 segundos para olhar a linha" : "Menos de 1 segundo"}
        action="Mostrar"
        onGo={() => {
          swoosh(420, 840, 0.2, 0.07);
          setPhase("show");
        }}
      />
    );
  }

  if (phase === "show" || phase === "mask") {
    return (
      <div className="memorize">
        <Plane>
          {phase === "show" ? (
            <Span from={shownStart} deg={target.shownDeg} len={target.len} className="span-target span-draw" />
          ) : (
            <>
              <Span from={shownStart} deg={target.shownDeg} len={target.len} className="span-target span-crumble" />
              {strokes.map((m, k) => (
                <line
                  key={k}
                  x1={m.x1}
                  y1={m.y1}
                  x2={m.x2}
                  y2={m.y2}
                  className="mask-stroke"
                  style={{ animationDelay: `${m.delay}ms` } as CSSProperties}
                />
              ))}
            </>
          )}
        </Plane>
        {phase === "show" ? <TimerBar ms={showMs} /> : <div className="timer-bar ruler" />}
      </div>
    );
  }

  if (phase === "result" && guess) {
    const pct = (ratio - 1) * 100;
    const turned = Math.round(Math.abs(((((target.answerDeg - target.shownDeg) % 180) + 270) % 180) - 90));
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          {
            label: "Sua linha",
            value:
              Math.abs(pct) < 0.05 ? "na medida" : `${fmt1(Math.abs(pct))}% ${pct > 0 ? "mais longa" : "mais curta"}`,
          },
          { label: "Direção", value: turned < 1 ? "a mesma" : `girada ${turned}°` },
        ]}
      >
        <Plane small>
          <Span from={target.anchor} deg={target.answerDeg} len={target.len} offset={-8} className="span-target" />
          <Span from={target.anchor} deg={target.answerDeg} len={guess} offset={8} className="span-guess span-draw span-grow" />
        </Plane>
        <div className="legend small">
          <span><i className="key target" /> original</span>
          <span><i className="key guess" /> você</span>
        </div>
      </RoundResult>
    );
  }

  const end = { x: target.anchor.x + d.x * (guess ?? 0), y: target.anchor.y + d.y * (guess ?? 0) };
  const guideEnd = { x: target.anchor.x + d.x * MAX_LEN, y: target.anchor.y + d.y * MAX_LEN };

  return (
    <div className="aim">
      <Plane
        interactive
        dragging={dragging}
        label="Comprimento da sua linha"
        valueText={guess ? `${Math.round(guess)}` : "sem linha"}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          lastStep.current = null;
          measure(e);
          tick(undefined, false, 0.14);
          buzz(6);
        }}
        onPointerMove={(e) => dragging && measure(e)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={onKeyDown}
      >
        <line x1={target.anchor.x} y1={target.anchor.y} x2={guideEnd.x} y2={guideEnd.y} className="span-guide" />
        {guess ? (
          <>
            <Span from={target.anchor} deg={target.answerDeg} len={guess} className="span-guess" />
            <circle cx={end.x} cy={end.y} r={7} className="span-handle" />
          </>
        ) : (
          <>
            {/* A ring keeps pulsing out of the start point until the first tap */}
            <circle cx={target.anchor.x} cy={target.anchor.y} r={5} className="span-start-ring" />
            <circle cx={target.anchor.x} cy={target.anchor.y} r={5} className="span-start" />
          </>
        )}
      </Plane>
      <p className="small muted center">{guess ? "Arraste para ajustar" : "Toque ao longo da guia até onde a linha vai"}</p>
      <div className="actions">
        <button
          type="button"
          className="btn btn-game"
          disabled={!guess}
          onClick={() => {
            onSubmit(score);
            chime(score);
            setPhase("result");
          }}
        >
          Confirmar
        </button>
      </div>
    </div>
  );
}
