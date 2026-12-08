// Pure types, constants, and validation for Cátedras (academic player groups).
// Safe on both server and client.

import { GAMES, type GameSlug } from "./games";
import { BANNERS, TINTS, type BannerId, type TintId } from "./profile";

export const CATEDRA_NAME_MIN = 3;
export const CATEDRA_NAME_MAX = 28;
export const CATEDRA_TAG_MIN = 2;
export const CATEDRA_TAG_MAX = 4;
export const CATEDRA_MOTTO_MAX = 120;
export const CATEDRA_MAX_MEMBERS = 25;
/** Minimum active members on a given day before a Cátedra ranks on the public board. */
export const CATEDRA_MIN_RANK_ACTIVE = 3;
/** Top N member scores averaged for a Cátedra's daily ranking score. */
export const CATEDRA_TOP_N = 5;

export type CatedraGlyph = GameSlug | "regua";

export const CATEDRA_GLYPHS: readonly { id: CatedraGlyph; label: string }[] = [
  { id: "regua", label: "Régua" },
  ...GAMES.map((g) => ({ id: g.slug as CatedraGlyph, label: g.name })),
];

export interface CatedraPublic {
  slug: string;
  name: string;
  tag: string;
  glyph: CatedraGlyph;
  tint: TintId;
  banner: BannerId;
  motto: string;
  ownerId: string;
  open: boolean;
  memberCount: number;
  createdAt: number;
}

export interface CatedraFull extends CatedraPublic {
  inviteCode: string;
}

export interface CatedraBadgeRef {
  slug: string;
  name: string;
  tag: string;
  tint: TintId;
  glyph: CatedraGlyph;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,31}$/;
const INVITE_CODE_RE = /^[A-Z0-9]{6,12}$/;

export const isValidCatedraSlug = (slug: string): boolean => SLUG_RE.test(slug);
export const isValidInviteCode = (code: string): boolean => INVITE_CODE_RE.test(code);
export const isCatedraGlyph = (v: unknown): v is CatedraGlyph => CATEDRA_GLYPHS.some((g) => g.id === v);
export const isBannerId = (v: unknown): v is BannerId => BANNERS.some((b) => b.id === v);
export const isTintId = (v: unknown): v is TintId => TINTS.some((t) => t.id === v);

export const cleanCatedraName = (raw: string): string =>
  raw.replace(/\s+/g, " ").trim().slice(0, CATEDRA_NAME_MAX);

export const cleanCatedraTag = (raw: string): string =>
  raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CATEDRA_TAG_MAX);

export const cleanCatedraMotto = (raw: string): string =>
  raw.replace(/\s+/g, " ").trim().slice(0, CATEDRA_MOTTO_MAX);

/** Builds a clean URL slug from a Cátedra name ("Cátedra de Tom" -> "catedra-de-tom"). */
export function slugifyCatedra(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32)
    .replace(/-+$/, "");
  return base;
}

/** CSS accent color for a Cátedra tint, falling back to site accent for "auto". */
export function catedraTintColor(tint: TintId, glyph: CatedraGlyph): string {
  if (tint === "grafite") return "var(--ink-2)";
  if (tint !== "auto") return `var(--${tint})`;
  return glyph === "regua" ? "var(--accent)" : `var(--${glyph})`;
}
