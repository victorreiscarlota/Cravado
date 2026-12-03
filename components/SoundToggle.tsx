"use client";

import { setMuted, tick, useMuted } from "@/lib/audio";

/**
 * Turns every sound on the site on or off. A speaker whose waves pulse out when sound
 * comes on, and fold away behind an X when it goes off.
 */
export function SoundToggle() {
  const muted = useMuted();
  return (
    <button
      type="button"
      className="icon-button sound-toggle"
      aria-label="Sons"
      aria-pressed={!muted}
      title={muted ? "Ligar sons" : "Desligar sons"}
      data-muted={muted || undefined}
      onClick={() => {
        setMuted(!muted);
        // A small tick to confirm, which also wakes the audio inside the tap on phones
        if (muted) tick(undefined, true, 0.18);
      }}
    >
      <svg
        className="sound-icon"
        width={18}
        height={18}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path className="sp-body" d="M4 9.5h3l4.5-4v13L7 14.5H4z" />
        <path className="sp-wave" d="M15 9.5a3.5 3.5 0 0 1 0 5" />
        <path className="sp-wave sp-wave-2" d="M17.8 6.8a7.5 7.5 0 0 1 0 10.4" />
        <path className="sp-x" d="M15.5 9.5l5 5m0-5-5 5" pathLength={1} />
      </svg>
    </button>
  );
}
