"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import type { Difficulty } from "@/lib/config";
import { closeness, fmt1 } from "@/lib/format";
import { ReadyPrompt, RoundResult, TimerBar } from "./ui";

interface AnguloTarget {
  deg: number;
}

const SHOW_MS: Record<Difficulty, number> = { facil: 2000, dificil: 900 };
const R = 82;

const impl: GameImpl<AnguloTarget> = {
  makeTarget(rng, difficulty) {
    // Hard mode skips the easy ones: anything within 5° of a multiple of 45°.
    let deg = rng() * 360;
    while (difficulty === "dificil" && (deg % 45 < 5 || deg % 45 > 40)) deg = rng() * 360;
    return { deg };
  },
  Round: AnguloRound,
};

export function AnguloGame() {
  return <GameShell slug="angulo" impl={impl} />;
}

const tip = (deg: number, r = R) => {
  const rad = (deg * Math.PI) / 180;
  return { x: Math.sin(rad) * r, y: -Math.cos(rad) * r };
};

/** Signed shortest difference a → b in degrees, in (-180, 180]. */
const angleDiff = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;
const norm = (d: number) => ((d % 360) + 360) % 360;

type Phase = "ready" | "show" | "mask" | "aim" | "result";

function AnguloRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<AnguloTarget>) {
  const showMs = SHOW_MS[difficulty];
  const ticks = difficulty === "facil";
  const [phase, setPhase] = useState<Phase>("ready");
  const [guess, setGuess] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useAfter(phase === "show", showMs, () => setPhase("mask"));
  useAfter(phase === "mask", 500, () => setPhase("aim"));

  const error = guess === null ? 180 : Math.abs(angleDiff(target.deg, guess));
  const score = closeness(error, 12);

  function angleFromPointer(e: PointerEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    return norm((Math.atan2(dx, -dy) * 180) / Math.PI);
  }

  function onKeyDown(e: KeyboardEvent<SVGSVGElement>) {
    const step = e.shiftKey ? 10 : 1;
    const current = guess ?? 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") setGuess(norm(current + step));
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") setGuess(norm(current - step));
    else return;
    e.preventDefault();
  }

  if (phase === "ready") {
    return (
      <ReadyPrompt
        text={showMs >= 2000 ? "O ponteiro aparece por 2 segundos" : "O ponteiro aparece por menos de 1 segundo"}
        action="Mostrar"
        onGo={() => setPhase("show")}
      />
    );
  }

  if (phase === "show" || phase === "mask") {
    return (
      <div className="memorize">
        <Dial ticks={ticks}>{phase === "show" && <Hand deg={target.deg} className="hand-target" />}</Dial>
        {phase === "show" ? <TimerBar ms={showMs} /> : <div className="timer-bar ruler" />}
      </div>
    );
  }

  if (phase === "result" && guess !== null) {
    const d = angleDiff(target.deg, guess);
    const a = tip(target.deg, 40);
    const b = tip(guess, 40);
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Original", value: `${fmt1(target.deg)}°` },
          { label: "Você", value: `${fmt1(guess)}°` },
          { label: "Erro", value: `${fmt1(Math.abs(d))}°` },
        ]}
      >
        <Dial small ticks={ticks}>
          <path
            d={`M0 0 L${a.x} ${a.y} A40 40 0 0 ${d > 0 ? 1 : 0} ${b.x} ${b.y} Z`}
            className="arc"
          />
          <Hand deg={target.deg} className="hand-target" />
          <Hand deg={guess} className="hand-guess" from={target.deg} />
        </Dial>
        <div className="legend small">
          <span><i className="key target" /> original</span>
          <span><i className="key guess" /> você</span>
        </div>
      </RoundResult>
    );
  }

  return (
    <div className="aim">
      <Dial
        ticks={ticks}
        interactive
        dragging={dragging}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          setGuess(angleFromPointer(e));
        }}
        onPointerMove={(e) => dragging && setGuess(angleFromPointer(e))}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={onKeyDown}
        valueText={guess === null ? "sem ponteiro" : `${Math.round(guess)} graus`}
      >
        {guess !== null && <Hand deg={guess} className="hand-guess" />}
      </Dial>
      <p className="small muted center">
        {guess === null ? "Toque no círculo para posicionar o ponteiro" : "Arraste para ajustar, ou use as setas para ajuste fino"}
      </p>
      <div className="actions">
        <button
          type="button"
          className="btn btn-game"
          disabled={guess === null}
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

/** A hand drawn pointing up and rotated into place. With `from`, it swings there from that angle. */
function Hand({ deg, className, from }: { deg: number; className: string; from?: number }) {
  return (
    <g className={className} transform={`rotate(${deg})`}>
      {from !== undefined && (
        <animateTransform
          attributeName="transform"
          type="rotate"
          from={String(from)}
          to={String(deg)}
          dur="0.7s"
          calcMode="spline"
          keyTimes="0;1"
          keySplines="0.22 1 0.36 1"
          fill="freeze"
        />
      )}
      <line x1={0} y1={0} x2={0} y2={-R} />
      <circle cx={0} cy={-R} r={5} />
    </g>
  );
}

function Dial({
  children,
  small,
  ticks,
  interactive,
  dragging,
  valueText,
  ...handlers
}: {
  children?: ReactNode;
  small?: boolean;
  ticks?: boolean;
  interactive?: boolean;
  dragging?: boolean;
  valueText?: string;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: () => void;
  onPointerCancel?: () => void;
  onKeyDown?: (e: KeyboardEvent<SVGSVGElement>) => void;
}) {
  return (
    <svg
      className={`dial ${small ? "dial-small" : ""} ${interactive ? "is-interactive" : ""} ${dragging ? "is-dragging" : ""}`}
      viewBox="-100 -100 200 200"
      {...(interactive
        ? { role: "slider", tabIndex: 0, "aria-label": "Direção do ponteiro", "aria-valuetext": valueText }
        : { "aria-hidden": true })}
      {...handlers}
    >
      <circle r={94} className="dial-face" />
      {ticks &&
        Array.from({ length: 12 }, (_, i) => {
          const a = tip(i * 30, 89);
          const b = tip(i * 30, i % 3 === 0 ? 75 : 81);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="dial-tick" />;
        })}
      {children}
      <circle r={6} className="dial-pin" />
    </svg>
  );
}
