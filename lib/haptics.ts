"use client";

/** A tiny vibration on phones that support it (Android). Silently does nothing elsewhere. */
export function buzz(ms = 8) {
  try {
    if (window.matchMedia("(pointer: coarse)").matches) navigator.vibrate?.(ms);
  } catch {
    // Not supported: no haptics.
  }
}
