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

export type ThemeId =
  | "claro"
  | "menta"
  | "pessego"
  | "lavanda"
  | "ceu"
  | "limao"
  | "caderno"
  | "nuvem"
  | "contraste"
  | "escuro"
  | "grafite"
  | "oceano"
  | "floresta"
  | "cafe"
  | "vinho"
  | "ameixa"
  | "neon"
  | "terminal";

/** `swatch` is [background, text, accent] for the picker preview; `dark` sorts it into the picker's second group. */
export const THEMES: { id: ThemeId; label: string; dark: boolean; swatch: [string, string, string] }[] = [
  { id: "claro", label: "Claro", dark: false, swatch: ["#f4f0e8", "#1f1b16", "#c93f27"] },
  { id: "menta", label: "Menta", dark: false, swatch: ["#edf2ee", "#14201a", "#0f774b"] },
  { id: "pessego", label: "Pêssego", dark: false, swatch: ["#f8ede6", "#2b1b15", "#c43f2d"] },
  { id: "lavanda", label: "Lavanda", dark: false, swatch: ["#efedf5", "#1c1a27", "#5a45c0"] },
  { id: "ceu", label: "Céu", dark: false, swatch: ["#e9f1fa", "#0f1b2b", "#d8502c"] },
  { id: "limao", label: "Limão", dark: false, swatch: ["#f8f5dc", "#1f1d0f", "#c43f2d"] },
  { id: "caderno", label: "Caderno", dark: false, swatch: ["#f7f6f0", "#16213d", "#d3382b"] },
  { id: "nuvem", label: "Nuvem", dark: false, swatch: ["#eceef2", "#191c22", "#5558e3"] },
  { id: "contraste", label: "Contraste", dark: false, swatch: ["#ffffff", "#000000", "#c0001a"] },
  { id: "escuro", label: "Escuro", dark: true, swatch: ["#161513", "#efe9de", "#f0664a"] },
  { id: "grafite", label: "Grafite", dark: true, swatch: ["#24262b", "#eceef2", "#ffb454"] },
  { id: "oceano", label: "Oceano", dark: true, swatch: ["#0b0f18", "#eef0f5", "#86a6ff"] },
  { id: "floresta", label: "Floresta", dark: true, swatch: ["#0f1c14", "#e7f0e9", "#f2a65a"] },
  { id: "cafe", label: "Café", dark: true, swatch: ["#19130f", "#f3e8dc", "#f0915a"] },
  { id: "vinho", label: "Vinho", dark: true, swatch: ["#241018", "#f7e9ee", "#ff7a93"] },
  { id: "ameixa", label: "Ameixa", dark: true, swatch: ["#1b1330", "#eee9f8", "#e7a0ff"] },
  { id: "neon", label: "Neon", dark: true, swatch: ["#07070b", "#f4f4ff", "#ff2e88"] },
  { id: "terminal", label: "Terminal", dark: true, swatch: ["#050a06", "#b9f7c6", "#4dff88"] },
];

export const DEFAULT_THEME: ThemeId = "claro";
export const THEME_STORAGE_KEY = "cravado:theme";

/**
 * Runs before first paint: applies the saved theme, marks the intro animation as seen
 * after the first page of a visit, and adds an empty touch listener, without which
 * iOS Safari never shows :active press states.
 */
export const THEME_SCRIPT = `(function(){var d=document.documentElement;try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(${JSON.stringify(THEMES.map((t) => t.id))}.indexOf(t)>-1)d.setAttribute("data-theme",t)}catch(e){}try{if(sessionStorage.getItem("cravado:intro"))d.setAttribute("data-intro","seen");else sessionStorage.setItem("cravado:intro","1")}catch(e){d.setAttribute("data-intro","seen")}document.addEventListener("touchstart",function(){},{passive:true})})()`;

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
