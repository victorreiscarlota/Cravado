"use client";

import { useEffect, useRef, useState } from "react";
import { useDismiss } from "@/components/hooks";
import { THEMES } from "@/lib/config";
import { setTheme, syncThemeColor, useTheme } from "@/lib/theme";

function Swatch({ colors }: { colors: [string, string, string] }) {
  const [bg, fg, accent] = colors;
  return (
    <span className="theme-swatch" style={{ background: bg, borderColor: fg }} aria-hidden>
      <span style={{ background: fg }} />
      <span style={{ background: accent }} />
    </span>
  );
}

export function ThemePicker() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  useDismiss(open, () => setOpen(false), root);
  useEffect(() => syncThemeColor(theme), [theme]);

  return (
    <div className="theme-picker" ref={root}>
      <button
        type="button"
        className="icon-button theme-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Tema: ${current.label}`}
        onClick={() => setOpen((o) => !o)}
      >
        <Swatch colors={current.swatch} />
        <span className="theme-button-label">Tema</span>
      </button>
      {open && (
        <ul className="popover theme-menu" role="listbox" aria-label="Escolha o tema">
          {THEMES.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                role="option"
                aria-selected={t.id === theme}
                className={`theme-option ${t.id === theme ? "is-active" : ""}`}
                onClick={() => {
                  setTheme(t.id);
                  setOpen(false);
                }}
              >
                <Swatch colors={t.swatch} />
                {t.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
