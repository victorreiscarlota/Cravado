"use client";

import { dateKey } from "@/lib/daily";

const ID_KEY = "cravado:anon";
const SENT_KEY = "cravado:played";

/**
 * Counts this browser among today's players, once a day, when it plays a round. The id is
 * random and anonymous; see lib/players.ts. Quietly does nothing if storage is unavailable.
 */
export function markPlayed() {
  try {
    const day = dateKey();
    if (localStorage.getItem(SENT_KEY) === day) return;
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(ID_KEY, id);
    }
    localStorage.setItem(SENT_KEY, day);
    void fetch("/api/players", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
      keepalive: true,
    }).catch(() => localStorage.removeItem(SENT_KEY));
  } catch {
    // Private mode or blocked storage: this visit just isn't counted
  }
}
