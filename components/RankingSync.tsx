"use client";

import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef, useState } from "react";
import { AUTH_ENABLED } from "@/lib/auth";
import { DIFFICULTIES, ROUNDS } from "@/lib/config";
import { useToday } from "@/lib/clock";
import { addDays } from "@/lib/daily";
import { GAMES } from "@/lib/games";
import { markDailySent, useStore } from "@/lib/storage";

/**
 * Sends finished daily challenges to the ranking for signed-in players: right after the
 * last round, or later the same day once they sign in. Only the answers go; the server
 * scores them itself. Each challenge is sent once. Renders nothing.
 */
export function RankingSync() {
  return AUTH_ENABLED ? <ClerkRankingSync /> : null;
}

/** After a failed send (offline, busy server), try again this much later. */
const RETRY_MS = 30_000;

function ClerkRankingSync() {
  const { isSignedIn } = useAuth();
  const store = useStore();
  const today = useToday();
  const [attempt, setAttempt] = useState(0);
  const sending = useRef(new Set<string>());

  useEffect(() => {
    if (!isSignedIn || !store || !today) return;
    let retry: ReturnType<typeof setTimeout> | undefined;
    // Yesterday too: a challenge finished just before midnight can still count for a while.
    for (const day of [today, addDays(today, -1)]) {
      for (const game of GAMES) {
        for (const { id: difficulty } of DIFFICULTIES) {
          const entry = store.daily[game.slug]?.[difficulty]?.[day];
          const answers = entry?.answers;
          // Saves from before the ranking have no answers: those can't be checked, so they stay local.
          if (!entry?.done || entry.sent || !answers || answers.length < ROUNDS || answers.some((a) => a == null)) continue;
          const key = `${game.slug}.${difficulty}.${day}`;
          if (sending.current.has(key)) continue;
          sending.current.add(key);
          fetch("/api/ranking/submit", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ slug: game.slug, difficulty, day, answers }),
          })
            .then((res) => {
              // Recorded, or turned away for good (too late, not valid): done with it.
              if (res.ok || res.status === 400 || res.status === 410) markDailySent(game.slug, difficulty, day);
              else retry ??= setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
            })
            .catch(() => {
              retry ??= setTimeout(() => setAttempt((n) => n + 1), RETRY_MS);
            })
            .finally(() => sending.current.delete(key));
        }
      }
    }
    return () => clearTimeout(retry);
  }, [isSignedIn, store, today, attempt]);

  return null;
}
