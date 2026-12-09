"use client";

import { useState, type CSSProperties } from "react";
import { BadgeSeal, RarityTag } from "@/components/Medals";
import { RARITY_META, type Achievement } from "@/lib/achievements";

const INITIAL_SEALS = 6;

/**
 * Compact stamped seal strip for earned rare, epic, and legendary badges.
 * Hovering a seal reveals how it was earned; collections over 8 collapse cleanly.
 */
export function BadgeCollection({
  badges,
  emptyText = "Sem insígnias raras ainda",
}: {
  badges: Achievement[];
  emptyText?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  const counts = {
    lendario: badges.filter((b) => b.rarity === "lendario").length,
    epico: badges.filter((b) => b.rarity === "epico").length,
    raro: badges.filter((b) => b.rarity === "raro").length,
  };

  const shown = expanded ? badges : badges.slice(0, INITIAL_SEALS);
  const hiddenCount = badges.length - shown.length;

  return (
    <div className="badge-collection">
      <div className="badge-collection-summary small">
        {(["lendario", "epico", "raro"] as const).map((r) => (
          <span key={r} className="rarity-count" data-rarity={r}>
            <span className="rarity-dot" aria-hidden />
            <span className="num">{counts[r]}</span> {RARITY_META[r].label}
          </span>
        ))}
      </div>
      {badges.length > 0 ? (
        <>
          <ul className="badge-rack" aria-label="Coleção de insígnias">
            {shown.map((b, i) => (
              <li
                key={b.id}
                className="badge-card"
                data-rarity={b.rarity}
                style={{ "--i": Math.min(i, 5) } as CSSProperties}
                title={`${b.title} — ${b.goalText}`}
              >
                <span className="badge-card-emblem">
                  <BadgeSeal id={b.id} rarity={b.rarity} size={36} />
                </span>
                <span className="badge-card-info">
                  <span className="badge-card-title">{b.title}</span>
                  <span className="badge-card-sub">
                    <span className="badge-card-rarity">
                      <RarityTag rarity={b.rarity} />
                    </span>
                    <span className="badge-card-goal" aria-hidden>
                      {b.goalText}
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {badges.length > INITIAL_SEALS && (
            <div className="medal-more-row">
              <button type="button" className="medal-more-btn" onClick={() => setExpanded((e) => !e)}>
                {expanded ? "Mostrar menos" : `Ver todas (${badges.length})`}
                {!expanded && hiddenCount > 0 && <span className="sr-only"> — mais {hiddenCount}</span>}
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="small muted badge-collection-empty">{emptyText}</p>
      )}
    </div>
  );
}
