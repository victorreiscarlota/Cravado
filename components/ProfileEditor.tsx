"use client";

import type { useUser } from "@clerk/nextjs";
import { Camera, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type PointerEvent } from "react";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import {
  BANNERS,
  BIO_MAX,
  NAME_MAX,
  PHOTO_MAX_BYTES,
  PHOTO_SIZE,
  cleanBio,
  cleanName,
  readProfile,
  splitName,
  type BannerId,
} from "@/lib/profile";

export type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;

/** How long the window takes to animate out; matches editor-out and sheet-out in globals.css. */
const EXIT_MS = 220;
/** On phones, a pull down past this distance (or a quick flick) dismisses the sheet. */
const DISMISS_PX = 120;
const DISMISS_SPEED = 0.5;

type Photo = { kind: "keep" } | { kind: "new"; blob: Blob; url: string } | { kind: "remove" };

/** Crops a picked image to a centred square and shrinks it, so uploads are small and avatars line up. */
async function squarePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const size = Math.min(PHOTO_SIZE, side);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode failed"))), "image/jpeg", 0.9),
  );
}

/** The "Editar perfil" window. Saves the photo and name to Clerk, the bio and cover to the account's metadata. */
export function ProfileEditor({ user, onClose }: { user: ClerkUser; onClose: () => void }) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pressedBackdrop = useRef(false);

  const saved = readProfile(user.unsafeMetadata);
  const savedName = cleanName(user.fullName ?? "");
  const [name, setName] = useState(savedName);
  const [bio, setBio] = useState(saved.bio);
  const [banner, setBanner] = useState<BannerId>(saved.banner);
  const [photo, setPhoto] = useState<Photo>({ kind: "keep" });
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  // Each new preview replaces the last one; free the old object URL.
  useEffect(() => {
    if (photo.kind !== "new") return;
    return () => URL.revokeObjectURL(photo.url);
  }, [photo]);

  /** Plays the exit animation, then unmounts. */
  const dismiss = () => {
    setClosing(true);
    setTimeout(onClose, EXIT_MS);
  };

  const close = () => {
    if (!saving && !closing) dismiss();
  };

  // Phones: drag the top of the sheet down to dismiss it, like a native sheet.
  function dragStart(e: PointerEvent<HTMLElement>) {
    if (saving || closing || !window.matchMedia("(max-width: 560px)").matches) return;
    if ((e.target as HTMLElement).closest("button")) return;
    drag.current = { y: e.clientY, t: e.timeStamp, dy: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    dialogRef.current?.classList.add("is-dragging");
  }

  function dragMove(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    // Pulling up barely moves, pulling down follows the finger.
    const raw = e.clientY - d.y;
    d.dy = raw > 0 ? raw : raw / 8;
    dialogRef.current?.style.setProperty("--drag", `${d.dy}px`);
  }

  function dragEnd(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const el = dialogRef.current;
    el?.classList.remove("is-dragging");
    const speed = d.dy / Math.max(1, e.timeStamp - d.t);
    if (d.dy > DISMISS_PX || speed > DISMISS_SPEED) close();
    else el?.style.setProperty("--drag", "0px");
  }

  const photoSrc = photo.kind === "new" ? photo.url : photo.kind === "remove" ? null : user.hasImage ? user.imageUrl : null;

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("Escolha uma imagem em PNG, JPG ou WebP");
    if (file.size > PHOTO_MAX_BYTES) return setError("Essa imagem passa de 10 MB. Escolha uma menor");
    try {
      const blob = await squarePhoto(file);
      setPhoto({ kind: "new", blob, url: URL.createObjectURL(blob) });
      setError(null);
    } catch {
      setError("Não deu para abrir essa imagem. Tente outra em PNG, JPG ou WebP");
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    const nextName = cleanName(name);
    const nextBio = cleanBio(bio);
    let step: "photo" | "rest" = "photo";
    try {
      if (photo.kind === "new") await user.setProfileImage({ file: photo.blob });
      if (photo.kind === "remove") await user.setProfileImage({ file: null });
      step = "rest";
      if (nextName !== savedName) await user.update(splitName(nextName));
      if (nextBio !== saved.bio || banner !== saved.banner) {
        await user.updateMetadata({ unsafeMetadata: { perfil: { bio: nextBio, banner } } });
      }
      await user.reload();
      dismiss();
    } catch {
      setSaving(false);
      setError(
        step === "photo"
          ? "Não deu para enviar a foto. Tente outra imagem ou tente de novo em instantes"
          : "Não deu para salvar. Confira a conexão e tente de novo",
      );
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={`editor ${closing ? "is-closing" : ""}`}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === dialogRef.current;
      }}
      onClick={(e) => {
        if (pressedBackdrop.current && e.target === dialogRef.current) close();
      }}
    >
      <form className="editor-form" onSubmit={save}>
        <header
          className="editor-head"
          onPointerDown={dragStart}
          onPointerMove={dragMove}
          onPointerUp={dragEnd}
          onPointerCancel={dragEnd}
        >
          <span className="editor-grip" aria-hidden />
          <h2 id={`${id}-title`}>Editar perfil</h2>
          <button type="button" className="icon-button editor-close" onClick={close} aria-label="Fechar">
            <X size={18} strokeWidth={1.5} aria-hidden />
          </button>
        </header>

        <div className="editor-body">
          <div className="editor-preview">
            <div className="editor-banner">
              <Banner id={banner} key={banner} />
            </div>
            <button type="button" className="editor-photo" onClick={() => fileRef.current?.click()} aria-label="Trocar foto">
              <Avatar src={photoSrc} name={name || savedName} className="editor-avatar" />
              <span className="editor-photo-badge" aria-hidden>
                <Camera size={16} strokeWidth={1.5} />
              </span>
            </button>
          </div>

          <div className="editor-photo-actions">
            <button type="button" className="icon-button" onClick={() => fileRef.current?.click()}>
              <Camera size={16} strokeWidth={1.5} aria-hidden />
              {photoSrc ? "Trocar foto" : "Escolher foto"}
            </button>
            {photoSrc && (
              <button type="button" className="link-button" onClick={() => setPhoto({ kind: "remove" })}>
                Remover foto
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={pick}
            />
          </div>

          <fieldset className="editor-field">
            <legend className="editor-label">Capa</legend>
            <div className="banner-options">
              {BANNERS.map((b) => (
                <label key={b.id} className="banner-option">
                  <input
                    type="radio"
                    name={`${id}-banner`}
                    value={b.id}
                    checked={banner === b.id}
                    onChange={() => setBanner(b.id)}
                    className="sr-only"
                  />
                  <span className="banner-option-art">
                    <Banner id={b.id} thumb />
                  </span>
                  <span className="banner-option-label">{b.label}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="editor-field">
            <span className="editor-label">Nome</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={NAME_MAX}
              autoComplete="name"
              placeholder="Como você quer aparecer"
            />
          </label>

          <label className="editor-field">
            <span className="editor-label-row">
              <span className="editor-label">Sobre você</span>
              <span className="num small muted">
                {bio.length}/{BIO_MAX}
              </span>
            </span>
            <textarea
              className="input textarea"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={BIO_MAX}
              rows={3}
              placeholder="Ouvido bom, olho nem tanto. Jogo todo dia no café"
            />
          </label>

          {error && (
            <p className="editor-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="editor-foot">
          <button type="button" className="btn btn-ghost" onClick={close} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? "Salvando…" : "Salvar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
