"use client";

import { ChevronRight, Plus, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { SignInPrompt } from "@/components/Account";
import { CatedraEditor } from "@/components/CatedraEditor";
import { CatedraSeal, CatedraTag } from "@/components/CatedraMark";
import { NavLink } from "@/components/NavLink";
import { CATEDRA_MAX_MEMBERS, type CatedraPublic } from "@/lib/catedra-types";
import { plural } from "@/lib/format";

function normalize(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .trim();
}

export function CatedraDirectory({
  initialCatedras,
  myCatedra,
  signedIn,
  optedIn,
}: {
  initialCatedras: CatedraPublic[];
  myCatedra: CatedraPublic | null;
  signedIn: boolean;
  optedIn: boolean;
}) {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const q = normalize(query);
    if (!q) return initialCatedras;
    return initialCatedras.filter((c) => normalize(c.name).includes(q) || normalize(c.tag).includes(q));
  }, [initialCatedras, query]);

  return (
    <div className="catedras-dir">
      <section className="catedra-mine-banner">
        {myCatedra ? (
          <>
            <div className="catedra-mine-who">
              <CatedraSeal glyph={myCatedra.glyph} tint={myCatedra.tint} size={40} />
              <div>
                <p className="small muted">Sua cátedra</p>
                <div className="catedra-mine-title">
                  <strong>{myCatedra.name}</strong>
                  <CatedraTag catedra={myCatedra} linked={false} />
                </div>
              </div>
            </div>
            <NavLink href={`/catedra/${myCatedra.slug}`} className="btn">
              Abrir cátedra
            </NavLink>
          </>
        ) : signedIn ? (
          <>
            <div className="catedra-mine-who">
              <CatedraSeal glyph="regua" tint="auto" size={40} />
              <div>
                <strong>Reúna seus colegas</strong>
                <p className="small muted">
                  Crie uma cátedra com selo e sigla próprios para disputar o placar diário em grupo.
                </p>
              </div>
            </div>
            <button type="button" className="btn" onClick={() => setCreating(true)}>
              <Plus size={16} strokeWidth={1.8} aria-hidden />
              Criar cátedra
            </button>
          </>
        ) : (
          <>
            <div className="catedra-mine-who">
              <CatedraSeal glyph="regua" tint="auto" size={40} />
              <div>
                <strong>Entre para criar ou participar</strong>
                <p className="small muted">
                  Com conta, seus desafios diários somam para a sua cátedra.
                </p>
              </div>
            </div>
            <SignInPrompt label="Entrar" />
          </>
        )}
      </section>

      <div className="player-search">
        <div className="player-search-field">
          <Search size={16} strokeWidth={1.5} className="player-search-icon" aria-hidden />
          <input
            type="search"
            className="player-search-input"
            value={query}
            placeholder="Buscar cátedra por nome ou sigla"
            aria-label="Buscar cátedra por nome ou sigla"
            maxLength={40}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              className="player-search-clear"
              aria-label="Limpar busca"
              onClick={() => setQuery("")}
            >
              <X size={15} strokeWidth={1.75} aria-hidden />
            </button>
          )}
        </div>
      </div>

      <section className="catedra-list-section">
        <div className="catedra-list-head">
          <h2>Cátedras abertas</h2>
          <span className="small muted num">{plural(filtered.length, "cátedra", "cátedras")}</span>
        </div>

        {filtered.length > 0 ? (
          <ul className="catedra-list">
            {filtered.map((c) => (
              <li key={c.slug} className="catedra-list-item">
                <NavLink href={`/catedra/${c.slug}`} className="catedra-list-link">
                  <CatedraSeal glyph={c.glyph} tint={c.tint} size={36} />
                  <span className="catedra-list-body">
                    <span className="catedra-list-title">
                      <span className="catedra-list-name">{c.name}</span>
                      <CatedraTag catedra={c} linked={false} compact />
                    </span>
                    <span className="small muted catedra-list-motto">
                      {c.motto || "Aberta a novos membros"}
                    </span>
                  </span>
                  <span className="catedra-list-count small muted num">
                    {c.memberCount}/{CATEDRA_MAX_MEMBERS}
                  </span>
                  <ChevronRight size={16} strokeWidth={1.5} className="board-chevron" aria-hidden />
                </NavLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted ranking-empty">
            {query.trim()
              ? "Nenhuma cátedra aberta corresponde à busca."
              : "Nenhuma cátedra aberta ainda. Seja o primeiro titular a fundar uma."}
          </p>
        )}
      </section>

      {creating && (
        <CatedraEditor mode="create" optedIn={optedIn} onClose={() => setCreating(false)} />
      )}
    </div>
  );
}
