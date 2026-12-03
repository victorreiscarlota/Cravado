"use client";

import { useEffect } from "react";
import { ADS } from "@/lib/config";

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

/**
 * One responsive AdSense unit. Renders nothing in production until AdSense is
 * configured; in development it shows a placeholder so the layout is visible.
 */
export function AdSlot({ slot, className = "" }: { slot: keyof typeof ADS.slots; className?: string }) {
  const id = ADS.slots[slot];
  const live = Boolean(ADS.client && id);

  useEffect(() => {
    if (!live) return;
    try {
      (window.adsbygoogle = window.adsbygoogle ?? []).push({});
    } catch {
      // Blocked by an ad blocker, or the unit was already filled.
    }
  }, [live]);

  if (!live) {
    if (process.env.NODE_ENV !== "development") return null;
    return (
      <aside className={`ad ${className}`} aria-label="Publicidade">
        <div className="ad-placeholder">Espaço de anúncio · {slot}</div>
      </aside>
    );
  }

  return (
    <aside className={`ad ${className}`} aria-label="Publicidade">
      <span className="ad-label">Publicidade</span>
      <ins
        className="adsbygoogle ad-unit"
        style={{ display: "block" }}
        data-ad-client={ADS.client}
        data-ad-slot={id}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
