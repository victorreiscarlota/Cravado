"use client";

import { MAX_SCORE } from "./config";
import { fmt1, sum, tier } from "./format";

const SQUARE = { great: "🟩", good: "🟨", meh: "🟧", bad: "🟥" } as const;

export function shareText(opts: { gameName: string; puzzle: number; rounds: number[]; path: string }) {
  const squares = opts.rounds.map((s) => SQUARE[tier(s)]).join("");
  const url = `${window.location.host}${opts.path}`;
  return `Cravado #${opts.puzzle} · ${opts.gameName}\n${fmt1(sum(opts.rounds))}/${MAX_SCORE} ${squares}\n${url}`;
}

export type ShareOutcome = "shared" | "copied" | "cancelled" | "failed";

export async function shareResult(text: string): Promise<ShareOutcome> {
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && typeof navigator.share === "function") {
    try {
      await navigator.share({ text });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
}
