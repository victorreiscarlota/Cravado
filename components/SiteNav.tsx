"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GAMES } from "@/lib/games";
import { GameGlyph } from "@/components/GameGlyph";
import { NavLink } from "@/components/NavLink";
import { useDismiss, usePresence } from "@/components/hooks";

/** How long the menu takes to animate out; matches menu-out in globals.css. */
const MENU_EXIT_MS = 180;

/**
 * Nine dots, one per game, laid out like the menu. Opening turns them into the close X:
 * the corners fade, the middle row and column join into lines and turn 45°.
 * Each arm draws its three dots as zero-length dashes, so the same path becomes a line.
 */
function GamesIcon() {
  return (
    <svg className="toggle-icon" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      {[
        [5, 5],
        [19, 5],
        [5, 19],
        [19, 19],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} className="ti-corner" cx={x} cy={y} r={1.5} />
      ))}
      <g className="ti-cross">
        {/* A hair over 14 units: a dot exactly on a path's last point isn't drawn */}
        <path className="ti-arm" d="M5 12h14.01" />
        <path className="ti-arm" d="M12 5v14.01" />
      </g>
    </svg>
  );
}

/** Where the marker sits: under a name (inside its padding), in that game's colour; null hides it. */
function placeMarker(row: HTMLElement | null, marker: HTMLElement | null, link: HTMLElement | null) {
  if (!row || !marker) return;
  const links = row.querySelectorAll<HTMLElement>(".row-link");
  const last = links[links.length - 1];
  // The ruler runs under the names only, not across the empty header beside them
  if (last) row.style.setProperty("--ruler-w", `${last.offsetLeft + last.offsetWidth}px`);
  if (!link) {
    marker.removeAttribute("data-on");
    return;
  }
  marker.style.setProperty("--mx", `${link.offsetLeft + 8}px`);
  marker.style.setProperty("--mw", `${link.offsetWidth - 16}px`);
  marker.dataset.game = link.dataset.game;
  marker.setAttribute("data-on", "");
}

/**
 * The games in the header. When all nine names fit beside the wordmark they sit on a
 * ruler, and a marker in the game's colour measures the one you're on. Pointing at
 * another name slides the marker along the ruler to it; letting go slides it back.
 * When the names don't fit (phones, tablets, big text), they all wait behind one menu
 * button instead: never half.
 *
 * The browser decides: the row wraps whatever doesn't fit onto a second line, and an
 * observer notices if any name left the first. That works at any width and text size.
 * The row and the button share one spot, so showing the button never changes the room.
 */
export function SiteNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Picking a game closes the menu at once: the page slide that follows is the animation.
  const [leaving, setLeaving] = useState(false);
  /** Whether all nine names fit in the row; null until the row has been looked at. */
  const [fits, setFits] = useState<boolean | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const row = useRef<HTMLElement>(null);
  const marker = useRef<HTMLSpanElement>(null);

  const isOpen = open && fits !== true;
  const menu = usePresence(isOpen, MENU_EXIT_MS);
  useDismiss(isOpen, () => setOpen(false), root);

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const links = [...el.querySelectorAll(".row-link")];
    const inside = new Map<Element, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) inside.set(e.target, e.intersectionRatio > 0.98);
        setFits(links.every((c) => inside.get(c) !== false));
      },
      { root: el, threshold: [0, 0.5, 0.98, 1] },
    );
    for (const c of links) io.observe(c);
    return () => io.disconnect();
  }, []);

  // The marker rests under the game you're on, and follows when the names change size
  // (fonts loading, text size, window width). It glides only after its first placement.
  // A name being pointed at or focused keeps it, even if the names change size meanwhile.
  useEffect(() => {
    const el = row.current;
    const m = marker.current;
    if (!el || !m || !fits) return;
    const rest = () =>
      placeMarker(
        el,
        m,
        el.querySelector<HTMLElement>(".row-link:is(:hover, :focus-visible)") ??
          el.querySelector<HTMLElement>('.row-link[aria-current="page"]'),
      );
    rest();
    const frame = requestAnimationFrame(() => m.setAttribute("data-ready", ""));
    const ro = new ResizeObserver(rest);
    ro.observe(el);
    el.querySelectorAll(".row-link").forEach((l) => ro.observe(l));
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, [pathname, fits]);

  const restMarker = () =>
    placeMarker(row.current, marker.current, row.current?.querySelector<HTMLElement>('.row-link[aria-current="page"]') ?? null);

  return (
    <div className="site-nav" ref={root}>
      <nav
        className="nav-row"
        ref={row}
        aria-label="Jogos"
        data-fits={fits ? "" : undefined}
        inert={!fits}
        onPointerLeave={restMarker}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) restMarker();
        }}
      >
        {GAMES.map((g) => (
          <NavLink
            key={g.slug}
            href={`/${g.slug}`}
            className="row-link"
            data-game={g.slug}
            aria-current={pathname === `/${g.slug}` ? "page" : undefined}
            onPointerEnter={(e) => placeMarker(row.current, marker.current, e.currentTarget)}
            onFocus={(e) => placeMarker(row.current, marker.current, e.currentTarget)}
          >
            {/* Pops in at the left as the name slides over, inside the link's own room */}
            <GameGlyph slug={g.slug} size={14} className="row-glyph" />
            <span className="row-name">{g.name}</span>
          </NavLink>
        ))}
        <span className="nav-marker" ref={marker} aria-hidden />
      </nav>
      <button
        type="button"
        className="icon-button nav-toggle"
        hidden={fits === true}
        aria-expanded={isOpen}
        aria-controls="nav-menu"
        onClick={() => {
          setLeaving(false);
          setOpen((o) => !o);
        }}
      >
        <GamesIcon />
        <span className="nav-toggle-label">Jogos</span>
      </button>
      {menu.mounted && !(leaving && !isOpen) && (
        <nav id="nav-menu" className="popover nav-menu" data-state={menu.state} aria-label="Jogos">
          {GAMES.map((g, i) => (
            <NavLink
              key={g.slug}
              href={`/${g.slug}`}
              className="nav-link"
              data-game={g.slug}
              style={{ "--n": i } as CSSProperties}
              aria-current={pathname === `/${g.slug}` ? "page" : undefined}
              onClick={() => {
                setLeaving(true);
                setOpen(false);
              }}
            >
              <GameGlyph slug={g.slug} size={18} className="nav-glyph" />
              {g.name}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
