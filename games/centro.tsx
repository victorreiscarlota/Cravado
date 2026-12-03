"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { chime, hush, swoosh, tick } from "@/lib/audio";
import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { clamp, closeness, fmt1 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { Plane, ReadyPrompt, RoundResult, TimerBar, svgPoint } from "./ui";

interface CentroTarget {
  cx: number;
  cy: number;
  r: number;
  /** Where the arc starts, in degrees clockwise from straight up. */
  start: number;
  /** How much of the circle is drawn, in degrees. */
  span: number;
}

interface Point {
  x: number;
  y: number;
}

const PARAMS: Record<Difficulty, { span: [number, number]; showMs: number | null; half: number }> = {
  facil: { span: [200, 270], showMs: null, half: 12 },
  dificil: { span: [70, 115], showMs: 2000, half: 22 },
};

/** The plane runs from -100 to 100; the arc stays inside ±LIMIT and the centre inside ±CENTER_LIMIT. */
const LIMIT = 90;
const CENTER_LIMIT = 84;

const at = (cx: number, cy: number, r: number, deg: number): Point => {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + Math.sin(rad) * r, y: cy - Math.cos(rad) * r };
};

function arcFits(t: CentroTarget) {
  if (Math.abs(t.cx) > CENTER_LIMIT || Math.abs(t.cy) > CENTER_LIMIT) return false;
  for (let d = 0; d <= t.span; d += 5) {
    const p = at(t.cx, t.cy, t.r, t.start + d);
    if (Math.abs(p.x) > LIMIT || Math.abs(p.y) > LIMIT) return false;
  }
  return true;
}

function pick(rng: Rng, [lo, hi]: [number, number]) {
  return lo + rng() * (hi - lo);
}

const impl: GameImpl<CentroTarget> = {
  makeTarget(rng, difficulty) {
    const span = pick(rng, PARAMS[difficulty].span);
    // Try circles of any size and place until the arc fits on the plane. Always the same draws for a seed.
    for (let i = 0; i < 400; i++) {
      const t = {
        r: pick(rng, [42, 88]),
        start: rng() * 360,
        span,
        cx: pick(rng, [-CENTER_LIMIT, CENTER_LIMIT]),
        cy: pick(rng, [-CENTER_LIMIT, CENTER_LIMIT]),
      };
      if (arcFits(t)) return t;
    }
    return { cx: 0, cy: 0, r: 60, start: rng() * 360, span };
  },
  Round: CentroRound,
};

export function CentroGame() {
  return <GameShell slug="centro" impl={impl} />;
}

function arcPath(t: CentroTarget) {
  const a = at(t.cx, t.cy, t.r, t.start);
  const b = at(t.cx, t.cy, t.r, t.start + t.span);
  return `M${a.x} ${a.y} A${t.r} ${t.r} 0 ${t.span > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

type Phase = "ready" | "aim" | "result";

function CentroRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<CentroTarget>) {
  const { showMs, half } = PARAMS[difficulty];
  const [phase, setPhase] = useState<Phase>(showMs ? "ready" : "aim");
  const [arcVisible, setArcVisible] = useState(true);
  const [guess, setGuess] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Where the last tap landed, numbered so each tap starts a fresh ripple. */
  const [ripple, setRipple] = useState<(Point & { n: number }) | null>(null);
  /** Where the last drag tick sounded. */
  const lastTick = useRef<Point | null>(null);

  // The arc sweeps in with a rising tone; in hard mode it crumbles away with a hush.
  useEffect(() => {
    if (phase === "aim") swoosh(330, 660, 0.5, 0.07);
  }, [phase]);
  useAfter(phase === "aim" && showMs !== null, showMs ?? 0, () => {
    setArcVisible(false);
    hush(0.5);
  });

  const error = guess ? (Math.hypot(guess.x - target.cx, guess.y - target.cy) / target.r) * 100 : 100;
  const score = closeness(error, half);

  function place(e: PointerEvent<SVGSVGElement>) {
    const p = svgPoint(e);
    const next = { x: clamp(p.x, -99, 99), y: clamp(p.y, -99, 99) };
    setGuess(next);
    return next;
  }

  /** A faint tick every few units while dragging, like a dial with detents. */
  function detent(p: Point) {
    const last = lastTick.current;
    if (last && Math.hypot(p.x - last.x, p.y - last.y) < 8) return;
    lastTick.current = p;
    tick(undefined, false, 0.05);
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    const step = e.shiftKey ? 10 : 1;
    const g = guess ?? { x: 0, y: 0 };
    const moves: Record<string, Point> = {
      ArrowLeft: { x: g.x - step, y: g.y },
      ArrowRight: { x: g.x + step, y: g.y },
      ArrowUp: { x: g.x, y: g.y - step },
      ArrowDown: { x: g.x, y: g.y + step },
    };
    const next = moves[e.key];
    if (!next) return;
    e.preventDefault();
    const p = { x: clamp(next.x, -99, 99), y: clamp(next.y, -99, 99) };
    setGuess(p);
    detent(p);
  }

  if (phase === "ready") {
    return <ReadyPrompt text="2 segundos para ver o arco" action="Mostrar" onGo={() => setPhase("aim")} />;
  }

  if (phase === "result" && guess) {
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Distância do centro", value: `${fmt1(error)}% do raio` },
          { label: "Arco visível", value: `${Math.round(target.span)}°` },
        ]}
      >
        <Plane small>
          <circle cx={target.cx} cy={target.cy} r={target.r} className="centro-ghost" />
          <path d={arcPath(target)} pathLength={1} className="centro-arc" />
          <path d={`M${guess.x} ${guess.y}L${target.cx} ${target.cy}`} pathLength={1} className="centro-miss" />
          {score >= 8.5 && <circle cx={target.cx} cy={target.cy} r={10} className="centro-hit" />}
          <circle cx={target.cx} cy={target.cy} r={4} className="centro-true" />
          <circle cx={guess.x} cy={guess.y} r={5} className="centro-guess" />
        </Plane>
        <div className="legend small">
          <span><i className="key target" /> centro</span>
          <span><i className="key guess" /> você</span>
        </div>
      </RoundResult>
    );
  }

  return (
    <div className="aim">
      <Plane
        interactive
        label="Marca do centro"
        dragging={dragging}
        valueText={guess ? `x ${Math.round(guess.x)}, y ${Math.round(guess.y)}` : "sem marca"}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          const p = place(e);
          setRipple({ ...p, n: (ripple?.n ?? 0) + 1 });
          lastTick.current = p;
          tick(undefined, false, 0.14);
          buzz(6);
        }}
        onPointerMove={(e) => {
          if (dragging) detent(place(e));
        }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={onKeyDown}
      >
        <path d={arcPath(target)} pathLength={1} className={`centro-arc ${arcVisible ? "" : "is-gone"}`} />
        {ripple && <circle key={ripple.n} cx={ripple.x} cy={ripple.y} r={6} className="centro-ripple" />}
        {guess && (
          <g className="centro-mark">
            <line x1={-100} x2={100} y1={guess.y} y2={guess.y} className="centro-hair" />
            <line x1={guess.x} x2={guess.x} y1={-100} y2={100} className="centro-hair" />
            <circle cx={guess.x} cy={guess.y} r={6} className="centro-guess" />
          </g>
        )}
      </Plane>
      {showMs !== null && (arcVisible ? <TimerBar ms={showMs} /> : <div className="timer-bar ruler" />)}
      <p className="small muted center">{guess ? "Arraste para ajustar" : "Toque onde fica o centro do círculo"}</p>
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
