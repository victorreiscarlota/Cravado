"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { Countdown } from "@/components/Countdown";
import { GamePreview } from "@/components/GamePreview";
import { NavLink } from "@/components/NavLink";
import { StepRuler } from "@/components/Ruler";
import { DIFFICULTIES } from "@/lib/config";
import { useToday } from "@/lib/clock";
import { formatLongDate, puzzleNumber } from "@/lib/daily";
import { fmt1, plural, sum } from "@/lib/format";
import { GAMES, type GameMeta } from "@/lib/games";
import { PLAYERS_MIN, simulatedPlaying } from "@/lib/players";
import { anyStreak, dailyEntry, lastGame, useStore, type Store } from "@/lib/storage";

const TOTAL_CHALLENGES = GAMES.length * DIFFICULTIES.length;

function useBoard() {
  const today = useToday();
  const store = useStore();
  const finished = GAMES.flatMap((g) =>
    DIFFICULTIES.map((d) => dailyEntry(store, g.slug, d.id, today)).filter((e) => e?.done),
  );
  return { today, store, finished };
}

/**
 * How many people play. On the live site: how many really played today, once there are
 * enough to say so (see lib/players.ts). On a local dev server and on Vercel preview
 * deployments only (private, never ocravado.com.br): a simulated "playing now" number that
 * follows the day, to see how the counter looks. Both checks are fixed at build time.
 */
function PlayersToday() {
  const simulate = process.env.NODE_ENV === "development" || process.env.NEXT_PUBLIC_VERCEL_ENV === "preview";
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (simulate) {
      const tick = () => setCount(simulatedPlaying());
      tick();
      const timer = setInterval(tick, 30_000);
      return () => clearInterval(timer);
    }
    let live = true;
    fetch("/api/players")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { today?: number } | null) => live && typeof d?.today === "number" && setCount(d.today))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [simulate]);
  if (count === null || (!simulate && count < PLAYERS_MIN)) return null;
  return (
    <p className="today-players small">
      <span className="num">{count.toLocaleString("pt-BR")}</span> {simulate ? "pessoas jogando agora" : "pessoas jogaram hoje"}
    </p>
  );
}

/** The hero's right side: today's challenge number, progress, streak and countdown. */
export function TodayPanel() {
  const { today, store, finished } = useBoard();
  const totalToday = sum(finished.map((e) => sum(e!.rounds)));
  const streak = store && today ? anyStreak(store, today) : 0;
  const cells = Array.from({ length: TOTAL_CHALLENGES }, (_, i) => (i < finished.length ? "filled" : ""));

  return (
    <aside className="today" aria-label="Desafio de hoje">
      <div className="today-head">
        <span className="small muted">Desafio de hoje</span>
        <span className="today-number display num">{today ? `#${puzzleNumber(today)}` : "—"}</span>
        <span className="small muted today-date">{today ? formatLongDate(today) : " "}</span>
      </div>

      <div className="today-progress">
        <div className="today-row">
          <span className="small">Feitos hoje</span>
          <span className="small num">
            {finished.length} de {TOTAL_CHALLENGES}
            {finished.length > 0 && <span className="muted"> · {fmt1(totalToday)} pts</span>}
          </span>
        </div>
        <StepRuler cells={cells} />
      </div>

      <PlayersToday />

      <dl className="today-stats">
        <div>
          <dt className="small muted">Sequência</dt>
          <dd className="num">{plural(streak, "dia", "dias")}</dd>
        </div>
        <div>
          <dt className="small muted">Próximo desafio</dt>
          <dd>
            <Countdown />
          </dd>
        </div>
      </dl>

      <NavLink href="/perfil" className="today-link">
        Estatísticas
        <ArrowRight size={18} strokeWidth={1.5} aria-hidden />
      </NavLink>
    </aside>
  );
}

/** Today's games. The one opened last leads; until there is one, a different game leads each day. */
export function GameBoard() {
  const { today, store } = useBoard();
  const offset = today ? (puzzleNumber(today) - 1) % GAMES.length : 0;
  const daily = [...GAMES.slice(offset), ...GAMES.slice(0, offset)];
  const last = lastGame(store);
  const featured = daily.find((g) => g.slug === last) ?? daily[0];
  const rest = daily.filter((g) => g !== featured);

  return (
    <section className="board" aria-label="Jogos de hoje">
      <GameCard game={featured} store={store} today={today} featured />
      <div className="card-grid">
        {rest.map((g) => (
          <GameCard key={g.slug} game={g} store={store} today={today} />
        ))}
      </div>
    </section>
  );
}

function GameCard({
  game,
  store,
  today,
  featured,
}: {
  game: GameMeta;
  store: Store | null;
  today: string | null;
  featured?: boolean;
}) {
  const [liveRef, live] = useLiveOnTouch();
  return (
    <NavLink
      ref={liveRef}
      href={`/${game.slug}`}
      className={`game-card ${featured ? "is-featured" : ""}`}
      data-game={game.slug}
      data-live={live || undefined}
    >
      <span className="card-preview">
        <GamePreview slug={game.slug} />
      </span>
      <span className="card-body">
        <span className="card-name display">{game.name}</span>
        <span className="card-short">{game.short}</span>
        <span className="card-status">
          {DIFFICULTIES.map((d) => {
            const entry = dailyEntry(store, game.slug, d.id, today);
            const done = entry?.done;
            return (
              <span key={d.id} className={`mode ${done ? "is-done" : ""}`}>
                <span className="mode-label">{d.label}</span>
                <span className="mode-value num">
                  {done ? fmt1(sum(entry.rounds)) : entry?.rounds.length ? "…" : "—"}
                </span>
              </span>
            );
          })}
          <ArrowRight className="card-arrow" size={18} strokeWidth={1.5} aria-hidden />
        </span>
      </span>
    </NavLink>
  );
}

/**
 * Phones have no hover, so a card's preview animates while the card is mostly on screen instead.
 * On devices with a mouse this stays off and CSS :hover does the job.
 */
function useLiveOnTouch() {
  const ref = useRef<HTMLAnchorElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: none)").matches) return;
    const io = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, on] as const;
}
