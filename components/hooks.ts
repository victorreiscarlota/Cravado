"use client";

import { useEffect, useEffectEvent } from "react";

/** Runs `fn` once, `ms` after `active` becomes true. Cancels if it turns false or the component unmounts. */
export function useAfter(active: boolean, ms: number, fn: () => void) {
  const run = useEffectEvent(fn);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => run(), ms);
    return () => clearTimeout(t);
  }, [active, ms]);
}

/** Closes a popover on a pointer press outside `root` or on Escape. */
export function useDismiss(open: boolean, close: () => void, root: { current: HTMLElement | null }) {
  const onClose = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, root]);
}
