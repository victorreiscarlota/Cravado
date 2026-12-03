import type { CSSProperties } from "react";

/**
 * The first screen of a visit: the wordmark builds itself on a ruler and the dot lands
 * like a dart. Pure CSS (see "Preloader" in globals.css), shown once per session.
 */
export function Preloader() {
  return (
    <div className="preloader" aria-hidden>
      <div className="pl-mark">
        <span className="pl-word">
          {"cravado".split("").map((ch, i) => (
            <span key={i} className="pl-letter" style={{ "--i": i } as CSSProperties}>
              {ch}
            </span>
          ))}
          <span className="pl-hit">
            <span className="pl-ring" />
            <span className="pl-ring" />
            <span className="pl-dot" />
          </span>
        </span>
        <span className="ruler pl-ruler" />
      </div>
    </div>
  );
}
