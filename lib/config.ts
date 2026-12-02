// Client-safe configuration. Anything here ends up in the browser bundle.

/** Day #1 of the daily challenge. Puzzle numbers count up from this date. */
export const LAUNCH_DATE = "2026-11-30";

/** New challenges unlock at midnight in this time zone. */
export const TIME_ZONE = "America/Sao_Paulo";

/** Brasília has had no daylight saving time since 2019: always UTC-3. */
export const TZ_OFFSET_HOURS = 3;

export const ROUNDS = 5;
export const MAX_PER_ROUND = 10;
export const MAX_SCORE = ROUNDS * MAX_PER_ROUND;

// ---------- Difficulty ----------

export type Difficulty = "facil" | "dificil";

export const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: "facil", label: "Fácil" },
  { id: "dificil", label: "Difícil" },
];

export const difficultyLabel = (d: Difficulty) => (d === "facil" ? "Fácil" : "Difícil");

// ---------- Themes ----------

export type ThemeId = "claro" | "escuro" | "oceano" | "menta";

/** `swatch` is [background, text, accent] for the picker preview. */
export const THEMES: { id: ThemeId; label: string; swatch: [string, string, string] }[] = [
  { id: "claro", label: "Claro", swatch: ["#f4f0e8", "#1f1b16", "#c93f27"] },
  { id: "escuro", label: "Escuro", swatch: ["#161513", "#efe9de", "#f0664a"] },
  { id: "oceano", label: "Oceano", swatch: ["#0b0f18", "#eef0f5", "#86a6ff"] },
  { id: "menta", label: "Menta", swatch: ["#edf2ee", "#14201a", "#0f774b"] },
];

export const DEFAULT_THEME: ThemeId = "claro";
export const THEME_STORAGE_KEY = "cravado:theme";

/**
 * Runs before first paint: applies the saved theme, and adds an empty touch listener,
 * without which iOS Safari never shows :active press states.
 */
export const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>-1)document.documentElement.setAttribute("data-theme",t)}catch(e){}document.addEventListener("touchstart",function(){},{passive:true})})()`;

// ---------- Ads ----------

/**
 * Google AdSense. Set these in `.env.local` (or in Vercel project settings).
 * While the client id is empty no ad script loads, and in development the
 * slots render as dashed placeholders so you can see where ads will go.
 */
export const ADS = {
  client: process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "",
  slots: {
    home: process.env.NEXT_PUBLIC_AD_SLOT_HOME ?? "",
    result: process.env.NEXT_PUBLIC_AD_SLOT_RESULT ?? "",
    game: process.env.NEXT_PUBLIC_AD_SLOT_GAME ?? "",
  },
};
