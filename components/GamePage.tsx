import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdSlot } from "@/components/AdSlot";
import { GameGlyph } from "@/components/GameGlyph";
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

/** Server-rendered frame around each game: title, the interactive shell, and the text below it. */
export function GamePage({ slug, children }: { slug: GameSlug; children: ReactNode }) {
  const game = getGame(slug);
  const others = GAMES.filter((g) => g.slug !== slug);

  return (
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

        <section className="about">
          <h2>Sobre o {game.name}</h2>
          {game.about.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>

        <AdSlot slot="game" />

        <section className="more">
          <h2>Outros jogos de hoje</h2>
          <ul className="more-list">
            {others.map((g) => (
              <li key={g.slug}>
                <Link href={`/${g.slug}`} className="more-link" data-game={g.slug}>
                  <GameGlyph slug={g.slug} size={24} />
                  <span className="more-text">
                    <span className="more-name">{g.name}</span>
                    <span className="small muted">{g.short}</span>
                  </span>
                  <ArrowRight className="more-arrow" size={18} strokeWidth={1.5} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
