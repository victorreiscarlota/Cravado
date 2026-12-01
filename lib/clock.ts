"use client";

import { useSyncExternalStore } from "react";
import { dateKey } from "./daily";

// Time is read only in the browser. On the server these hooks return null, so
// prerendered HTML never bakes in a date.

function subscribeSlow(cb: () => void) {
  const id = setInterval(cb, 20_000);
  document.addEventListener("visibilitychange", cb);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
  };
}

function subscribeSecond(cb: () => void) {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
}

const todaySnapshot = () => dateKey();
const secondSnapshot = () => Math.floor(Date.now() / 1000);
const serverNull = () => null;

/** Today's challenge key (`YYYY-MM-DD`, Brasília), or null before hydration. */
export function useToday(): string | null {
  return useSyncExternalStore(subscribeSlow, todaySnapshot, serverNull);
}

/** Current Unix time in whole seconds, ticking once a second. */
export function useNowSeconds(): number | null {
  return useSyncExternalStore(subscribeSecond, secondSnapshot, serverNull);
}
