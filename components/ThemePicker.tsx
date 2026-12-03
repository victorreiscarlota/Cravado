"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Check } from "lucide-react";
import { useDismiss, usePresence } from "@/components/hooks";
import { THEMES, type ThemeId } from "@/lib/config";
import { setTheme, syncThemeColor, useTheme } from "@/lib/theme";

/** How long the menu takes to animate out; matches menu-out in globals.css. */
const MENU_EXIT_MS = 180;

const GROUPS = [
  { label: "Claros", dark: false },
  { label: "Escuros", dark: true },
];

function Swatch({ colors }: { colors: [string, string, string] }) {
  const [bg, fg, accent] = colors;
  return (
    <span className="theme-swatch" style={{ background: bg, borderColor: fg }} aria-hidden>
      <span style={{ background: fg }} />
      <span style={{ background: accent }} />
    </span>
  );
}

/**
 * Switches the theme with the new colours spreading in a circle from where the
 * option was pressed. Falls back to an instant switch where the browser has no
 * view transitions or the player prefers less motion.
 */
function switchTheme(id: ThemeId, e: MouseEvent<HTMLElement>, apply: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };
  if (!doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    apply();
    return;
  }
  const box = e.currentTarget.getBoundingClientRect();
  // Keyboard presses have no pointer position: start from the option's centre.
  const x = e.clientX || box.left + box.width / 2;
  const y = e.clientY || box.top + box.height / 2;
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const html = document.documentElement;
  html.style.setProperty("--reveal-x", `${x}px`);
  html.style.setProperty("--reveal-y", `${y}px`);
  html.style.setProperty("--reveal-r", `${radius}px`);
  html.classList.add("theme-switching");
  const transition = doc.startViewTransition(() => flushSync(apply));
  transition.finished.finally(() => html.classList.remove("theme-switching"));
}

export function ThemePicker() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = usePresence(open, MENU_EXIT_MS);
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
      {menu.mounted && (
        // Light themes, then dark ones: side by side on wider screens, stacked on phones
        <div className="popover theme-menu" role="listbox" aria-label="Escolha o tema" data-state={menu.state}>
          {GROUPS.map((group) => (
            <ul key={group.label} className="theme-group" role="group" aria-label={group.label}>
              <li className="theme-group-label" role="presentation" aria-hidden>
                {group.label}
              </li>
              {THEMES.filter((t) => t.dark === group.dark).map((t, i) => (
                <li key={t.id} role="presentation" style={{ "--n": i } as CSSProperties}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={t.id === theme}
                    className={`theme-option ${t.id === theme ? "is-active" : ""}`}
                    onClick={(e) => {
                      if (t.id === theme) return setOpen(false);
                      switchTheme(t.id, e, () => {
                        setTheme(t.id);
                        setOpen(false);
                      });
                    }}
                  >
                    <Swatch colors={t.swatch} />
                    <span className="theme-option-label">{t.label}</span>
                    {t.id === theme && <Check size={16} strokeWidth={1.5} className="theme-check" aria-hidden />}
                  </button>
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
}
