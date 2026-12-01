"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { GAMES } from "@/lib/games";
import { GameGlyph } from "@/components/GameGlyph";
import { useDismiss } from "@/components/hooks";

/** Game links: inline on wide screens, one menu button on phones. */
export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), root);

  const links = GAMES.map((g) => {
    const current = pathname === `/${g.slug}`;
    return (
      <Link
        key={g.slug}
        href={`/${g.slug}`}
        className="nav-link"
        data-game={g.slug}
        aria-current={current ? "page" : undefined}
        onClick={() => setOpen(false)}
      >
        <GameGlyph slug={g.slug} size={18} className="nav-glyph" />
        {g.name}
      </Link>
    );
  });

  return (
    <div className="site-nav" ref={root}>
      <nav className="nav-inline" aria-label="Jogos">
        {links}
      </nav>
      <button
        type="button"
        className="icon-button nav-toggle"
        aria-expanded={open}
        aria-controls="nav-menu"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <X size={18} strokeWidth={1.5} aria-hidden /> : <Menu size={18} strokeWidth={1.5} aria-hidden />}
        <span>Jogos</span>
      </button>
      {open && (
        <nav id="nav-menu" className="popover nav-menu" aria-label="Jogos">
          {links}
        </nav>
      )}
    </div>
  );
}
