// Pure visual marks for Cátedras: geometric drafting seal and mono [SIGLA] keycap.
// Safe on both server and client.

import type { CSSProperties } from "react";
import { GameGlyph } from "@/components/GameGlyph";
import { NavLink } from "@/components/NavLink";
import { catedraTintColor, type CatedraBadgeRef, type CatedraGlyph } from "@/lib/catedra-types";
import type { TintId } from "@/lib/profile";

function RulerGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="8" width="18" height="8" rx="1.5" />
      <line x1="7" y1="8" x2="7" y2="12" />
      <line x1="10.5" y1="8" x2="10.5" y2="11" />
      <line x1="14" y1="8" x2="14" y2="12.5" />
      <line x1="17.5" y1="8" x2="17.5" y2="11" />
    </svg>
  );
}

/** Precision drafting seal for a Cátedra (rounded square well + geometric glyph). */
export function CatedraSeal({
  glyph,
  tint,
  size = 28,
  className = "",
}: {
  glyph: CatedraGlyph;
  tint: TintId;
  size?: number;
  className?: string;
}) {
  const color = catedraTintColor(tint, glyph);
  const inner = Math.round(size * 0.62);
  return (
    <span
      className={`catedra-seal ${className}`}
      style={{ "--cat-color": color, width: size, height: size } as CSSProperties}
      aria-hidden
    >
      {glyph === "regua" ? <RulerGlyph size={inner} /> : <GameGlyph slug={glyph} size={inner} />}
    </span>
  );
}

/** Quiet monospace [SIGLA] keycap with a 2px left tint calibration tick. */
export function CatedraTag({
  catedra,
  linked = true,
  compact = false,
}: {
  catedra: CatedraBadgeRef;
  /** Set false when rendered inside another link (e.g., ranking rows) to never nest <a> tags. */
  linked?: boolean;
  compact?: boolean;
}) {
  const color = catedraTintColor(catedra.tint, catedra.glyph);
  const cls = `catedra-tag num ${compact ? "is-compact" : ""}`;
  const style = { "--cat-color": color } as CSSProperties;

  if (!linked) {
    return (
      <span className={cls} style={style} title={`Cátedra: ${catedra.name}`}>
        {catedra.tag}
      </span>
    );
  }
  return (
    <NavLink
      href={`/catedra/${catedra.slug}`}
      className={`${cls} is-link`}
      style={style}
      title={`Cátedra: ${catedra.name}`}
      aria-label={`Cátedra ${catedra.name} (${catedra.tag})`}
    >
      {catedra.tag}
    </NavLink>
  );
}
