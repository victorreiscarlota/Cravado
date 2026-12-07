"use client";

import { ChevronRight, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import { useDismiss } from "@/components/hooks";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import type { Achievement } from "@/lib/achievements";
import { fmt0, fmt1, plural } from "@/lib/format";
import type { GameSlug } from "@/lib/games";

interface SearchPlayer {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
  plays: number;
  average: number;
  earnedCount: number;
}

const MIN_CHARS = 2;

/** Search bar for finding opted-in players by name and opening their public profile. */
export function PlayerSearch() {
  const inputId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{
    forQuery: string;
    players: SearchPlayer[];
    error: string | null;
  }>({ forQuery: "", players: [], error: null });

  const trimmed = query.trim();
  const active = trimmed.length >= MIN_CHARS;
  const loading = active && state.forQuery !== trimmed;

  useDismiss(open, () => setOpen(false), rootRef);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/players/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then(async (res) => {
          if (res.status === 429) {
            setState({ forQuery: trimmed, players: [], error: "Muitas buscas seguidas. Tente novamente em instantes." });
            return;
          }
          if (!res.ok) {
            setState({ forQuery: trimmed, players: [], error: "Não foi possível buscar agora." });
            return;
          }
          const data = (await res.json()) as { players?: SearchPlayer[] };
          setState({ forQuery: trimmed, players: data.players ?? [], error: null });
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setState({ forQuery: trimmed, players: [], error: "Não foi possível buscar agora." });
        });
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active, trimmed]);

  const showPanel = open && active;

  return (
    <div className="player-search" ref={rootRef}>
      <label className="sr-only" htmlFor={inputId}>
        Buscar jogador pelo nome
      </label>
      <div className="player-search-field">
        <Search size={16} strokeWidth={1.5} className="player-search-icon" aria-hidden />
        <input
          id={inputId}
          type="search"
          className="player-search-input"
          value={query}
          placeholder="Buscar jogador público…"
          maxLength={40}
          autoComplete="off"
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
        />
        {query && (
          <button
            type="button"
            className="player-search-clear"
            aria-label="Limpar busca"
            onClick={() => {
              setQuery("");
              setOpen(false);
            }}
          >
            <X size={15} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>

      {showPanel && (
        <div className="player-search-panel" role="region" aria-label="Resultados da busca de jogadores">
          {loading ? (
            <p className="small muted player-search-msg">Buscando…</p>
          ) : state.error ? (
            <p className="small muted player-search-msg">{state.error}</p>
          ) : state.players.length === 0 ? (
            <p className="small muted player-search-msg">Nenhum jogador público encontrado.</p>
          ) : (
            <ul className="player-search-list">
              {state.players.map((p) => (
                <li key={p.id}>
                  <NavLink href={`/perfil/${p.id}`} className="player-search-item" onClick={() => setOpen(false)}>
                    <Avatar src={p.image} name={p.name} glyph={p.glyph} className="board-avatar" />
                    <span className="player-search-info">
                      <span className="player-search-name-row">
                        <span className="player-search-name">{p.name}</span>
                        {p.badges.length > 0 && (
                          <span className="board-badges" aria-label="Insígnias">
                            {p.badges.map((b) => (
                              <BadgeChip key={b.id} badge={b} size={12} compact />
                            ))}
                          </span>
                        )}
                      </span>
                      <span className="small muted player-search-meta">
                        {p.plays > 0
                          ? `${plural(p.plays, "desafio", "desafios")} · média ${fmt1(p.average)} · ${fmt0(p.earnedCount)} ${p.earnedCount === 1 ? "conquista" : "conquistas"}`
                          : `${fmt0(p.earnedCount)} ${p.earnedCount === 1 ? "conquista" : "conquistas"}`}
                      </span>
                    </span>
                    <ChevronRight size={16} strokeWidth={1.5} className="board-chevron" aria-hidden />
                  </NavLink>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
