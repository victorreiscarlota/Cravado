"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * The player's choice to show their profile's name and photo in the ranking. Everyone who
 * plays is on the board either way; until they turn this on, under a neutral name (`alias`).
 * Pass `initial` and `alias` where the server already knows them; without them, the switch asks.
 */
export function RankingOptIn({ initial, alias: knownAlias }: { initial?: boolean; alias?: string }) {
  const router = useRouter();
  const [on, setOn] = useState<boolean | null>(initial ?? null);
  const [alias, setAlias] = useState(knownAlias);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initial !== undefined) return;
    let live = true;
    fetch("/api/ranking/me")
      .then((r) => (r.ok ? (r.json() as Promise<{ optIn: boolean; alias?: string }>) : null))
      .then((d) => {
        if (!live || !d) return;
        setOn(d.optIn);
        setAlias(d.alias);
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
        <p className="optin-title">{on ? "Perfil público ativado" : `Você aparece como ${alias ?? "jogador anônimo"}`}</p>
        <p className="small muted">
          {on
            ? "Seu nome, foto, conquistas e estatísticas aparecem no ranking e no link do seu perfil. Dá para voltar a ficar anônimo quando quiser."
            : "Seus desafios diários já estão no ranking. Mostre seu nome, foto e perfil público com suas conquistas, se quiser."}
        </p>
      </div>
      <button type="button" className={on ? "btn btn-ghost" : "btn"} onClick={toggle} disabled={busy}>
        {on ? "Ficar anônimo" : "Mostrar meu nome"}
      </button>
    </div>
  );
}
