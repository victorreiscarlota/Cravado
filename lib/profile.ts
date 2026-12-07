// What a player can change on their profile.
//
// The name and the photo use Clerk's own fields (firstName/lastName and the profile
// image), so they also show in Clerk's account menu. Everything else has no Clerk
// field, so it lives in `unsafeMetadata.perfil`, next to the stats copy.
// Plain data and pure functions, safe on server and client.

import { isAchievementId, MAX_SHOWCASE_BADGES, type AchievementId } from "./achievements";
import { GAMES, type GameSlug } from "./games";

export const NAME_MAX = 40;
export const BIO_MAX = 160;
export const CITY_MAX = 32;
/** Photos larger than this are refused before upload. */
export const PHOTO_MAX_BYTES = 10 * 1024 * 1024;
/** Uploaded photos are cropped to a centred square of this size. */
export const PHOTO_SIZE = 512;

/** Covers are drawn from the games themselves, plus the ruler that runs through the site. */
export const BANNERS = [
  { id: "regua", label: "Régua", game: null },
  { id: "tom", label: "Ondas", game: "tom" },
  { id: "cor", label: "Amostras", game: "cor" },
  { id: "angulo", label: "Ponteiros", game: "angulo" },
  { id: "quantos", label: "Pontos", game: "quantos" },
  { id: "ritmo", label: "Batidas", game: "ritmo" },
  { id: "tempo", label: "Durações", game: "tempo" },
] as const satisfies readonly { id: string; label: string; game: GameSlug | null }[];

export type BannerId = (typeof BANNERS)[number]["id"];

/**
 * The profile's colour: the cover, the ring around the photo, the earned medals.
 * "auto" follows the cover; the rest are the games' own colours plus a graphite.
 */
export const TINTS = [
  { id: "auto", label: "Da capa" },
  { id: "tom", label: "Azul" },
  { id: "cor", label: "Vermelho" },
  { id: "angulo", label: "Verde" },
  { id: "quantos", label: "Amarelo" },
  { id: "ritmo", label: "Petróleo" },
  { id: "tempo", label: "Magenta" },
  { id: "centro", label: "Violeta" },
  { id: "medida", label: "Ocre" },
  { id: "chegada", label: "Oliva" },
  { id: "raro", label: "Framboesa" },
  { id: "grafite", label: "Grafite" },
] as const;

export type TintId = (typeof TINTS)[number]["id"];

/** What the avatar shows when there is no photo. */
export const AVATAR_STYLES = [
  { id: "iniciais", label: "Iniciais" },
  { id: "jogo", label: "Jogo favorito" },
] as const;

export type AvatarStyle = (typeof AVATAR_STYLES)[number]["id"];

export interface ProfileInfo {
  bio: string;
  city: string;
  banner: BannerId;
  tint: TintId;
  avatar: AvatarStyle;
  favorite: GameSlug | null;
  /** The primary earned achievement shown next to the name (kept in sync with `badges[0]`). */
  badge: AchievementId | null;
  /** Up to MAX_SHOWCASE_BADGES earned achievements pinned to the player's badge collection. */
  badges: AchievementId[];
}

export const DEFAULT_PROFILE: ProfileInfo = {
  bio: "",
  city: "",
  banner: "regua",
  tint: "auto",
  avatar: "iniciais",
  favorite: null,
  badge: null,
  badges: [],
};

const oneOf = <T extends string>(list: readonly { id: T }[], v: unknown): v is T =>
  list.some((item) => item.id === v);

const isGame = (v: unknown): v is GameSlug => GAMES.some((g) => g.slug === v);

/** Tidies a bio: no leading or trailing space, at most two line breaks in a row, capped length. */
export const cleanBio = (bio: string) =>
  bio
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, BIO_MAX);

export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
export const cleanCity = (city: string) => city.replace(/\s+/g, " ").trim().slice(0, CITY_MAX);

/** Reads the profile from a Clerk user's metadata, tolerating anything malformed. */
export function readProfile(metadata: Record<string, unknown> | undefined | null): ProfileInfo {
  const raw = (metadata?.perfil ?? {}) as Record<string, unknown>;
  const legacyBadge = isAchievementId(raw.badge) ? raw.badge : null;
  const rawBadges = Array.isArray(raw.badges)
    ? [...new Set(raw.badges.filter(isAchievementId))].slice(0, MAX_SHOWCASE_BADGES)
    : legacyBadge
      ? [legacyBadge]
      : [];
  return {
    bio: typeof raw.bio === "string" ? cleanBio(raw.bio) : DEFAULT_PROFILE.bio,
    city: typeof raw.city === "string" ? cleanCity(raw.city) : DEFAULT_PROFILE.city,
    banner: oneOf(BANNERS, raw.banner) ? raw.banner : DEFAULT_PROFILE.banner,
    tint: oneOf(TINTS, raw.tint) ? raw.tint : DEFAULT_PROFILE.tint,
    avatar: oneOf(AVATAR_STYLES, raw.avatar) ? raw.avatar : DEFAULT_PROFILE.avatar,
    favorite: isGame(raw.favorite) ? raw.favorite : null,
    badge: rawBadges[0] ?? null,
    badges: rawBadges,
  };
}

/** The CSS colour for a tint. "auto" takes the cover's game colour; the ruler cover takes the site accent. */
export function tintColor(tint: TintId, banner: BannerId): string {
  if (tint === "grafite") return "var(--ink-2)";
  if (tint !== "auto") return `var(--${tint})`;
  const game = BANNERS.find((b) => b.id === banner)?.game;
  return game ? `var(--${game})` : "var(--accent)";
}

/** Splits a typed name into Clerk's first and last name: the first word, then the rest. */
export function splitName(name: string): { firstName: string; lastName: string } {
  const [first = "", ...rest] = cleanName(name).split(" ");
  return { firstName: first, lastName: rest.join(" ") };
}

/** "Ana Clara Souza" → "AS"; "ana" → "A". */
export function initials(name: string): string {
  const words = cleanName(name).split(" ").filter(Boolean);
  if (!words.length) return "";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toLocaleUpperCase("pt-BR");
}
