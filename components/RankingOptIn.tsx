"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * The player's choice to appear in the ranking, with their profile's name and photo.
 * Off until they turn it on; their daily results count either way. Pass `initial` where
 * the server already knows it; without it, the switch asks.
 */
export function RankingOptIn({ initial }: { initial?: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState<boolean | null>(initial ?? null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initial !== undefined) return;
    let live = true;
    fetch("/api/ranking/me")
      .then((r) => (r.ok ? (r.json() as Promise<{ optIn: boolean }>) : null))
      .then((d) => {
        if (live && d) setOn(d.optIn);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [initial]);

  if (on === null) return null;

  async function toggle() {
    if (on === null) return;
    setBusy(true);
    try {
      const res = await fetch("/api/ranking/me", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ optIn: !on }),
      });
      if (res.ok) {
        setOn(!on);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="optin" data-on={on || undefined}>
      <div className="optin-text">
        <p className="optin-title">{on ? "Você aparece no ranking" : "Aparecer no ranking"}</p>
        <p className="small muted">
          {on
            ? "Com o nome e a foto do seu perfil. Dá para sair quando quiser."
            : "Seus desafios diários já contam. Ative para aparecer com o nome e a foto do seu perfil."}
        </p>
      </div>
      <button type="button" className={on ? "btn btn-ghost" : "btn"} onClick={toggle} disabled={busy}>
        {on ? "Sair do ranking" : "Aparecer"}
      </button>
    </div>
  );
}
