import { UserRound } from "lucide-react";
import { GameGlyph } from "@/components/GameGlyph";
import type { GameSlug } from "@/lib/games";
import { initials } from "@/lib/profile";

/**
 * A round profile picture. Shows the photo when there is one; otherwise the
 * drawing of `glyph` (the favourite game) when given, else the initials of the
 * name, else a quiet person icon. Inside a tinted profile the background picks
 * up the profile's colour (--pf).
 */
export function Avatar({
  src,
  name,
  glyph,
  className = "",
}: {
  src?: string | null;
  name?: string | null;
  glyph?: GameSlug | null;
  className?: string;
}) {
  const letters = name ? initials(name) : "";
  return (
    <span className={`avatar ${className}`} data-game={!src && glyph ? glyph : undefined}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Clerk image URLs and local previews (blob:), no optimisation needed
        <img src={src} alt="" draggable={false} />
      ) : glyph ? (
        <GameGlyph slug={glyph} size={48} className="avatar-glyph" />
      ) : letters ? (
        <span className="avatar-letters" aria-hidden>
          {letters}
        </span>
      ) : (
        <UserRound strokeWidth={1.5} aria-hidden />
      )}
    </span>
  );
}
