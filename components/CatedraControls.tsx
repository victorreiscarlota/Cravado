"use client";

import { Check, Crown, Link2, LogOut, Pencil, Search, Send, UserMinus, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SignInPrompt } from "@/components/Account";
import { notifySocialChanged } from "@/components/AchievementNotifier";
import { Avatar } from "@/components/Avatar";
import { CatedraEditor } from "@/components/CatedraEditor";
import { CATEDRA_MAX_MEMBERS, type CatedraFull, type CatedraPublic } from "@/lib/catedra-types";
import type { GameSlug } from "@/lib/games";

const ERROR_PT: Record<string, string> = {
  "already-in-catedra": "Saia da sua cátedra atual antes de entrar em outra.",
  full: "Esta cátedra atingiu o limite de membros.",
  "invite-required": "Esta cátedra aceita apenas convidados.",
  "opt-in-required": "Confirme que deseja mostrar seu nome no ranking.",
  forbidden: "Ação restrita ao titular.",
};

export function CatedraHeroActions({
  catedra,
  inviteCode,
  isSignedIn,
  isMember,
  isOwner,
  viewerOptedIn,
  hasDirectInvite,
}: {
  catedra: CatedraPublic;
  inviteCode: string | null;
  isSignedIn: boolean;
  isMember: boolean;
  isOwner: boolean;
  viewerOptedIn: boolean;
  hasDirectInvite: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [needOptIn, setNeedOptIn] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function copyInvite() {
    if (!inviteCode) return;
    const url = `${window.location.origin}/catedra/entrar?c=${encodeURIComponent(inviteCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError("Não foi possível copiar o link.");
    }
  }

  async function join(optInConfirm = false) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/catedras/${catedra.slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "join", optInConfirm }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        if (data.error === "opt-in-required") setNeedOptIn(true);
        else setError((data.error && ERROR_PT[data.error]) || "Não foi possível entrar agora.");
        return;
      }
      setNeedOptIn(false);
      notifySocialChanged();
      router.refresh();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/catedras/${catedra.slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "leave" }),
      });
      const data = (await res.json().catch(() => ({}))) as { dissolved?: boolean; error?: string };
      if (!res.ok) {
        setError((data.error && ERROR_PT[data.error]) || "Não foi possível sair agora.");
        return;
      }
      setConfirmLeave(false);
      notifySocialChanged();
      if (data.dissolved) router.push("/catedras");
      else router.refresh();
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setBusy(false);
    }
  }

  const fullCatedra: CatedraFull | null =
    isOwner && inviteCode !== null ? { ...catedra, inviteCode } : null;

  return (
    <div className="catedra-hero-actions">
      {isMember && inviteCode && (
        <button type="button" className="icon-button" onClick={() => void copyInvite()}>
          {copied ? <Check size={15} strokeWidth={1.7} aria-hidden /> : <Link2 size={15} strokeWidth={1.6} aria-hidden />}
          {copied ? "Link copiado" : "Copiar convite"}
        </button>
      )}

      {isOwner && fullCatedra && (
        <button type="button" className="icon-button" onClick={() => setEditing(true)}>
          <Pencil size={15} strokeWidth={1.5} aria-hidden />
          Configurar
        </button>
      )}

      {isMember && !confirmLeave && (
        <button type="button" className="icon-button" disabled={busy} onClick={() => setConfirmLeave(true)}>
          <LogOut size={15} strokeWidth={1.5} aria-hidden />
          Sair
        </button>
      )}

      {isMember && confirmLeave && (
        <span className="social-inline-confirm small">
          <span>
            {catedra.memberCount <= 1 ? "Você é o último membro; a cátedra será encerrada." : "Sair desta cátedra?"}
          </span>
          <button type="button" className="icon-button" disabled={busy} onClick={() => void leave()}>
            Confirmar saída
          </button>
          <button type="button" className="link-button small" onClick={() => setConfirmLeave(false)}>
            Cancelar
          </button>
        </span>
      )}

      {!isMember && !isSignedIn && (catedra.open || hasDirectInvite) && (
        <SignInPrompt label="Entrar para participar" />
      )}

      {!isMember && isSignedIn && (catedra.open || hasDirectInvite) && catedra.memberCount < CATEDRA_MAX_MEMBERS && !needOptIn && (
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => {
            if (!viewerOptedIn) setNeedOptIn(true);
            else void join(false);
          }}
        >
          <UserPlus size={16} strokeWidth={1.6} aria-hidden />
          {hasDirectInvite ? "Aceitar convite" : "Entrar na cátedra"}
        </button>
      )}

      {!isMember && isSignedIn && needOptIn && (
        <span className="social-inline-confirm small">
          <span>Entrar torna seu nome visível no ranking.</span>
          <button type="button" className="btn" disabled={busy} onClick={() => void join(true)}>
            Confirmar e entrar
          </button>
          <button type="button" className="link-button small" onClick={() => setNeedOptIn(false)}>
            Cancelar
          </button>
        </span>
      )}

      {error && (
        <p className="small muted social-feedback" role="alert">
          {error}
        </p>
      )}

      {editing && fullCatedra && (
        <CatedraEditor mode="edit" initial={fullCatedra} optedIn onClose={() => setEditing(false)} />
      )}
    </div>
  );
}

interface SearchHit {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
}

export function CatedraInviteSearch({
  slug,
  memberIds,
}: {
  slug: string;
  memberIds: string[];
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const trimmed = query.trim();

  useEffect(() => {
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/players/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : { players: [] }))
        .then((d: { players?: SearchHit[] }) => {
          const memberSet = new Set(memberIds);
          setResults((d.players ?? []).filter((p) => !memberSet.has(p.id)));
        })
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, memberIds]);

  const visibleResults = trimmed.length >= 2 ? results : [];

  async function sendInvite(targetId: string) {
    setBusyId(targetId);
    setMsg(null);
    try {
      const res = await fetch(`/api/catedras/${slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "invite", targetId }),
      });
      if (res.ok) {
        setInvited((prev) => new Set(prev).add(targetId));
      } else {
        setMsg("Não foi possível enviar o convite.");
      }
    } catch {
      setMsg("Sem conexão no momento.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="catedra-invite-box">
      <div className="player-search-field">
        <Search size={15} strokeWidth={1.5} className="player-search-icon" aria-hidden />
        <input
          type="search"
          className="player-search-input"
          value={query}
          placeholder="Convidar jogador público pelo nome"
          aria-label="Convidar jogador público pelo nome"
          maxLength={40}
          onChange={(e) => setQuery(e.target.value)}
        />
        {query && (
          <button
            type="button"
            className="player-search-clear"
            aria-label="Limpar busca"
            onClick={() => setQuery("")}
          >
            <X size={14} strokeWidth={1.75} aria-hidden />
          </button>
        )}
      </div>
      {visibleResults.length > 0 && (
        <ul className="catedra-invite-results">
          {visibleResults.slice(0, 5).map((p) => (
            <li key={p.id} className="catedra-invite-row">
              <span className="catedra-invite-who">
                <Avatar src={p.image} name={p.name} glyph={p.glyph} className="board-avatar" />
                <span>{p.name}</span>
              </span>
              <button
                type="button"
                className="icon-button"
                disabled={busyId === p.id || invited.has(p.id)}
                onClick={() => void sendInvite(p.id)}
              >
                {invited.has(p.id) ? (
                  <>
                    <Check size={14} strokeWidth={1.7} aria-hidden />
                    Convidado
                  </>
                ) : (
                  <>
                    <Send size={14} strokeWidth={1.5} aria-hidden />
                    Convidar
                  </>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="small muted">{msg}</p>}
    </div>
  );
}

export function CatedraMemberActions({
  slug,
  memberId,
  memberName,
}: {
  slug: string;
  memberId: string;
  memberName: string;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<"kick" | "transfer" | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: "kick" | "transfer") {
    setBusy(true);
    try {
      const res = await fetch(`/api/catedras/${slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, targetId: memberId }),
      });
      if (res.ok) {
        setConfirm(null);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  if (confirm) {
    return (
      <span className="catedra-member-confirm small">
        <button type="button" className="icon-button" disabled={busy} onClick={() => void run(confirm)}>
          {confirm === "transfer" ? "Confirmar titular" : "Confirmar remoção"}
        </button>
        <button type="button" className="link-button small" onClick={() => setConfirm(null)}>
          Cancelar
        </button>
      </span>
    );
  }

  return (
    <span className="catedra-member-actions">
      <button
        type="button"
        className="icon-button"
        title={`Tornar ${memberName} titular`}
        aria-label={`Tornar ${memberName} titular`}
        onClick={() => setConfirm("transfer")}
      >
        <Crown size={14} strokeWidth={1.5} aria-hidden />
      </button>
      <button
        type="button"
        className="icon-button"
        title={`Remover ${memberName}`}
        aria-label={`Remover ${memberName}`}
        onClick={() => setConfirm("kick")}
      >
        <UserMinus size={14} strokeWidth={1.5} aria-hidden />
      </button>
    </span>
  );
}
