"use client";

import { ArrowRight, Headphones, VolumeX } from "lucide-react";
import { setMuted, useMuted } from "@/lib/audio";
import { AUTH_ENABLED } from "@/lib/auth";
import { useEffect, useRef, useState, type ComponentType, type CSSProperties } from "react";
import { AdSlot } from "@/components/AdSlot";
import { Countdown } from "@/components/Countdown";
import { CountUp } from "@/components/CountUp";
import { GamePreview } from "@/components/GamePreview";
import { NavLink } from "@/components/NavLink";
import { ResultScale, StepRuler } from "@/components/Ruler";
import { DIFFICULTIES, difficultyLabel, MAX_SCORE, ROUNDS, type Difficulty } from "@/lib/config";
import { useToday } from "@/lib/clock";
import { dailyRng, dateKey, mulberry32, puzzleNumber, type Rng } from "@/lib/daily";
import { fmt1, plural, sum, tier, verdict } from "@/lib/format";
import { GAMES, getGame, type GameMeta, type GameSlug } from "@/lib/games";
import { shareResult, shareText } from "@/lib/share";
import {
  bestDaily,
  dailyEntry,
  gameStreak,
  preferredDifficulty,
  recordPractice,
  saveDailyRounds,
  setLastGame,
  setPreferredDifficulty,
  useStore,
  type Store,
} from "@/lib/storage";
import { markPlayed } from "@/lib/played";

export interface RoundProps<T, A = unknown> {
  target: T;
  difficulty: Difficulty;
  /** The challenge's date; a practice run takes today's. */
  day: string;
  isLast: boolean;
  /**
   * Call once, as soon as the player commits an answer. The score and the answer are saved
   * immediately; the answer is what the ranking's server scores again (see lib/rules).
   */
  onSubmit: (score: number, answer: A) => void;
  /** Call when the player leaves the round's feedback screen. */
  onNext: () => void;
}

export interface GameImpl<T, A = unknown> {
  /**
   * Builds round `index` from the seeded generator. Must only use `rng` for randomness.
   * `day` is the daily challenge's date; practice runs have none.
   */
  makeTarget: (rng: Rng, difficulty: Difficulty, index: number, day?: string) => T;
  /** Starts loading what the rounds will need (Raro's answers) as soon as a run begins. */
  prefetch?: (targets: T[], day: string) => void;
  Round: ComponentType<RoundProps<T, A>>;
}

type Mode = "daily" | "practice";

interface Run<T> {
  id: number;
  mode: Mode;
  difficulty: Difficulty;
  day: string;
  targets: T[];
  scores: number[];
  /** Each round's answer, lined up with `scores`; null where an older save has none. */
  answers: unknown[];
  index: number;
}

interface Finished {
  mode: Mode;
  difficulty: Difficulty;
  day: string;
  scores: number[];
}

const AUDIO_GAMES: GameSlug[] = ["tom", "ritmo", "tempo"];

export function GameShell<T, A>({ slug, impl }: { slug: GameSlug; impl: GameImpl<T, A> }) {
  const meta = getGame(slug);
  const today = useToday();
  const store = useStore();
  const [run, setRun] = useState<Run<T> | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const roundKey = run ? `${run.id}-${run.index}` : null;

  // The home page puts this game first next time.
  useEffect(() => setLastGame(slug), [slug]);

  // On phones the title and switch push the play area down: scroll it into view each round.
  useEffect(() => {
    const el = stageRef.current;
    if (!roundKey || !el || !window.matchMedia("(max-width: 760px)").matches) return;
    const top = el.getBoundingClientRect().top;
    if (top > 96 || top < 0) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [roundKey]);

  const difficulty = preferredDifficulty(store);
  const entry = dailyEntry(store, slug, difficulty, today);

  const buildTargets = (rng: Rng, d: Difficulty, day?: string) =>
    Array.from({ length: ROUNDS }, (_, i) => impl.makeTarget(rng, d, i, day));

  function chooseDifficulty(d: Difficulty) {
    setFinished(null);
    setPreferredDifficulty(d);
  }

  function startDaily() {
    if (!today) return;
    const played = entry?.rounds ?? [];
    const targets = buildTargets(dailyRng(slug, difficulty, today), difficulty, today);
    impl.prefetch?.(targets.slice(played.length), today);
    setFinished(null);
    setRun({
      id: Math.random(),
      mode: "daily",
      difficulty,
      day: today,
      targets,
      scores: played,
      answers: played.map((_, i) => entry?.answers?.[i] ?? null),
      index: played.length,
    });
  }

  function startPractice() {
    const seed = Math.floor(Math.random() * 2 ** 32);
    const targets = buildTargets(mulberry32(seed), difficulty);
    const day = today ?? dateKey();
    impl.prefetch?.(targets, day);
    setFinished(null);
    setRun({
      id: Math.random(),
      mode: "practice",
      difficulty,
      day,
      targets,
      scores: [],
      answers: [],
      index: 0,
    });
  }

  function submit(score: number, answer: A) {
    if (!run || run.scores.length > run.index) return;
    const scores = [...run.scores, score];
    const answers = [...run.answers, answer];
    if (run.mode === "daily") saveDailyRounds(slug, run.difficulty, run.day, scores, answers);
    else if (scores.length >= ROUNDS) recordPractice(slug, run.difficulty, sum(scores));
    markPlayed();
    setRun({ ...run, scores, answers });
  }

  function next() {
    if (!run) return;
    if (run.index + 1 >= ROUNDS) {
      setFinished({ mode: run.mode, difficulty: run.difficulty, day: run.day, scores: run.scores });
      setRun(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setRun({ ...run, index: run.index + 1 });
    }
  }

  if (run) {
    const Round = impl.Round;
    return (
      <section ref={stageRef} className="stage is-playing" aria-live="polite">
        <div className="play-head">
          <span className="small muted">
            {run.mode === "daily" ? `Desafio #${puzzleNumber(run.day)}` : "Treino"} · {difficultyLabel(run.difficulty)}
          </span>
          <span className="small muted">
            Rodada {run.index + 1} de {ROUNDS} · <span className="num">{fmt1(sum(run.scores))}</span>
          </span>
        </div>
        <StepRuler
          cells={Array.from({ length: ROUNDS }, (_, i) => {
            const s = run.scores[i];
            return s !== undefined ? `tier-${tier(s)}` : i === run.index ? "current" : "";
          })}
        />
        <Round
          key={`${run.id}-${run.index}`}
          target={run.targets[run.index]}
          difficulty={run.difficulty}
          day={run.day}
          isLast={run.index === ROUNDS - 1}
          onSubmit={submit}
          onNext={next}
        />
        {run.mode === "practice" && (
          <button type="button" className="link-button small" onClick={() => setRun(null)}>
            Sair do treino
          </button>
        )}
      </section>
    );
  }

  const shown: Finished | null =
    finished ?? (entry?.done && today ? { mode: "daily", difficulty, day: today, scores: entry.rounds } : null);

  return (
    <>
      <DifficultySwitch value={difficulty} onChange={chooseDifficulty} store={store} slug={slug} today={today} />
      {shown ? (
        <ResultPanel
          key={`result-${difficulty}`}
          meta={meta}
          result={shown}
          store={store}
          today={today}
          onPractice={startPractice}
          onSwitch={chooseDifficulty}
        />
      ) : (
        <Intro
          key={`intro-${difficulty}`}
          meta={meta}
          today={today}
          partial={entry?.rounds.length ?? 0}
          onDaily={startDaily}
          onPractice={startPractice}
        />
      )}
    </>
  );
}

function DifficultySwitch({
  value,
  onChange,
  store,
  slug,
  today,
}: {
  value: Difficulty;
  onChange: (d: Difficulty) => void;
  store: Store | null;
  slug: GameSlug;
  today: string | null;
}) {
  return (
    <div
      className="difficulty"
      role="radiogroup"
      aria-label="Dificuldade"
      style={{ "--active": DIFFICULTIES.findIndex((d) => d.id === value) } as CSSProperties}
    >
      {/* One thumb that slides between the options, instead of each option lighting up */}
      <span className="difficulty-thumb" aria-hidden />
      {DIFFICULTIES.map((d) => {
        const done = dailyEntry(store, slug, d.id, today)?.done;
        return (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={value === d.id}
            className={`difficulty-option ${value === d.id ? "is-active" : ""}`}
            onClick={() => onChange(d.id)}
          >
            {d.label}
            {done && <span className="difficulty-check" aria-label="feito hoje" />}
          </button>
        );
      })}
    </div>
  );
}

function Intro({
  meta,
  today,
  partial,
  onDaily,
  onPractice,
}: {
  meta: GameMeta;
  today: string | null;
  partial: number;
  onDaily: () => void;
  onPractice: () => void;
}) {
  return (
    <section className="stage intro">
      <IntroArt slug={meta.slug} />
      <p className="eyebrow">{today ? `Desafio #${puzzleNumber(today)}` : "Desafio de hoje"}</p>
      <div className="actions">
        <button type="button" className="btn btn-game" disabled={!today} onClick={onDaily}>
          {partial ? `Continuar · rodada ${partial + 1}/${ROUNDS}` : "Jogar"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onPractice}>
          Treinar
        </button>
      </div>
      {AUDIO_GAMES.includes(meta.slug) && <AudioNote />}
    </section>
  );
}

/** Games played by ear: a hint about headphones, or a way back if sounds are off. */
function AudioNote() {
  const muted = useMuted();
  if (muted) {
    return (
      <p className="small intro-note is-muted">
        <VolumeX size={16} strokeWidth={1.5} aria-hidden />
        Os sons estão desligados
        <button type="button" className="link-button" onClick={() => setMuted(false)}>
          Ligar sons
        </button>
      </p>
    );
  }
  return (
    <p className="small muted intro-note">
      <Headphones size={16} strokeWidth={1.5} aria-hidden />
      Use fones ou aumente o volume
    </p>
  );
}

/** The game's card illustration, playing once shortly after the page opens. */
function IntroArt({ slug }: { slug: GameSlug }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLive(true), 350);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="intro-art" data-game={slug} data-live={live || undefined} aria-hidden>
      <GamePreview slug={slug} />
    </div>
  );
}

function ResultPanel({
  meta,
  result,
  store,
  today,
  onPractice,
  onSwitch,
}: {
  meta: GameMeta;
  result: Finished;
  store: Store | null;
  today: string | null;
  onPractice: () => void;
  onSwitch: (d: Difficulty) => void;
}) {
  const total = sum(result.scores);
  const daily = result.mode === "daily";
  const streak = store && today ? gameStreak(store, meta.slug, today) : 0;
  const best = store ? bestDaily(store, meta.slug, result.difficulty) : 0;
  const practiceBest = store?.practice[meta.slug]?.[result.difficulty]?.best ?? 0;

  const other: Difficulty = result.difficulty === "facil" ? "dificil" : "facil";
  const otherPending = daily && !dailyEntry(store, meta.slug, other, today)?.done;

  const remaining = GAMES.filter(
    (g) => g.slug !== meta.slug && !dailyEntry(store, g.slug, result.difficulty, today)?.done,
  );
  const nextUp = remaining.find((g) => GAMES.indexOf(g) > GAMES.indexOf(meta)) ?? remaining[0];

  return (
    <>
      <section className="stage result">
        <p className="eyebrow">
          {daily ? `Desafio #${puzzleNumber(result.day)}` : "Treino"} · {difficultyLabel(result.difficulty)}
        </p>
        <p className="score-big">
          <span className="num">
            <CountUp value={total} ms={900} />
          </span>
          <span className="score-max">/{MAX_SCORE}</span>
        </p>
        <p className="verdict">{verdict(total)}</p>
        <ResultScale scores={result.scores} />

        <div className="actions">
          {daily && <ShareButton meta={meta} result={result} />}
          {otherPending ? (
            <button type="button" className="btn btn-ghost" onClick={() => onSwitch(other)}>
              Jogar no {difficultyLabel(other).toLowerCase()}
            </button>
          ) : (
            <button type="button" className={daily ? "btn btn-ghost" : "btn btn-game"} onClick={onPractice}>
              {daily ? "Treinar mais" : "Jogar de novo"}
            </button>
          )}
        </div>
        {otherPending && (
          <button type="button" className="link-button small" onClick={onPractice}>
            ou treinar
          </button>
        )}

        <dl className="stats">
          {daily ? (
            <>
              <div>
                <dt>Sequência</dt>
                <dd className="num">{plural(streak, "dia", "dias")}</dd>
              </div>
              <div>
                <dt>Recorde</dt>
                <dd className="num">{fmt1(best)}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt>Recorde</dt>
              <dd className="num">{fmt1(practiceBest)}</dd>
            </div>
          )}
          <div>
            <dt>Próximo</dt>
            <dd>
              <Countdown />
            </dd>
          </div>
        </dl>

        {nextUp ? (
          <NavLink href={`/${nextUp.slug}`} className="next-game" data-game={nextUp.slug}>
            <span className="small muted next-game-label">Próximo jogo</span>
            <span className="next-game-name">
              <span className="nav-dot" aria-hidden />
              {nextUp.name}
            </span>
            <ArrowRight className="next-game-arrow" size={18} strokeWidth={1.5} aria-hidden />
          </NavLink>
        ) : (
          daily && <p className="small muted">Tudo feito por hoje</p>
        )}

        {daily && AUTH_ENABLED && (
          <NavLink
            href={`/ranking?jogo=${meta.slug}${result.difficulty === "dificil" ? "&nivel=dificil" : ""}`}
            className="ranking-link small"
          >
            Ver o ranking de hoje
            <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
          </NavLink>
        )}
      </section>
      <AdSlot slot="result" />
    </>
  );
}

function ShareButton({ meta, result }: { meta: GameMeta; result: Finished }) {
  const [label, setLabel] = useState("Compartilhar");

  async function onClick() {
    const text = shareText({
      gameName: `${meta.name} · ${difficultyLabel(result.difficulty)}`,
      puzzle: puzzleNumber(result.day),
      rounds: result.scores,
      path: `/${meta.slug}`,
    });
    const outcome = await shareResult(text);
    if (outcome === "copied") setLabel("Copiado");
    else if (outcome === "failed") setLabel("Não deu para copiar");
    else return;
    setTimeout(() => setLabel("Compartilhar"), 2200);
  }

  return (
    <button type="button" className="btn btn-game" onClick={onClick}>
      {label}
    </button>
  );
}
