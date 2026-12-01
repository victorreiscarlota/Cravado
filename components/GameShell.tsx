"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type ComponentType } from "react";
import { AdSlot } from "@/components/AdSlot";
import { Countdown } from "@/components/Countdown";
import { CountUp } from "@/components/CountUp";
import { ResultScale, StepRuler } from "@/components/Ruler";
import { DIFFICULTIES, difficultyLabel, MAX_SCORE, ROUNDS, type Difficulty } from "@/lib/config";
import { useToday } from "@/lib/clock";
import { dailyRng, formatLongDate, mulberry32, puzzleNumber, type Rng } from "@/lib/daily";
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
  setPreferredDifficulty,
  useStore,
  type Store,
} from "@/lib/storage";

export interface RoundProps<T> {
  target: T;
  difficulty: Difficulty;
  isLast: boolean;
  /** Call once, as soon as the player commits an answer. The score is saved immediately. */
  onSubmit: (score: number) => void;
  /** Call when the player leaves the round's feedback screen. */
  onNext: () => void;
}

export interface GameImpl<T> {
  /** Builds round `index` from the seeded generator. Must only use `rng` for randomness. */
  makeTarget: (rng: Rng, difficulty: Difficulty, index: number) => T;
  Round: ComponentType<RoundProps<T>>;
}

type Mode = "daily" | "practice";

interface Run<T> {
  id: number;
  mode: Mode;
  difficulty: Difficulty;
  day: string;
  targets: T[];
  scores: number[];
  index: number;
}

interface Finished {
  mode: Mode;
  difficulty: Difficulty;
  day: string;
  scores: number[];
}

const AUDIO_GAMES: GameSlug[] = ["tom", "ritmo", "tempo"];

export function GameShell<T>({ slug, impl }: { slug: GameSlug; impl: GameImpl<T> }) {
  const meta = getGame(slug);
  const today = useToday();
  const store = useStore();
  const [run, setRun] = useState<Run<T> | null>(null);
  const [finished, setFinished] = useState<Finished | null>(null);
  const stageRef = useRef<HTMLElement>(null);
  const roundKey = run ? `${run.id}-${run.index}` : null;

  // On phones the title and switch push the play area down: scroll it into view each round.
  useEffect(() => {
    const el = stageRef.current;
    if (!roundKey || !el || !window.matchMedia("(max-width: 760px)").matches) return;
    const top = el.getBoundingClientRect().top;
    if (top > 96 || top < 0) el.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [roundKey]);

  const difficulty = preferredDifficulty(store);
  const entry = dailyEntry(store, slug, difficulty, today);

  const buildTargets = (rng: Rng, d: Difficulty) =>
    Array.from({ length: ROUNDS }, (_, i) => impl.makeTarget(rng, d, i));

  function chooseDifficulty(d: Difficulty) {
    setFinished(null);
    setPreferredDifficulty(d);
  }

  function startDaily() {
    if (!today) return;
    const played = entry?.rounds ?? [];
    setFinished(null);
    setRun({
      id: Math.random(),
      mode: "daily",
      difficulty,
      day: today,
      targets: buildTargets(dailyRng(slug, difficulty, today), difficulty),
      scores: played,
      index: played.length,
    });
  }

  function startPractice() {
    const seed = Math.floor(Math.random() * 2 ** 32);
    setFinished(null);
    setRun({
      id: Math.random(),
      mode: "practice",
      difficulty,
      day: today ?? "",
      targets: buildTargets(mulberry32(seed), difficulty),
      scores: [],
      index: 0,
    });
  }

  function submit(score: number) {
    if (!run || run.scores.length > run.index) return;
    const scores = [...run.scores, score];
    if (run.mode === "daily") saveDailyRounds(slug, run.difficulty, run.day, scores);
    else if (scores.length >= ROUNDS) recordPractice(slug, run.difficulty, sum(scores));
    setRun({ ...run, scores });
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
          meta={meta}
          result={shown}
          store={store}
          today={today}
          replay={!finished}
          onPractice={startPractice}
          onSwitch={chooseDifficulty}
        />
      ) : (
        <Intro
          meta={meta}
          difficulty={difficulty}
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
    <div className="difficulty" role="radiogroup" aria-label="Dificuldade">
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
  difficulty,
  today,
  partial,
  onDaily,
  onPractice,
}: {
  meta: GameMeta;
  difficulty: Difficulty;
  today: string | null;
  partial: number;
  onDaily: () => void;
  onPractice: () => void;
}) {
  return (
    <section className="stage intro">
      <p className="eyebrow">
        {today ? (
          <>
            Desafio #{puzzleNumber(today)} · {formatLongDate(today)}
          </>
        ) : (
          "Desafio de hoje"
        )}
      </p>
      <ol className="howto">
        {meta.howTo.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="mode-note">
        <strong>{difficultyLabel(difficulty)}:</strong> {meta.modes[difficulty]}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-game" disabled={!today} onClick={onDaily}>
          {partial ? `Continuar na rodada ${partial + 1} de ${ROUNDS}` : "Jogar o desafio do dia"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onPractice}>
          Modo treino
        </button>
      </div>
      <p className="small muted intro-note">
        {AUDIO_GAMES.includes(meta.slug) ? "Aumente o volume ou use fones. " : ""}Cada dificuldade tem o seu desafio do
        dia, igual para todo mundo, com uma tentativa. O treino é infinito.
      </p>
    </section>
  );
}

function ResultPanel({
  meta,
  result,
  store,
  today,
  replay,
  onPractice,
  onSwitch,
}: {
  meta: GameMeta;
  result: Finished;
  store: Store | null;
  today: string | null;
  replay: boolean;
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
          {replay && " · você já jogou hoje"}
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
            ou treinar no {difficultyLabel(result.difficulty).toLowerCase()}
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
                <dt>Recorde ({difficultyLabel(result.difficulty).toLowerCase()})</dt>
                <dd className="num">{fmt1(best)}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt>Recorde no treino</dt>
              <dd className="num">{fmt1(practiceBest)}</dd>
            </div>
          )}
          <div>
            <dt>Próximo desafio</dt>
            <dd>
              <Countdown />
            </dd>
          </div>
        </dl>

        {nextUp ? (
          <Link href={`/${nextUp.slug}`} className="next-game" data-game={nextUp.slug}>
            <span className="small muted next-game-label">Ainda falta hoje no {difficultyLabel(result.difficulty).toLowerCase()}</span>
            <span className="next-game-name">
              <span className="nav-dot" aria-hidden />
              {nextUp.name}
            </span>
            <ArrowRight className="next-game-arrow" size={18} strokeWidth={1.5} aria-hidden />
          </Link>
        ) : (
          daily && <p className="small muted">Você jogou todos os desafios desta dificuldade hoje. Volte amanhã.</p>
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
