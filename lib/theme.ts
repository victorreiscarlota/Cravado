"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY, THEMES, type ThemeId } from "./config";

const ids = THEMES.map((t) => t.id);
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function current(): ThemeId {
  const t = document.documentElement.getAttribute("data-theme") as ThemeId | null;
  return t && ids.includes(t) ? t : DEFAULT_THEME;
}

export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribe, current, () => DEFAULT_THEME);
}

/** Keeps the phone's browser bar the same colour as the page. */
export function syncThemeColor(id: ThemeId) {
  const color = THEMES.find((t) => t.id === id)?.swatch[0];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (color && meta) meta.setAttribute("content", color);
}

export function setTheme(id: ThemeId) {
  document.documentElement.setAttribute("data-theme", id);
  syncThemeColor(id);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    // Storage blocked: the theme still applies for this visit.
  }
  listeners.forEach((l) => l());
}
