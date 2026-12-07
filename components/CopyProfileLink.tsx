"use client";

import { Check, Link2 } from "lucide-react";
import { useEffect, useState } from "react";

/** Copies the public profile URL (/perfil/<userId>) to the clipboard with brief visual feedback. */
export function CopyProfileLink({ userId, label = "Copiar link" }: { userId: string; label?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2200);
    return () => clearTimeout(t);
  }, [copied]);

  async function copy() {
    const url = `${window.location.origin}/perfil/${encodeURIComponent(userId)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard blocked in non-secure context; ignore quietly.
    }
  }

  return (
    <button type="button" className="icon-button profile-share" onClick={copy}>
      {copied ? <Check size={16} strokeWidth={1.75} aria-hidden /> : <Link2 size={16} strokeWidth={1.5} aria-hidden />}
      {copied ? "Link copiado" : label}
    </button>
  );
}
