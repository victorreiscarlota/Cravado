"use client";

import { Expand, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import type { GameSlug } from "@/lib/games";

/**
 * Profile avatar with a click-to-enlarge photo lightbox when the player has a photo.
 * Falls back to a plain non-interactive Avatar when only initials or a game glyph are shown.
 */
export function ProfileAvatar({
  src,
  name,
  glyph,
  className = "profile-avatar",
}: {
  src?: string | null;
  name: string;
  glyph?: GameSlug | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  if (!src) {
    return <Avatar src={null} name={name} glyph={glyph} className={className} />;
  }

  return (
    <>
      <button
        type="button"
        className="profile-avatar-btn"
        aria-label={`Ver foto de perfil de ${name}`}
        onClick={() => setOpen(true)}
      >
        <Avatar src={src} name={name} glyph={glyph} className={className} />
        <span className="profile-avatar-hint" aria-hidden>
          <Expand size={18} strokeWidth={1.75} />
        </span>
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          className="photo-lightbox"
          aria-label={`Foto de perfil de ${name}`}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            if (e.target === dialogRef.current) setOpen(false);
          }}
        >
          <div className="photo-lightbox-card">
            <div className="photo-lightbox-head">
              <span className="photo-lightbox-name">{name}</span>
              <button
                type="button"
                className="icon-button photo-lightbox-close"
                aria-label="Fechar foto"
                onClick={() => setOpen(false)}
              >
                <X size={18} strokeWidth={1.75} aria-hidden />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element -- Clerk image URL, displayed at full uploaded size */}
            <img src={src} alt={`Foto de perfil de ${name}`} className="photo-lightbox-img" />
          </div>
        </dialog>
      )}
    </>
  );
}
