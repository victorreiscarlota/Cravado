"use client";

import { usePathname } from "next/navigation";
import { useRef, useState, type CSSProperties } from "react";
import { Menu, X } from "lucide-react";
import { GAMES } from "@/lib/games";
import { GameGlyph } from "@/components/GameGlyph";
import { NavLink } from "@/components/NavLink";
import { useDismiss, usePresence } from "@/components/hooks";

/** How long the menu takes to animate out; matches menu-out in globals.css. */
const MENU_EXIT_MS = 180;

/** Game links: inline on wide screens, one menu button on phones. */
export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Picking a game closes the menu at once: the page slide that follows is the animation.
  const [leaving, setLeaving] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = usePresence(open, MENU_EXIT_MS);
  useDismiss(open, () => setOpen(false), root);

  const links = GAMES.map((g, i) => {
    const current = pathname === `/${g.slug}`;
    return (
      <NavLink
        key={g.slug}
        href={`/${g.slug}`}
        className="nav-link"
        data-game={g.slug}
        style={{ "--n": i } as CSSProperties}
        aria-current={current ? "page" : undefined}
        onClick={() => {
          setLeaving(true);
          setOpen(false);
        }}
      >
        <GameGlyph slug={g.slug} size={18} className="nav-glyph" />
        {g.name}
      </NavLink>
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
        onClick={() => {
          setLeaving(false);
          setOpen((o) => !o);
        }}
      >
        <span className="toggle-icon" aria-hidden>
          <Menu size={18} strokeWidth={1.5} />
          <X size={18} strokeWidth={1.5} />
        </span>
        <span>Jogos</span>
      </button>
      {menu.mounted && !(leaving && !open) && (
        <nav id="nav-menu" className="popover nav-menu" data-state={menu.state} aria-label="Jogos">
          {links}
        </nav>
      )}
    </div>
  );
}
