import {
  Award,
  CalendarCheck,
  CalendarRange,
  Crosshair,
  Flame,
  Footprints,
  Gem,
  Mountain,
  Shapes,
  Sprout,
  Sun,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import type { Achievement, AchievementId } from "@/lib/achievements";

const ICONS: Record<AchievementId, LucideIcon> = {
  primeiro: Footprints,
  dez: Sprout,
  cinquenta: Award,
  cem: Trophy,
  seq3: Flame,
  seq7: CalendarCheck,
  seq30: CalendarRange,
  ecletico: Shapes,
  "sem-rodinhas": Mountain,
  "dia-cheio": Sun,
  afiado: Crosshair,
  cirurgico: Gem,
  cravou: Target,
};

export function MedalIcon({ id, size = 20 }: { id: AchievementId; size?: number }) {
  const Icon = ICONS[id];
  return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}

/** The medal grid: earned ones in the profile's colour, the rest muted with how close they are. */
export function Medals({ medals }: { medals: Achievement[] }) {
  return (
    <ul className="medals">
      {medals.map((m, i) => (
        <li key={m.id} className={`medal ${m.earned ? "is-earned" : ""}`} style={{ "--i": i } as CSSProperties}>
          <span className="medal-icon">
            <MedalIcon id={m.id} />
          </span>
          <span className="medal-text">
            <span className="medal-title">
              {m.title}
              <span className="sr-only">{m.earned ? ", conquistada" : ", ainda não"}</span>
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
