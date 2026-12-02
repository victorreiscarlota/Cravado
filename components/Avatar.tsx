import { UserRound } from "lucide-react";
import { initials } from "@/lib/profile";

/**
 * A round profile picture. Shows the photo when there is one, otherwise the
 * initials of the name, otherwise a quiet person icon.
 */
export function Avatar({ src, name, className = "" }: { src?: string | null; name?: string | null; className?: string }) {
  const letters = name ? initials(name) : "";
  return (
    <span className={`avatar ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- Clerk image URLs and local previews (blob:), no optimisation needed
        <img src={src} alt="" draggable={false} />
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
