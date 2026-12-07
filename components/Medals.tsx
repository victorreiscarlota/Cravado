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
  Sparkles,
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
  "quase-perfeito": Sparkles,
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

export function MedalIcon({ id, size = 20 }: { id: AchievementId; size?: number }) {
  const game = achievementGame(id);
  if (game) return <GameGlyph slug={game} size={size} />;
  const Icon = GLOBAL_ICONS[id as GlobalAchievementId] ?? Medal;
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}

export function RarityTag({ rarity }: { rarity: AchievementRarity }) {
  return (
    <span className="rarity-tag" data-rarity={rarity}>
      {RARITY_META[rarity].label}
    </span>
  );
}

/** A single badge chip styled by its achievement rarity. */
export function BadgeChip({
  badge,
  size = 15,
  compact = false,
}: {
  badge: Pick<Achievement, "id" | "title" | "rarity">;
  size?: number;
  compact?: boolean;
}) {
  return (
    <span
      className={`badge-chip ${compact ? "is-compact" : ""}`}
      data-rarity={badge.rarity}
      title={`${badge.title} (${RARITY_META[badge.rarity].label})`}
    >
      <MedalIcon id={badge.id} size={size} />
      {!compact && <span>{badge.title}</span>}
    </span>
  );
}

/** Visual collection of earned rare, epic and legendary badges on the profile. */
export function BadgeCollection({
  badges,
  emptyText = "Conquiste medalhas raras, épicas ou lendárias com pontuações altas e sequências para montar sua coleção de insígnias.",
}: {
  badges: Achievement[];
  emptyText?: string;
}) {
  const counts = {
    lendario: badges.filter((b) => b.rarity === "lendario").length,
    epico: badges.filter((b) => b.rarity === "epico").length,
    raro: badges.filter((b) => b.rarity === "raro").length,
  };
  return (
    <div className="badge-collection">
      <div className="badge-collection-summary small">
        {(["lendario", "epico", "raro"] as const).map((r) => (
          <span key={r} className="rarity-count" data-rarity={r}>
            <span className="rarity-dot" aria-hidden />
            <span className="num">{counts[r]}</span> {RARITY_META[r].label}
          </span>
        ))}
      </div>
      {badges.length > 0 ? (
        <ul className="badge-rack" aria-label="Coleção de insígnias">
          {badges.map((b, i) => (
            <li
              key={b.id}
              className="badge-card"
              data-rarity={b.rarity}
              style={{ "--i": Math.min(i, 12) } as CSSProperties}
              title={b.goalText}
            >
              <span className="badge-card-emblem">
                <MedalIcon id={b.id} size={22} />
              </span>
              <span className="badge-card-info">
                <span className="badge-card-title">{b.title}</span>
                <RarityTag rarity={b.rarity} />
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small muted badge-collection-empty">{emptyText}</p>
      )}
    </div>
  );
}

/** The medal grid: earned ones styled by rarity, the rest muted with progress bars. */
export function Medals({ medals }: { medals: Achievement[] }) {
  return (
    <ul className="medals">
      {medals.map((m, i) => (
        <li
          key={m.id}
          className={`medal ${m.earned ? "is-earned" : ""}`}
          data-rarity={m.rarity}
          style={{ "--i": Math.min(i, 12) } as CSSProperties}
        >
          <span className="medal-icon">
            <MedalIcon id={m.id} />
          </span>
          <span className="medal-text">
            <span className="medal-head">
              <span className="medal-title">
                {m.title}
                <span className="sr-only">
                  , {RARITY_META[m.rarity].label}
                  {m.earned ? ", conquistada" : ", ainda não"}
                </span>
              </span>
              <RarityTag rarity={m.rarity} />
            </span>
            <span className="medal-goal">{m.goalText}</span>
            {!m.earned && m.goal > 1 && m.progress > 0 && (
              <span className="medal-progress">
                <span className="medal-bar" aria-hidden>
                  <i style={{ "--w": m.progress / m.goal } as CSSProperties} />
                </span>
                <span className="num">
                  {m.progress}/{m.goal}
                </span>
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
