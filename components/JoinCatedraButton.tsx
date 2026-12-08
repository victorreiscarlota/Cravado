"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { notifySocialChanged } from "@/components/AchievementNotifier";

const ERROR_PT: Record<string, string> = {
  "already-in-catedra": "Você já participa de outra cátedra. Saia dela antes de entrar nesta.",
  full: "Esta cátedra atingiu o limite de membros.",
  "invite-required": "Este convite não é mais válido.",
  "opt-in-required": "Confirme que deseja mostrar seu nome no ranking.",
};

export function JoinCatedraButton({
  slug,
  code,
  optedIn,
}: {
  slug: string;
  code: string;
  optedIn: boolean;
}) {
  const router = useRouter();
  const [confirmOptIn, setConfirmOptIn] = useState(optedIn);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onJoin() {
    if (!optedIn && !confirmOptIn) {
      setError(ERROR_PT["opt-in-required"]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/catedras/${slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "join", code, optInConfirm: !optedIn ? confirmOptIn : undefined }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError((data.error && ERROR_PT[data.error]) || "Não foi possível entrar agora.");
        return;
      }
      notifySocialChanged();
      router.push(`/catedra/${slug}`);
    } catch {
      setError("Sem conexão no momento.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="catedra-join-box">
      {!optedIn && (
        <label className="catedra-consent small">
          <input
            type="checkbox"
            checked={confirmOptIn}
            onChange={(e) => setConfirmOptIn(e.target.checked)}
          />
          <span>Para participar de uma cátedra, seu nome e foto ficam visíveis no ranking.</span>
        </label>
      )}
      <button type="button" className="btn" disabled={busy} onClick={() => void onJoin()}>
        <UserPlus size={16} strokeWidth={1.6} aria-hidden />
        {busy ? "Entrando…" : "Entrar na cátedra"}
      </button>
      {error && (
        <p className="editor-error small" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
