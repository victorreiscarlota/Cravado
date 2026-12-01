import type { CSSProperties } from "react";
import { MAX_SCORE, ROUNDS } from "@/lib/config";
import { fmt1, tier } from "@/lib/format";

// The tick-mark ruler is Cravado's one recurring detail. It shows up wherever
// something is measured: round progress, the day's progress, timers, the pitch
// meter and the result scale. Nowhere else.

/** A ruler split into equal sections. Each cell is "", "current", "filled" or "tier-…". */
export function StepRuler({ cells, className = "" }: { cells: string[]; className?: string }) {
  return (
    <ol className={`steps ${className}`} aria-hidden>
      {cells.map((state, i) => (
        <li key={i} className={`step ruler ${state}`} />
      ))}
    </ol>
  );
}

/** Five rounds, each placed on a 0–10 scale, so you see how close every guess landed. */
export function ResultScale({ scores }: { scores: number[] }) {
  return (
    <figure className="result-scale">
      <ol aria-label={`Pontos por rodada, de 0 a ${MAX_SCORE / ROUNDS}`}>
        {scores.map((s, i) => (
          <li
            key={i}
            className={`scale-row tier-${tier(s)}`}
            style={{ "--v": s / 10, "--i": i } as CSSProperties}
          >
            <span className="scale-label num" aria-hidden>
              {i + 1}
            </span>
            <span className="scale ruler" aria-hidden>
              <i className="scale-fill" />
              <i className="scale-mark" />
            </span>
            <span className="scale-value num">
              <span className="sr-only">Rodada {i + 1}: </span>
              {fmt1(s)}
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="scale-axis num" aria-hidden>
        <span>0</span>
        <span>5</span>
        <span>10</span>
      </figcaption>
    </figure>
  );
}
