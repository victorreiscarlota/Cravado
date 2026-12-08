"use client";

import { useState } from "react";
import { Medals } from "@/components/Medals";
import { RARITY_META, type Achievement, type AchievementRarity } from "@/lib/achievements";

type MedalFilter = "all" | "earned" | "games" | AchievementRarity;

const INITIAL_VISIBLE = 12;

/** Filterable achievement browser showing the top 12 medals with a clean toggle to inspect all 100. */
export function MedalBrowser({ medals }: { medals: Achievement[] }) {
  const [filter, setFilter] = useState<MedalFilter>("all");
  const [expanded, setExpanded] = useState(false);

  const earnedCount = medals.filter((m) => m.earned).length;
  const gameCount = medals.filter((m) => Boolean(m.game)).length;
  const byRarity = (r: AchievementRarity) => medals.filter((m) => m.rarity === r).length;

  const tabs: { id: MedalFilter; label: string; count: number; rarity?: AchievementRarity }[] = [
    { id: "all", label: "Todas", count: medals.length },
    { id: "earned", label: "Ganhas", count: earnedCount },
    { id: "lendario", label: RARITY_META.lendario.label, count: byRarity("lendario"), rarity: "lendario" },
    { id: "epico", label: RARITY_META.epico.label, count: byRarity("epico"), rarity: "epico" },
    { id: "raro", label: RARITY_META.raro.label, count: byRarity("raro"), rarity: "raro" },
    { id: "comum", label: RARITY_META.comum.label, count: byRarity("comum"), rarity: "comum" },
    { id: "games", label: "Por jogo", count: gameCount },
  ];

  const matching = medals.filter((m) => {
    if (filter === "all") return true;
    if (filter === "earned") return m.earned;
    if (filter === "games") return Boolean(m.game);
    return m.rarity === filter;
  });

  const shown = expanded ? matching : matching.slice(0, INITIAL_VISIBLE);

  return (
    <div className="medal-browser">
      <div className="medal-filters" role="group" aria-label="Filtrar conquistas">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className="medal-filter"
            data-rarity={t.rarity}
            aria-pressed={filter === t.id}
            onClick={() => {
              setFilter(t.id);
              setExpanded(false);
            }}
          >
            {t.rarity && <span className="rarity-dot" aria-hidden />}
            <span>{t.label}</span>
            <span className="num medal-filter-count">{t.count}</span>
          </button>
        ))}
      </div>
      {shown.length > 0 ? (
        <>
          <Medals medals={shown} />
          {matching.length > INITIAL_VISIBLE && (
            <div className="medal-more-row">
              <button type="button" className="medal-more-btn" onClick={() => setExpanded((e) => !e)}>
                {expanded ? "Mostrar menos" : `Ver todas (${matching.length})`}
              </button>
            </div>
          )}
        </>
      ) : (
        <p className="small muted badge-collection-empty">Nenhuma conquista neste filtro</p>
      )}
    </div>
  );
}
