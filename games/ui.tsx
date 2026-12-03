"use client";

import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { CountUp } from "@/components/CountUp";
import { tier } from "@/lib/format";

/** The feedback card shown after each round. */
export function RoundResult({
  score,
  rows,
  children,
  extra,
  isLast,
  onNext,
}: {
  score: number;
  rows: { label: string; value: string }[];
  children?: ReactNode;
  extra?: ReactNode;
  isLast: boolean;
  onNext: () => void;
}) {
  return (
    <div className="round-result">
      {children}
      <p className="rr-score">
        {score >= 9.5 && <span className="rr-badge">Cravou</span>}
        {tier(score) === "great" && <span className="rr-ring" aria-hidden />}
        <span className={`num rr-points text-${tier(score)}`}>
          <CountUp value={score} ms={600} />
        </span>
        <span className="rr-max muted"> / 10</span>
      </p>
      <dl className="rr-rows">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd className="num">{r.value}</dd>
          </div>
        ))}
      </dl>
      <div className="actions">
        {extra}
        <button type="button" className="btn btn-game" onClick={onNext}>
          {isLast ? "Ver resultado" : "Próxima rodada"}
        </button>
      </div>
    </div>
  );
}

/** Centered prompt with a big call-to-action, used before each memorize phase. */
export function ReadyPrompt({ text, action, onGo }: { text: string; action: string; onGo: () => void }) {
  return (
    <div className="ready">
      <p className="ready-text">{text}</p>
      <button type="button" className="btn btn-game btn-lg" onClick={onGo}>
        {action}
      </button>
    </div>
  );
}

/** Where a pointer event lands, in the SVG's own viewBox coordinates. */
export function svgPoint(e: { clientX: number; clientY: number; currentTarget: SVGSVGElement }) {
  const m = e.currentTarget.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

/** A thin bar that empties over `ms`, so players see how long they have to memorize. */
export function TimerBar({ ms }: { ms: number }) {
  return (
    <div className="timer-bar ruler" aria-hidden>
      <div className="timer-fill" style={{ animationDuration: `${ms}ms` }} />
    </div>
  );
}

/** The square play area shared by the drawing games: -100 to 100 on both axes. */
export function Plane({
  children,
  small,
  interactive,
  dragging,
  valueText,
  label,
  ...handlers
}: {
  children?: ReactNode;
  small?: boolean;
  interactive?: boolean;
  dragging?: boolean;
  valueText?: string;
  label?: string;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: () => void;
  onPointerCancel?: () => void;
  onKeyDown?: (e: KeyboardEvent<SVGSVGElement>) => void;
}) {
  return (
    <svg
      className={`plane ${small ? "plane-small" : ""} ${interactive ? "is-interactive" : ""} ${dragging ? "is-dragging" : ""}`}
      viewBox="-100 -100 200 200"
      {...(interactive
        ? { role: "slider", tabIndex: 0, "aria-label": label, "aria-valuetext": valueText }
        : { "aria-hidden": true })}
      {...handlers}
    >
      <rect x={-100} y={-100} width={200} height={200} rx={10} className="plane-bg" />
      {children}
    </svg>
  );
}
