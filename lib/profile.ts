// What a player can change on their profile.
//
// The name and the photo use Clerk's own fields (firstName/lastName and the profile
// image), so they also show in Clerk's account menu. The bio and the cover have no
// Clerk field, so they live in `unsafeMetadata.perfil`, next to the stats copy.
// Plain data and pure functions, safe on server and client.

import type { GameSlug } from "./games";

export const NAME_MAX = 40;
export const BIO_MAX = 160;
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

export interface ProfileInfo {
  bio: string;
  banner: BannerId;
}

export const DEFAULT_PROFILE: ProfileInfo = { bio: "", banner: "regua" };

const isBanner = (v: unknown): v is BannerId => BANNERS.some((b) => b.id === v);

/** Tidies a bio: no leading or trailing space, at most two line breaks in a row, capped length. */
export const cleanBio = (bio: string) =>
  bio
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, BIO_MAX);

export const cleanName = (name: string) => name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

/** Reads the profile from a Clerk user's metadata, tolerating anything malformed. */
export function readProfile(metadata: Record<string, unknown> | undefined | null): ProfileInfo {
  const raw = metadata?.perfil as Partial<ProfileInfo> | undefined;
  return {
    bio: typeof raw?.bio === "string" ? cleanBio(raw.bio) : DEFAULT_PROFILE.bio,
    banner: isBanner(raw?.banner) ? raw.banner : DEFAULT_PROFILE.banner,
  };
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
