import { ChevronDown } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdSlot } from "@/components/AdSlot";
import { GameGlyph } from "@/components/GameGlyph";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { GAMES, getGame, type GameSlug } from "@/lib/games";

/** Card copy has no final period; meta descriptions read as full sentences. */
const sentence = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);

export function gameMetadata(slug: GameSlug): Metadata {
  const g = getGame(slug);
  return {
    title: g.seoTitle,
    description: `${sentence(g.short)} Um desafio novo todo dia no Cravado.`,
    alternates: { canonical: `/${slug}` },
    openGraph: { title: `${g.name} · Cravado`, description: g.short, url: `/${slug}` },
  };
}

/** Server-rendered frame around each game: the title, the interactive shell, then the folded "about" and the other games. */
export function GamePage({ slug, children }: { slug: GameSlug; children: ReactNode }) {
  const game = getGame(slug);
  const others = GAMES.filter((g) => g.slug !== slug);

  return (
    <PageTransition>
    <div className="game-page" data-game={slug}>
      <div className="wrap narrow">
        <header className="game-title">
          <GameGlyph slug={slug} size={40} />
          <div>
            <h1 className="display">{game.name}</h1>
            <p className="game-short">{game.short}</p>
          </div>
        </header>

        {children}

        <details className="about">
          <summary>
            Sobre o {game.name}
            <ChevronDown size={18} strokeWidth={1.5} aria-hidden />
          </summary>
          {game.about.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </details>

        <AdSlot slot="game" />

        <section className="more">
          <h2>Outros jogos</h2>
          <ul className="more-list">
            {others.map((g) => (
              <li key={g.slug}>
                <NavLink href={`/${g.slug}`} className="more-link" data-game={g.slug}>
                  <GameGlyph slug={g.slug} size={24} />
                  <span className="more-name">{g.name}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
    </PageTransition>
  );
}
