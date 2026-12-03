"use client";

import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { audio, chime, roll, tick } from "@/lib/audio";
import type { Difficulty } from "@/lib/config";
import type { Rng } from "@/lib/daily";
import { closeness, fmt1, fmt2 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import { ReadyPrompt, RoundResult } from "./ui";

interface ChegadaTarget {
  /** How long the ball is in sight, then how long it travels behind the cover. */
  visibleMs: number;
  hiddenMs: number;
  /** Right to left instead of left to right. */
  reverse: boolean;
}

const PARAMS: Record<
  Difficulty,
  { visible: [number, number]; hidden: [number, number]; reverse: number; half: number }
> = {
  facil: { visible: [1600, 2400], hidden: [500, 1100], reverse: 0, half: 18 },
  dificil: { visible: [700, 1200], hidden: [1100, 2400], reverse: 0.4, half: 15 },
};

const pick = (rng: Rng, [lo, hi]: [number, number]) => lo + rng() * (hi - lo);

/**
 * The miss as a share of the time spent hidden, so long stretches forgive more.
 * Under a second hidden it counts as a second: a short stretch is not a reason to be harsh.
 */
const missPct = (deltaMs: number, hiddenMs: number) => (Math.abs(deltaMs) / Math.max(hiddenMs, 1000)) * 100;

const impl: GameImpl<ChegadaTarget> = {
  makeTarget(rng, difficulty) {
    const p = PARAMS[difficulty];
    return {
      visibleMs: Math.round(pick(rng, p.visible)),
      hiddenMs: Math.round(pick(rng, p.hidden)),
      reverse: rng() < p.reverse,
    };
  },
  Round: ChegadaRound,
};

export function ChegadaGame() {
  return <GameShell slug="chegada" impl={impl} />;
}

// The lane, in the track's own units.
const W = 320;
const START = 26;
const FINISH = 290;
const LANE_Y = 44;
const BALL_R = 9;
/** The trail: where the ball was this many milliseconds ago, fainter and smaller each step. */
const TRAIL_MS = [40, 80, 120];

type Phase = "ready" | "run" | "result";

function ChegadaRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<ChegadaTarget>) {
  const { half } = PARAMS[difficulty];
  const total = target.visibleMs + target.hiddenMs;
  const coverX = START + ((FINISH - START) * target.visibleMs) / total;
  const [phase, setPhase] = useState<Phase>("ready");
  /** Milliseconds from arrival to the tap: negative is early. */
  const [delta, setDelta] = useState<number | null>(null);
  const ball = useRef<SVGGElement>(null);
  const trail = useRef<(SVGCircleElement | null)[]>([]);
  const rolling = useRef<ReturnType<typeof roll> | null>(null);
  const startedAt = useRef<number | null>(null);
  // Two taps in one frame must not answer twice.
  const answered = useRef(false);

  const score = closeness(delta === null ? 100 : missPct(delta, target.hiddenMs), half);

  function finish(d: number, tapped: boolean) {
    if (phase !== "run" || answered.current) return;
    answered.current = true;
    rolling.current?.stop();
    const s = closeness(missPct(d, target.hiddenMs), half);
    if (tapped) tick(undefined, true, 0.22);
    chime(s, tapped ? 0.16 : 0.03);
    setDelta(d);
    onSubmit(s);
    setPhase("result");
  }

  function tap(stamp: number) {
    const t0 = startedAt.current;
    if (t0 === null) return;
    // Event times share performance.now()'s clock; fall back to it if a browser disagrees.
    const now = Math.abs(stamp - performance.now()) < 1000 ? stamp : performance.now();
    buzz(10);
    finish(now - t0 - total, true);
  }

  const onTimeout = useEffectEvent(() => finish(Math.max(1200, target.hiddenMs), false));
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if ((e.code !== "Space" && e.key !== "Enter") || e.repeat) return;
    e.preventDefault();
    tap(e.timeStamp);
  });

  // The ball runs on its own clock: one frame loop, no React renders while it moves.
  useEffect(() => {
    if (phase !== "run") return;
    let frame = 0;
    const late = Math.max(1200, target.hiddenMs);
    const xAt = (t: number) => START + (FINISH - START) * Math.min(1, Math.max(0, t) / total);
    // The rumble goes quiet the moment the ball goes under, so sound never tells when it arrives.
    const sound = roll(((FINISH - START) / total) * 1000);
    sound.hide(target.visibleMs / 1000);
    rolling.current = sound;
    const step = (now: number) => {
      if (startedAt.current === null) startedAt.current = now;
      const t = now - startedAt.current;
      const x = xAt(t);
      // Rolling without slipping: it turns by the distance over its radius
      const deg = (((x - START) / BALL_R) * 180) / Math.PI;
      ball.current?.setAttribute("transform", `translate(${x.toFixed(2)} ${LANE_Y}) rotate(${deg.toFixed(1)})`);
      TRAIL_MS.forEach((ms, k) => trail.current[k]?.setAttribute("cx", xAt(t - ms).toFixed(2)));
      if (t > total + late) onTimeout();
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handler);
      sound.stop();
    };
  }, [phase, total, target.hiddenMs, target.visibleMs]);

  if (phase === "ready") {
    return (
      <ReadyPrompt
        text="A bola some atrás da faixa. Toque quando ela cruzar a linha"
        action="Soltar a bola"
        onGo={() => {
          // Wake the audio inside the tap, so phones allow the rumble that follows
          audio();
          startedAt.current = null;
          setPhase("run");
        }}
      />
    );
  }

  if (phase === "result" && delta !== null) {
    // Where the ball really was when you tapped (it never goes past the finish in the picture).
    const at = Math.min(START + (FINISH - START) * Math.min(1.12, (total + delta) / total), W - 12);
    const when = Math.abs(delta) < 5 ? "na hora" : `${fmt2(Math.abs(delta) / 1000)} s ${delta < 0 ? "antes" : "depois"}`;
    return (
      <RoundResult
        score={score}
        isLast={isLast}
        onNext={onNext}
        rows={[
          { label: "Você tocou", value: when },
          { label: "Tempo escondido", value: `${fmt1(target.hiddenMs / 1000)} s` },
        ]}
      >
        <Track coverX={coverX} reverse={target.reverse} revealed>
          <circle cx={FINISH} cy={LANE_Y} r={BALL_R} className="track-ball track-ghost" />
          {/* Your ball rolls in from the start to where it was when you tapped */}
          <circle
            cx={at}
            cy={LANE_Y}
            r={BALL_R}
            className="track-ball track-you"
            style={{ "--from": `${START - at}px` } as CSSProperties}
          />
        </Track>
        <div className="legend small">
          <span><i className="key target" /> chegada</span>
          <span><i className="key guess" /> onde a bola estava</span>
        </div>
      </RoundResult>
    );
  }

  return (
    <div className="tap-area">
      <Track
        coverX={coverX}
        reverse={target.reverse}
        over={
          // A flash along the cover's edge as the ball goes under
          <line
            x1={coverX}
            x2={coverX}
            y1={10}
            y2={78}
            className="track-swallow"
            style={{ animationDelay: `${target.visibleMs}ms` }}
          />
        }
      >
        <circle cx={START} cy={LANE_Y} r={BALL_R} className="track-puff" />
        {TRAIL_MS.map((ms, k) => (
          <circle
            key={ms}
            ref={(el) => {
              trail.current[k] = el;
            }}
            cx={START}
            cy={LANE_Y}
            r={BALL_R * (0.85 - k * 0.15)}
            className="track-trail"
            style={{ opacity: 0.32 - k * 0.1 }}
          />
        ))}
        <g ref={ball} transform={`translate(${START} ${LANE_Y})`}>
          <circle r={BALL_R} className="track-ball" />
          <path d="M-6 -3Q0 3 6 -3" className="track-seam" />
        </g>
      </Track>
      <button
        type="button"
        className="tap-pad"
        onPointerDown={(e) => {
          e.preventDefault();
          tap(e.timeStamp);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
      >
        <span className="tap-pad-label">Chegou</span>
        <span className="small tap-pad-hint">
          toque aqui ou use <kbd>Espaço</kbd>
        </span>
      </button>
    </div>
  );
}

/** The lane: start, the cover the ball disappears behind, and the finish line on top. */
function Track({
  coverX,
  reverse,
  revealed,
  over,
  children,
}: {
  coverX: number;
  reverse: boolean;
  revealed?: boolean;
  /** Drawn above the cover. */
  over?: ReactNode;
  children: ReactNode;
}) {
  return (
    <svg className={`track ${revealed ? "is-revealed" : ""}`} viewBox={`0 0 ${W} 88`} aria-hidden>
      <defs>
        <pattern id="track-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" className="track-cover-bg" />
          <line x1="0" y1="0" x2="0" y2="8" className="track-hatch" />
        </pattern>
      </defs>
      <g transform={reverse ? `translate(${W} 0) scale(-1 1)` : undefined}>
        <line x1={START} x2={W - 8} y1={LANE_Y} y2={LANE_Y} className="track-lane" />
        <line x1={START} x2={START} y1={LANE_Y - 14} y2={LANE_Y + 14} className="track-start" />
        {children}
        <rect x={coverX} y={8} width={W - coverX} height={72} rx={8} className="track-cover" />
        {over}
        <line x1={FINISH} x2={FINISH} y1={6} y2={82} className="track-finish" />
      </g>
    </svg>
  );
}
