"use client";

import { Check, Send, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { notifySocialChanged } from "@/components/AchievementNotifier";
import type { FriendRelation } from "@/lib/social";

export function ProfileSocialActions({
  targetId,
  targetName,
  initialRelation,
  viewerOptedIn,
  viewerCatedra,
  targetCatedraSlug,
}: {
  targetId: string;
  targetName: string;
  initialRelation: FriendRelation;
  viewerOptedIn: boolean;
  viewerCatedra: { slug: string; tag: string; isOwner: boolean } | null;
  targetCatedraSlug: string | null;
}) {
  const [relation, setRelation] = useState<FriendRelation>(initialRelation);
  const [optedIn, setOptedIn] = useState(viewerOptedIn);
  const [needOptIn, setNeedOptIn] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [inviteState, setInviteState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [feedback, setFeedback] = useState<string | null>(null);

  async function postFriend(action: "request" | "accept" | "decline" | "remove", optInConfirm = false) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/social/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, targetId, optInConfirm }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (!res.ok) {
        if (data.error === "opt-in-required") {
          setNeedOptIn(true);
        } else if (data.error === "limit") {
          setFeedback("Limite de colegas atingido.");
        } else {
          setFeedback("Não foi possível concluir agora.");
        }
        return;
      }
      if (optInConfirm) {
        setOptedIn(true);
        setNeedOptIn(false);
      }
      if (action === "request") {
        setRelation(data.status === "accepted" || data.status === "already-friends" ? "friends" : "outgoing");
      } else if (action === "accept") {
        setRelation("friends");
      } else {
        setRelation("none");
        setConfirmRemove(false);
      }
      notifySocialChanged();
    } catch {
      setFeedback("Sem conexão no momento.");
    } finally {
      setBusy(false);
    }
  }

  async function sendCatedraInvite() {
    if (!viewerCatedra) return;
    setInviteState("busy");
    setFeedback(null);
    try {
      const res = await fetch(`/api/catedras/${viewerCatedra.slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "invite", targetId }),
      });
      if (res.ok) {
        setInviteState("sent");
        notifySocialChanged();
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setInviteState("error");
        setFeedback(data.error === "full" ? "Sua cátedra está cheia." : "Não foi possível convidar.");
      }
    } catch {
      setInviteState("error");
      setFeedback("Sem conexão no momento.");
    }
  }

  const canInviteToCatedra = Boolean(
    viewerCatedra?.isOwner && targetCatedraSlug !== viewerCatedra.slug,
  );

  return (
    <>
      {relation === "none" && !needOptIn && (
        <button
          type="button"
          className="icon-button social-action"
          disabled={busy}
          onClick={() => {
            if (!optedIn) setNeedOptIn(true);
            else void postFriend("request");
          }}
        >
          <UserPlus size={16} strokeWidth={1.5} aria-hidden />
          Adicionar colega
        </button>
      )}

      {relation === "none" && needOptIn && (
        <span className="social-inline-confirm small">
          <span>Mostrar seu nome e adicionar {targetName}?</span>
          <button
            type="button"
            className="icon-button social-action"
            disabled={busy}
            onClick={() => void postFriend("request", true)}
          >
            <Check size={15} strokeWidth={1.6} aria-hidden />
            Confirmar
          </button>
          <button
            type="button"
            className="link-button small"
            disabled={busy}
            onClick={() => setNeedOptIn(false)}
          >
            Cancelar
          </button>
        </span>
      )}

      {relation === "outgoing" && (
        <span className="icon-button social-action is-passive" aria-live="polite">
          <Check size={15} strokeWidth={1.6} aria-hidden />
          Pedido enviado
        </span>
      )}

      {relation === "incoming" && (
        <>
          <button
            type="button"
            className="icon-button social-action is-accent"
            disabled={busy}
            onClick={() => void postFriend("accept")}
          >
            <UserCheck size={16} strokeWidth={1.5} aria-hidden />
            Aceitar colega
          </button>
          <button
            type="button"
            className="icon-button social-action"
            disabled={busy}
            onClick={() => void postFriend("decline")}
            aria-label={`Recusar pedido de ${targetName}`}
          >
            <X size={15} strokeWidth={1.6} aria-hidden />
            Recusar
          </button>
        </>
      )}

      {relation === "friends" && !confirmRemove && (
        <button
          type="button"
          className="icon-button social-action is-connected"
          disabled={busy}
          onClick={() => setConfirmRemove(true)}
          title="Clique para remover colega"
        >
          <UserCheck size={16} strokeWidth={1.5} aria-hidden />
          Colegas
        </button>
      )}

      {relation === "friends" && confirmRemove && (
        <span className="social-inline-confirm small">
          <button
            type="button"
            className="icon-button social-action"
            disabled={busy}
            onClick={() => void postFriend("remove")}
          >
            <UserMinus size={15} strokeWidth={1.5} aria-hidden />
            Remover colega
          </button>
          <button type="button" className="link-button small" onClick={() => setConfirmRemove(false)}>
            Manter
          </button>
        </span>
      )}

      {canInviteToCatedra && viewerCatedra && (
        <button
          type="button"
          className="icon-button social-action"
          disabled={inviteState === "busy" || inviteState === "sent"}
          onClick={() => void sendCatedraInvite()}
        >
          {inviteState === "sent" ? (
            <>
              <Check size={15} strokeWidth={1.6} aria-hidden />
              Convidado
            </>
          ) : (
            <>
              <Send size={15} strokeWidth={1.5} aria-hidden />
              Convidar · {viewerCatedra.tag}
            </>
          )}
        </button>
      )}

      {feedback && (
        <span className="small muted social-feedback" role="status">
          {feedback}
        </span>
      )}
    </>
  );
}
