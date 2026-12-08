"use client";

import { RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { notifySocialChanged } from "@/components/AchievementNotifier";
import { Banner } from "@/components/Banner";
import { CatedraSeal } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import {
  CATEDRA_GLYPHS,
  CATEDRA_MOTTO_MAX,
  CATEDRA_NAME_MAX,
  CATEDRA_NAME_MIN,
  CATEDRA_TAG_MAX,
  CATEDRA_TAG_MIN,
  catedraTintColor,
  cleanCatedraTag,
  type CatedraFull,
  type CatedraGlyph,
} from "@/lib/catedra-types";
import { BANNERS, TINTS, type BannerId, type TintId } from "@/lib/profile";

const ERROR_PT: Record<string, string> = {
  "name-short": `O nome precisa de pelo menos ${CATEDRA_NAME_MIN} letras.`,
  "name-invalid": "Escolha um nome com letras ou números.",
  "name-taken": "Já existe uma cátedra com esse nome.",
  "tag-short": `A sigla precisa de ${CATEDRA_TAG_MIN} a ${CATEDRA_TAG_MAX} caracteres.`,
  "already-in-catedra": "Você já participa de uma cátedra. Saia dela antes de criar outra.",
  "opt-in-required": "Confirme que deseja mostrar seu nome no ranking.",
  "slow-down": "Muitas tentativas seguidas. Aguarde um instante.",
  forbidden: "Apenas o titular pode alterar esta cátedra.",
};

export function CatedraEditor({
  mode,
  initial,
  optedIn,
  onClose,
}: {
  mode: "create" | "edit";
  initial?: CatedraFull;
  optedIn: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  const [name, setName] = useState(initial?.name ?? "");
  const [tag, setTag] = useState(initial?.tag ?? "");
  const [motto, setMotto] = useState(initial?.motto ?? "");
  const [glyph, setGlyph] = useState<CatedraGlyph>(initial?.glyph ?? "regua");
  const [tint, setTint] = useState<TintId>(initial?.tint ?? "auto");
  const [banner, setBanner] = useState<BannerId>(initial?.banner ?? "regua");
  const [open, setOpen] = useState(initial?.open ?? true);
  const [optInConfirm, setOptInConfirm] = useState(optedIn);
  const [saving, setSaving] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotatedMsg, setRotatedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (d && !d.open) d.showModal();
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    const cleanedTag = cleanCatedraTag(tag);
    if (trimmedName.length < CATEDRA_NAME_MIN) {
      setError(ERROR_PT["name-short"]);
      return;
    }
    if (cleanedTag.length < CATEDRA_TAG_MIN) {
      setError(ERROR_PT["tag-short"]);
      return;
    }
    if (mode === "create" && !optedIn && !optInConfirm) {
      setError(ERROR_PT["opt-in-required"]);
      return;
    }

    setSaving(true);
    try {
      const url = mode === "create" ? "/api/catedras" : `/api/catedras/${initial!.slug}`;
      const method = mode === "create" ? "POST" : "PATCH";
      const res = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          tag: cleanedTag,
          motto: motto.trim(),
          glyph,
          tint,
          banner,
          open,
          ...(mode === "create" ? { optInConfirm: !optedIn ? optInConfirm : undefined } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { catedra?: CatedraFull; error?: string };
      if (!res.ok || !data.catedra) {
        setError((data.error && ERROR_PT[data.error]) || "Não foi possível salvar agora.");
        return;
      }
      notifySocialChanged();
      onClose();
      if (mode === "create") {
        router.push(`/catedra/${data.catedra.slug}`);
      } else {
        router.refresh();
      }
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setSaving(false);
    }
  }

  async function rotateInviteCode() {
    if (!initial) return;
    setRotating(true);
    setError(null);
    setRotatedMsg(null);
    try {
      const res = await fetch(`/api/catedras/${initial.slug}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rotateInvite: true }),
      });
      if (!res.ok) {
        setError("Não foi possível gerar um novo link.");
        return;
      }
      setRotatedMsg("Novo link de convite gerado. O anterior deixou de valer.");
      router.refresh();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setRotating(false);
    }
  }

  const previewColor = catedraTintColor(tint, glyph);

  return (
    <dialog
      ref={dialogRef}
      className="editor catedra-editor"
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <form className="editor-form" onSubmit={onSubmit} style={{ "--pf": previewColor } as CSSProperties}>
        <header className="editor-head">
          <h2 id={`${id}-title`}>{mode === "create" ? "Criar cátedra" : "Configurar cátedra"}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar">
            <X size={18} strokeWidth={1.6} aria-hidden />
          </button>
        </header>

        <div className="catedra-preview">
          <div className="catedra-preview-banner">
            <Banner id={banner} tint={tint} key={`${banner}-${tint}`} />
          </div>
          <div className="catedra-preview-body">
            <CatedraSeal glyph={glyph} tint={tint} size={40} />
            <div className="catedra-preview-text">
              <div className="catedra-preview-title">
                <strong>{name.trim() || "Nome da cátedra"}</strong>
                <span className="catedra-tag num" style={{ "--cat-color": previewColor } as CSSProperties}>
                  {cleanCatedraTag(tag) || "CRV"}
                </span>
              </div>
              <p className="small muted">{motto.trim() || "Sem lema definido."}</p>
            </div>
          </div>
        </div>

        <div className="editor-body catedra-editor-body">
          <div className="catedra-field-row">
            <label className="editor-field">
              <span>Nome</span>
              <input
                type="text"
                value={name}
                maxLength={CATEDRA_NAME_MAX}
                placeholder="Ex.: Cátedra de Tom"
                required
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="editor-field catedra-field-tag">
              <span>Sigla ({CATEDRA_TAG_MIN}–{CATEDRA_TAG_MAX})</span>
              <input
                type="text"
                className="num"
                value={tag}
                maxLength={CATEDRA_TAG_MAX}
                placeholder="TOM"
                required
                onChange={(e) => setTag(cleanCatedraTag(e.target.value))}
              />
            </label>
          </div>

          <label className="editor-field">
            <span>Lema (opcional)</span>
            <input
              type="text"
              value={motto}
              maxLength={CATEDRA_MOTTO_MAX}
              placeholder="Uma frase curta que define o grupo"
              onChange={(e) => setMotto(e.target.value)}
            />
          </label>

          <fieldset className="catedra-fieldset">
            <legend>Acesso</legend>
            <div className="catedra-access-row">
              <label className={`catedra-radio ${open ? "is-selected" : ""}`}>
                <input type="radio" name="open" checked={open} onChange={() => setOpen(true)} />
                <span>
                  <strong>Aberta</strong>
                  <span className="small muted">Aparece no diretório e qualquer conta pode entrar</span>
                </span>
              </label>
              <label className={`catedra-radio ${!open ? "is-selected" : ""}`}>
                <input type="radio" name="open" checked={!open} onChange={() => setOpen(false)} />
                <span>
                  <strong>Só por convite</strong>
                  <span className="small muted">Entrada por link ou convite do titular</span>
                </span>
              </label>
            </div>
          </fieldset>

          <fieldset className="catedra-fieldset">
            <legend>Selo</legend>
            <div className="catedra-glyph-grid">
              {CATEDRA_GLYPHS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`catedra-glyph-btn ${glyph === g.id ? "is-selected" : ""}`}
                  aria-pressed={glyph === g.id}
                  onClick={() => setGlyph(g.id)}
                  title={g.label}
                >
                  {g.id === "regua" ? (
                    <CatedraSeal glyph="regua" tint={tint} size={22} className="is-bare" />
                  ) : (
                    <GameGlyph slug={g.id} size={18} />
                  )}
                  <span className="small">{g.label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="catedra-fieldset">
            <legend>Cor</legend>
            <div className="tint-grid">
              {TINTS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`tint-swatch ${tint === t.id ? "is-selected" : ""}`}
                  aria-pressed={tint === t.id}
                  aria-label={t.label}
                  title={t.label}
                  style={{ "--sw": catedraTintColor(t.id, glyph) } as CSSProperties}
                  onClick={() => setTint(t.id)}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="catedra-fieldset">
            <legend>Capa</legend>
            <div className="banner-grid">
              {BANNERS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`banner-choice ${banner === b.id ? "is-selected" : ""}`}
                  aria-pressed={banner === b.id}
                  onClick={() => setBanner(b.id)}
                >
                  <span className="banner-choice-art">
                    <Banner id={b.id} tint={tint} />
                  </span>
                  <span className="small">{b.label}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {mode === "edit" && initial && (
            <div className="catedra-rotate-box">
              <div>
                <strong>Link de convite</strong>
                <p className="small muted">Gere um novo código se quiser invalidar links anteriores.</p>
              </div>
              <button
                type="button"
                className="icon-button"
                disabled={rotating}
                onClick={() => void rotateInviteCode()}
              >
                <RefreshCw size={15} strokeWidth={1.6} aria-hidden />
                {rotating ? "Gerando…" : "Novo código"}
              </button>
            </div>
          )}
          {rotatedMsg && <p className="small muted">{rotatedMsg}</p>}

          {mode === "create" && !optedIn && (
            <label className="catedra-consent small">
              <input
                type="checkbox"
                checked={optInConfirm}
                onChange={(e) => setOptInConfirm(e.target.checked)}
              />
              <span>
                Para criar uma cátedra, seu nome e foto ficam visíveis no ranking e nos perfis públicos.
              </span>
            </label>
          )}

          {error && (
            <p className="editor-error small" role="alert">
              {error}
            </p>
          )}
        </div>

        <footer className="editor-foot">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? "Salvando…" : mode === "create" ? "Criar cátedra" : "Salvar alterações"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
