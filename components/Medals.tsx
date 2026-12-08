import {
  Activity,
  Anchor,
  Award,
  BadgeCheck,
  Bolt,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarHeart,
  CalendarRange,
  CheckCircle2,
  CircleDot,
  Clock,
  Compass,
  Crosshair,
  Crown,
  Diamond,
  Dumbbell,
  Eye,
  Feather,
  Flame,
  Focus,
  Footprints,
  Gauge,
  Gem,
  Globe,
  Grid2x2,
  Hammer,
  Heart,
  Hexagon,
  Infinity as InfinityIcon,
  Layers,
  Map as MapIcon,
  Medal,
  Milestone,
  Mountain,
  Orbit,
  Radar,
  Rocket,
  Scale,
  Shapes,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkle,
  Sprout,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Swords,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { GameGlyph } from "@/components/GameGlyph";
import {
  achievementGame,
  RARITY_META,
  type Achievement,
  type AchievementId,
  type AchievementRarity,
  type GlobalAchievementId,
} from "@/lib/achievements";

const GLOBAL_ICONS: Record<GlobalAchievementId, LucideIcon> = {
  // Volume
  primeiro: Footprints,
  cinco: Sparkle,
  dez: Sprout,
  "vinte-cinco": TrendingUp,
  cinquenta: Award,
  cem: Trophy,
  duzentos: InfinityIcon,
  quinhentos: Rocket,
  mil: Orbit,
  "especialista-25": Focus,
  "devoto-100": Heart,
  // Streaks
  seq2: Clock,
  seq3: Flame,
  seq5: Calendar,
  seq7: CalendarCheck,
  seq14: CalendarDays,
  seq30: CalendarRange,
  seq60: Timer,
  seq100: Crown,
  seq180: CalendarHeart,
  seq365: Globe,
  // Variety & exploration
  curioso: Eye,
  ecletico: Shapes,
  "dez-de-dez": Compass,
  "facil-todos": MapIcon,
  "dupla-face": Layers,
  "todos-modos": Grid2x2,
  "polivalente-5": Hexagon,
  "polivalente-10": Milestone,
  "veterano-todos": Diamond,
  "primeiro-dificil": Dumbbell,
  // Hard mode
  "dificil-3": Hammer,
  "sem-rodinhas": Mountain,
  "casca-grossa": Shield,
  "dificil-10": ShieldAlert,
  "dificil-50": ShieldCheck,
  "dificil-150": Anchor,
  "dificil-40": Gauge,
  "dificil-44": Activity,
  "precisao-bruta": Zap,
  // Precision & scores
  "boa-marca": CheckCircle2,
  afiado: Crosshair,
  cirurgico: Gem,
  "quase-la": Radar,
  "quase-perfeito": CircleDot,
  perfeicao: Star,
  "perfeicao-dificil": Bolt,
  cravou: Target,
  "multi-40": Feather,
  "todos-40": BadgeCheck,
  "todos-45": Medal,
  "mestre-dificil": Swords,
  // Consistency & daily grind
  "tarde-cheia": Sunset,
  "oito-no-dia": Sun,
  "dia-cheio": Sun,
  maratona: Sunrise,
  constante: Scale,
  "regular-dificil": ShieldCheck,
  lenda: Crown,
  "deus-do-dificil": Trophy,
};

export function MedalIcon({ id, size = 18 }: { id: AchievementId; size?: number }) {
  const game = achievementGame(id);
  if (game) return <GameGlyph slug={game} size={size} />;
  const Icon = GLOBAL_ICONS[id as GlobalAchievementId] ?? Medal;
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}

/** Precomputed 12-flute precision chronometer rosette path for Legendary seals (centered at 20, 20). */
const ROSETTE_PATH = (() => {
  const n = 12;
  const cx = 20;
  const cy = 20;
  const rValley = 16.0;
  const rCtrl = 20.4;
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = ((i * 360) / n - 90) * (Math.PI / 180);
    const aMid = (((i + 0.5) * 360) / n - 90) * (Math.PI / 180);
    const a1 = (((i + 1) * 360) / n - 90) * (Math.PI / 180);
    const x0 = (cx + Math.cos(a0) * rValley).toFixed(2);
    const y0 = (cy + Math.sin(a0) * rValley).toFixed(2);
    const xc = (cx + Math.cos(aMid) * rCtrl).toFixed(2);
    const yc = (cy + Math.sin(aMid) * rCtrl).toFixed(2);
    const x1 = (cx + Math.cos(a1) * rValley).toFixed(2);
    const y1 = (cy + Math.sin(a1) * rValley).toFixed(2);
    if (i === 0) pts.push(`M ${x0} ${y0}`);
    pts.push(`Q ${xc} ${yc} ${x1} ${y1}`);
  }
  return `${pts.join(" ")} Z`;
})();

/** 12 vernier degree ticks around the inner bezel of Epic seals. */
const VERNIER_TICKS = Array.from({ length: 12 }, (_, i) => {
  const a = ((i * 30 - 90) * Math.PI) / 180;
  const major = i % 3 === 0;
  const r0 = major ? 12.1 : 12.8;
  const r1 = 14.3;
  return {
    x1: Number((20 + Math.cos(a) * r0).toFixed(2)),
    y1: Number((20 + Math.sin(a) * r0).toFixed(2)),
    x2: Number((20 + Math.cos(a) * r1).toFixed(2)),
    y2: Number((20 + Math.sin(a) * r1).toFixed(2)),
    major,
  };
});

/**
 * Physical Cravado instrument hallmark medallion:
 * - comum:    stamped compass disc (dashed blueprint outline when locked)
 * - raro:     chamfered cobalt micrometer octagon
 * - epico:    faceted vernier hexagon with 12-tick inner dial
 * - lendario: minted 12-flute brass chronometer rosette
 */
export function BadgeSeal({
  id,
  rarity,
  earned = true,
  size = 38,
}: {
  id: AchievementId;
  rarity: AchievementRarity;
  earned?: boolean;
  size?: number;
}) {
  const detailed = size >= 28;
  const iconSize = Math.round(size * (size <= 24 ? 0.48 : 0.43));
  const strokeW = size <= 24 ? 1.8 : 1.3;

  return (
    <span
      className={`badge-seal ${earned ? "is-earned" : "is-locked"}`}
      data-rarity={rarity}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <svg className="badge-seal-frame" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
        {rarity === "lendario" && (
          <>
            <path d={ROSETTE_PATH} className="seal-body" strokeWidth={strokeW} strokeLinejoin="round" />
            {detailed && (
              <>
                <circle cx="20" cy="20" r="13.2" className="seal-bevel" strokeWidth="0.9" />
                <line x1="20" y1="3.4" x2="20" y2="6.6" className="seal-tick" strokeWidth="1" />
                <line x1="20" y1="33.4" x2="20" y2="36.6" className="seal-tick" strokeWidth="1" />
                <line x1="3.4" y1="20" x2="6.6" y2="20" className="seal-tick" strokeWidth="1" />
                <line x1="33.4" y1="20" x2="36.6" y2="20" className="seal-tick" strokeWidth="1" />
              </>
            )}
          </>
        )}

        {rarity === "epico" && (
          <>
            <polygon
              points="20,2 35.6,11 35.6,29 20,38 4.4,29 4.4,11"
              className="seal-body"
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
            {detailed && (
              <>
                <polygon
                  points="20,5.2 32.8,12.6 32.8,27.4 20,34.8 7.2,27.4 7.2,12.6"
                  className="seal-bevel"
                  strokeWidth="0.85"
                  strokeLinejoin="round"
                />
                {VERNIER_TICKS.map((t, idx) => (
                  <line
                    key={idx}
                    x1={t.x1}
                    y1={t.y1}
                    x2={t.x2}
                    y2={t.y2}
                    className={t.major ? "seal-tick" : "seal-tick-minor"}
                    strokeWidth={t.major ? "1" : "0.75"}
                  />
                ))}
              </>
            )}
          </>
        )}

        {rarity === "raro" && (
          <>
            <polygon
              points="13.1,3.2 26.9,3.2 36.8,13.1 36.8,26.9 26.9,36.8 13.1,36.8 3.2,26.9 3.2,13.1"
              className="seal-body"
              strokeWidth={strokeW}
              strokeLinejoin="round"
            />
            {detailed && (
              <polygon
                points="14.5,6.2 25.5,6.2 33.8,14.5 33.8,25.5 25.5,33.8 14.5,33.8 6.2,25.5 6.2,14.5"
                className="seal-bevel"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
            )}
          </>
        )}

        {rarity === "comum" && (
          <>
            <circle cx="20" cy="20" r="17" className="seal-body" strokeWidth={strokeW} />
            {detailed && (
              <>
                <circle cx="20" cy="20" r="13.8" className="seal-bevel" strokeWidth="0.85" />
                <line x1="20" y1="3" x2="20" y2="6.2" className="seal-tick" strokeWidth="0.9" />
                <line x1="20" y1="33.8" x2="20" y2="37" className="seal-tick" strokeWidth="0.9" />
                <line x1="3" y1="20" x2="6.2" y2="20" className="seal-tick" strokeWidth="0.9" />
                <line x1="33.8" y1="20" x2="37" y2="20" className="seal-tick" strokeWidth="0.9" />
              </>
            )}
          </>
        )}
      </svg>
      <span className="badge-seal-glyph">
        <MedalIcon id={id} size={iconSize} />
      </span>
    </span>
  );
}

/** Quiet sentence-case rarity label with a single calibrated dot. */
export function RarityTag({ rarity }: { rarity: AchievementRarity }) {
  return (
    <span className="rarity-tag" data-rarity={rarity}>
      <span className="rarity-dot" aria-hidden />
      {RARITY_META[rarity].label}
    </span>
  );
}

/** A hallmark badge chip: miniature physical seal + label (or standalone seal when compact). */
export function BadgeChip({
  badge,
  size = 14,
  compact = false,
}: {
  badge: Pick<Achievement, "id" | "title" | "rarity">;
  size?: number;
  compact?: boolean;
}) {
  const sealSize = compact ? Math.max(24, size + 11) : Math.max(22, size + 8);
  return (
    <span
      className={`badge-chip ${compact ? "is-compact" : ""}`}
      data-rarity={badge.rarity}
      title={`${badge.title} — ${RARITY_META[badge.rarity].label}`}
    >
      <BadgeSeal id={badge.id} rarity={badge.rarity} size={sealSize} />
      {!compact && <span className="badge-chip-label">{badge.title}</span>}
    </span>
  );
}

/** The medal ledger: earned achievements show minted physical seals; locked ones show hollow blueprint dials. */
export function Medals({ medals }: { medals: Achievement[] }) {
  return (
    <ul className="medals">
      {medals.map((m, i) => (
        <li
          key={m.id}
          className={`medal ${m.earned ? "is-earned" : ""}`}
          data-rarity={m.rarity}
          style={{ "--i": Math.min(i, 5) } as CSSProperties}
        >
          <span className="medal-icon">
            <BadgeSeal id={m.id} rarity={m.rarity} earned={m.earned} size={38} />
          </span>
          <span className="medal-text">
            <span className="medal-title">
              {m.title}
              <span className="sr-only">
                , {RARITY_META[m.rarity].label}
                {m.earned ? ", conquistada" : ", ainda não"}
              </span>
            </span>
            <span className="medal-goal">{m.goalText}</span>
            <span className="medal-foot">
              <RarityTag rarity={m.rarity} />
              {!m.earned && m.goal > 1 && m.progress > 0 && (
                <span className="num medal-frac">
                  {m.progress}/{m.goal}
                </span>
              )}
            </span>
            {!m.earned && m.goal > 1 && m.progress > 0 && (
              <span className="medal-bar" aria-hidden>
                <i style={{ "--w": m.progress / m.goal } as CSSProperties} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
