"use client";

import { useEffect, useEffectEvent, useState } from "react";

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

/**
 * Keeps something on screen while it animates out. Returns whether to render it and
 * its state for CSS: "open", or "closing" for `exitMs` after `open` turns false.
 */
export function usePresence(open: boolean, exitMs: number) {
  const [prevOpen, setPrevOpen] = useState(open);
  const [closing, setClosing] = useState(false);
  // Adjust state while rendering when `open` flips, as React recommends, rather than in an effect.
  if (open !== prevOpen) {
    setPrevOpen(open);
    setClosing(!open);
  }
  useEffect(() => {
    if (!closing) return;
    const t = setTimeout(() => setClosing(false), exitMs);
    return () => clearTimeout(t);
  }, [closing, exitMs]);
  return { mounted: open || closing, state: open ? ("open" as const) : ("closing" as const) };
}
