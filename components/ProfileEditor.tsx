"use client";

import type { useUser } from "@clerk/nextjs";
import { Ban, Camera, X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
  type PointerEvent,
} from "react";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip, BadgeSeal } from "@/components/Medals";
import { MAX_SHOWCASE_BADGES, showcaseBadges, type Achievement, type AchievementId } from "@/lib/achievements";
import { GAMES, type GameSlug } from "@/lib/games";
import {
  AVATAR_STYLES,
  BANNERS,
  BIO_MAX,
  CITY_MAX,
  NAME_MAX,
  PHOTO_MAX_BYTES,
  PHOTO_SIZE,
  TINTS,
  cleanBio,
  cleanCity,
  cleanName,
  readProfile,
  splitName,
  tintColor,
  type ProfileInfo,
} from "@/lib/profile";

export type ClerkUser = NonNullable<ReturnType<typeof useUser>["user"]>;

/** How long the window takes to animate out; matches editor-out and sheet-out in globals.css. */
const EXIT_MS = 220;
/** On phones, a pull down past this distance (or a quick flick) dismisses the sheet. */
const DISMISS_PX = 120;
const DISMISS_SPEED = 0.5;

const TABS = [
  { id: "perfil", label: "Perfil" },
  { id: "visual", label: "Visual" },
  { id: "destaques", label: "Destaques" },
] as const;
type Tab = (typeof TABS)[number]["id"];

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

/**
 * The "Editar perfil" window: a live preview on top, then three tabs.
 * The photo and name go to Clerk's own fields; everything else to the account's metadata.
 */
export function ProfileEditor({
  user,
  medals,
  onClose,
}: {
  user: ClerkUser;
  medals: Achievement[];
  onClose: () => void;
}) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const pressedBackdrop = useRef(false);
  const drag = useRef<{ y: number; t: number; dy: number } | null>(null);

  const saved = readProfile(user.unsafeMetadata);
  const savedName = cleanName(user.fullName ?? "");
  const [tab, setTab] = useState<Tab>("perfil");
  const [name, setName] = useState(savedName);
  const [info, setInfo] = useState<ProfileInfo>(saved);
  const [photo, setPhoto] = useState<Photo>({ kind: "keep" });
  const [saving, setSaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof ProfileInfo>(key: K, value: ProfileInfo[K]) => setInfo((i) => ({ ...i, [key]: value }));
  const earned = medals.filter((m) => m.earned);
  const selectedBadges = showcaseBadges(medals, info.badges);

  function toggleBadge(id: AchievementId) {
    setInfo((cur) => {
      const has = cur.badges.includes(id);
      const next = has
        ? cur.badges.filter((b) => b !== id)
        : cur.badges.length < MAX_SHOWCASE_BADGES
          ? [...cur.badges, id]
          : cur.badges;
      return { ...cur, badges: next, badge: next[0] ?? null };
    });
  }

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
    const next: ProfileInfo = { ...info, bio: cleanBio(info.bio), city: cleanCity(info.city) };
    let step: "photo" | "rest" = "photo";
    try {
      if (photo.kind === "new") await user.setProfileImage({ file: photo.blob });
      if (photo.kind === "remove") await user.setProfileImage({ file: null });
      step = "rest";
      if (nextName !== savedName) await user.update(splitName(nextName));
      if (JSON.stringify(next) !== JSON.stringify(saved)) {
        // Deep-merged: a null favourite or badge removes the key.
        await user.updateMetadata({ unsafeMetadata: { perfil: { ...next } } });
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

  const tabIndex = TABS.findIndex((t) => t.id === tab);
  const pf = tintColor(info.tint, info.banner);

  return (
    <dialog
      ref={dialogRef}
      className={`editor ${closing ? "is-closing" : ""}`}
      style={{ "--pf": pf } as CSSProperties}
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
          {/* Live preview: everything below changes it as you go */}
          <div className="editor-preview">
            <div className="editor-banner">
              <Banner id={info.banner} tint={info.tint} key={`${info.banner}-${info.tint}`} />
            </div>
            <button type="button" className="editor-photo" onClick={() => fileRef.current?.click()} aria-label="Trocar foto">
              <Avatar
                src={photoSrc}
                name={name || savedName}
                glyph={info.avatar === "jogo" ? info.favorite : null}
                className="editor-avatar"
              />
              <span className="editor-photo-badge" aria-hidden>
                <Camera size={16} strokeWidth={1.5} />
              </span>
            </button>
            <div className="editor-preview-name">
              <strong>{cleanName(name) || "Seu nome"}</strong>
              {selectedBadges.length > 0 && (
                <span className="editor-preview-badges">
                  {selectedBadges.map((b) => (
                    <BadgeChip key={b.id} badge={b} size={13} />
                  ))}
                </span>
              )}
            </div>
          </div>

          <div
            className="seg editor-tabs"
            role="tablist"
            aria-label="Partes do perfil"
            style={{ "--active": tabIndex, "--count": TABS.length } as CSSProperties}
          >
            <span className="seg-thumb" aria-hidden />
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${id}-tab-${t.id}`}
                aria-selected={tab === t.id}
                aria-controls={`${id}-panel`}
                className="seg-option"
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="editor-panel" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} key={tab}>
            {tab === "perfil" && (
              <>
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
                </div>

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
                      {info.bio.length}/{BIO_MAX}
                    </span>
                  </span>
                  <textarea
                    className="input textarea"
                    value={info.bio}
                    onChange={(e) => set("bio", e.target.value)}
                    maxLength={BIO_MAX}
                    rows={3}
                    placeholder="Ouvido bom, olho nem tanto"
                  />
                </label>

                <label className="editor-field">
                  <span className="editor-label">Cidade</span>
                  <input
                    className="input"
                    value={info.city}
                    onChange={(e) => set("city", e.target.value)}
                    maxLength={CITY_MAX}
                    autoComplete="address-level2"
                    placeholder="Opcional"
                  />
                </label>
              </>
            )}

            {tab === "visual" && (
              <>
                <fieldset className="editor-field">
                  <legend className="editor-label">Capa</legend>
                  <div className="banner-options">
                    {BANNERS.map((b) => (
                      <label key={b.id} className="banner-option">
                        <input
                          type="radio"
                          name={`${id}-banner`}
                          checked={info.banner === b.id}
                          onChange={() => set("banner", b.id)}
                          className="sr-only"
                        />
                        <span className="banner-option-art">
                          <Banner id={b.id} tint={info.tint} thumb />
                        </span>
                        <span className="banner-option-label">{b.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="editor-field">
                  <legend className="editor-label">Cor</legend>
                  <div className="tint-options">
                    {TINTS.map((t) => (
                      <label key={t.id} className="tint-option" title={t.label}>
                        <input
                          type="radio"
                          name={`${id}-tint`}
                          checked={info.tint === t.id}
                          onChange={() => set("tint", t.id)}
                          className="sr-only"
                        />
                        <span
                          className={`tint-dot ${t.id === "auto" ? "is-auto" : ""}`}
                          style={{ "--c": tintColor(t.id, info.banner) } as CSSProperties}
                          aria-hidden
                        />
                        <span className="tint-label">{t.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <fieldset className="editor-field">
                  <legend className="editor-label">Sem foto, mostrar</legend>
                  <div className="chip-options">
                    {AVATAR_STYLES.map((a) => (
                      <label key={a.id} className="chip-option">
                        <input
                          type="radio"
                          name={`${id}-avatar`}
                          checked={info.avatar === a.id}
                          onChange={() => set("avatar", a.id)}
                          className="sr-only"
                        />
                        <span>{a.label}</span>
                      </label>
                    ))}
                  </div>
                  {info.avatar === "jogo" && !info.favorite && (
                    <p className="small muted editor-hint">Escolha um jogo favorito em Destaques</p>
                  )}
                </fieldset>
              </>
            )}

            {tab === "destaques" && (
              <>
                <fieldset className="editor-field">
                  <legend className="editor-label">Jogo favorito</legend>
                  <div className="game-options">
                    <GameOption
                      name={`${id}-favorite`}
                      checked={info.favorite === null}
                      onPick={() => set("favorite", null)}
                      label="Nenhum"
                    />
                    {GAMES.map((g) => (
                      <GameOption
                        key={g.slug}
                        name={`${id}-favorite`}
                        slug={g.slug}
                        checked={info.favorite === g.slug}
                        onPick={() => set("favorite", g.slug)}
                        label={g.name}
                      />
                    ))}
                  </div>
                </fieldset>

                <fieldset className="editor-field">
                  <legend className="editor-label">
                    Coleção de insígnias ({info.badges.length}/{MAX_SHOWCASE_BADGES})
                  </legend>
                  {earned.length ? (
                    <>
                      <p className="small muted editor-hint">
                        Escolha até {MAX_SHOWCASE_BADGES} conquistas para exibir no perfil e no ranking (ou deixe vazio para mostrar suas mais raras automaticamente).
                      </p>
                      <div className="chip-options">
                        {earned.map((m) => {
                          const checked = info.badges.includes(m.id);
                          const maxed = !checked && info.badges.length >= MAX_SHOWCASE_BADGES;
                          return (
                            <label key={m.id} className="chip-option" data-rarity={m.rarity}>
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={maxed}
                                onChange={() => toggleBadge(m.id)}
                                className="sr-only"
                              />
                              <span>
                                <BadgeSeal id={m.id} rarity={m.rarity} size={22} />
                                {m.title}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <p className="small muted editor-hint">Termine um desafio para ganhar a primeira</p>
                  )}
                </fieldset>
              </>
            )}
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={pick}
          />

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

function GameOption({
  name,
  slug,
  checked,
  onPick,
  label,
}: {
  name: string;
  slug?: GameSlug;
  checked: boolean;
  onPick: () => void;
  label: string;
}) {
  return (
    <label className="game-option" data-game={slug}>
      <input type="radio" name={name} checked={checked} onChange={onPick} className="sr-only" />
      <span className="game-option-icon" aria-hidden>
        {slug ? <GameGlyph slug={slug} size={24} /> : <Ban size={20} strokeWidth={1.5} />}
      </span>
      <span className="game-option-label">{label}</span>
    </label>
  );
}
