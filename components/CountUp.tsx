"use client";

import { useEffect, useState } from "react";
import { fmt1 } from "@/lib/format";

/**
 * Counts a number up from zero once, quickly (after `delay` ms, if given). Shows the final
 * value straight away if motion is reduced. `format` prints it; one decimal by default.
 */
export function CountUp({
  value,
  ms = 700,
  delay = 0,
  format = (n: number) => fmt1(Math.round(n * 10) / 10),
}: {
  value: number;
  ms?: number;
  delay?: number;
  format?: (n: number) => string;
}) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reduced ? 0 : ms;
    const wait = reduced ? 0 : delay;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = duration ? Math.min(1, Math.max(0, (now - start - wait) / duration)) : 1;
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(value * eased);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms, delay]);

  return <>{format(shown)}</>;
}
