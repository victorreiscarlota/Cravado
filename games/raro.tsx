"use client";

import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { chime, plop, sink } from "@/lib/audio";
import { fmt0 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import {
  buildSet,
  CATEGORIES,
  findAnswer,
  MAX_TEXT,
  RARO_PARAMS,
  raroRules,
  suggest,
  type CategoryId,
  type RaroAnswer,
  type RaroMatch,
  type RaroSet,
  type RaroSetData,
  type RaroTarget,
  type Suggestion,
} from "@/lib/rules/raro";
import { metersFor, shareOfMeters, sinkMs, Sounding, zoneAt } from "./raroScene";
import { RoundResult, TimerBar } from "./ui";

// Each question's answers for the day, loaded once per page and shared by the rounds
const loading = new Map<string, Promise<RaroSet>>();

/** A question's answers for a day, from the server: the same set the ranking scores with. */
function loadSet(day: string, category: CategoryId): Promise<RaroSet> {
  const key = `${day}/${category}`;
  let set = loading.get(key);
  if (!set) {
    set = fetch(`/api/raro/set?d=${day}&c=${encodeURIComponent(category)}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<RaroSetData>;
      })
      .then(buildSet);
    // A failed load is tried again the next time it's asked for
    set.catch(() => loading.delete(key));
    loading.set(key, set);
  }
  return set;
}

const impl: GameImpl<RaroTarget, RaroAnswer> = {
  makeTarget: raroRules.makeTarget,
  prefetch: (targets, day) => targets.forEach((t) => loadSet(day, t.category).catch(() => {})),
  Round: RaroRound,
};

export function RaroGame() {
  return <GameShell slug="raro" impl={impl} />;
}

type Phase = "ask" | "result";
/** How a round ended without an answer from the set. */
type Gave = "skipped" | "timeout";

/** The round's answers: null while they load, and whether loading failed. */
function useRaroSet(day: string, category: CategoryId) {
  const [attempt, setAttempt] = useState(0);
  const key = `${day}/${category}/${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; set: RaroSet | null } | null>(null);
  useEffect(() => {
    let live = true;
    loadSet(day, category).then(
      (set) => {
        if (live) setLoaded({ key, set });
      },
      () => {
        if (live) setLoaded({ key, set: null });
      },
    );
    return () => {
      live = false;
    };
  }, [day, category, key]);
  const current = loaded?.key === key ? loaded : null;
  return { set: current?.set ?? null, failed: current !== null && current.set === null, retry: () => setAttempt((n) => n + 1) };
}

/**
 * An answer we don't know is sent off, without a name, so the answers can grow: the words
 * real players expected to count are the best guide to what's missing.
 */
function reportMiss(category: CategoryId, text: string) {
  send("/api/raro/miss", { category, text });
}

/** An answer we know is counted too, without a name: what players give often becomes worth less. */
function reportHit(category: CategoryId, id: string) {
  send("/api/raro/hit", { category, id });
}

function send(url: string, body: unknown) {
  void fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    keepalive: true,
  }).catch(() => {});
}

function RaroRound({ target, difficulty, day, isLast, onSubmit, onNext }: RoundProps<RaroTarget, RaroAnswer>) {
  const { seconds } = RARO_PARAMS[difficulty];
  const { prompt } = CATEGORIES[target.category];
  const { set, failed, retry } = useRaroSet(day, target.category);
  const [phase, setPhase] = useState<Phase>("ask");
  const [text, setText] = useState("");
  /** The last answer we didn't recognise, and how many there were (to replay the shake). */
  const [miss, setMiss] = useState<{ text: string; n: number } | null>(null);
  const [hit, setHit] = useState<RaroMatch | null>(null);
  const [gave, setGave] = useState<Gave | null>(null);
  /** Suggestions show while typing; Escape, an answer or leaving the box hides them. */
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  // Typing stays quick in big sets: suggestions catch up a moment later
  const typed = useDeferredValue(text);
  const options = useMemo(() => (set && open ? suggest(set, typed) : []), [set, open, typed]);
  const listOpen = options.length > 0;
  const optionId = (i: number) => `${id}-option-${i}`;

  // Keep the highlighted suggestion in view when the list scrolls (very large text)
  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  function finishEmpty(how: Gave) {
    if (phase !== "ask") return;
    chime(0, 0.1);
    setGave(how);
    onSubmit(0, { text: "" });
    setPhase("result");
  }

  // The clock starts once the answers are in: a slow connection never costs time
  useAfter(phase === "ask" && seconds !== null && set !== null, (seconds ?? 0) * 1000, () => finishEmpty("timeout"));

  function answer(raw: string) {
    const typed = raw.trim();
    if (!typed || phase !== "ask" || !set) return;
    setOpen(false);
    setActive(-1);
    const found = findAnswer(set, typed);
    if (!found) {
      // Not in the set: it never counts. Say so, keep the text to fix, and let them try again.
      setMiss((m) => ({ text: typed, n: (m?.n ?? 0) + 1 }));
      buzz(20);
      plop(0, 0.08);
      reportMiss(target.category, typed);
      input.current?.select();
      return;
    }
    reportHit(target.category, found.id);
    // The weight goes in with a plop and is let down to its depth (longer and lower the
    // rarer); the verdict sounds when it stops
    const share = shareOfMeters(metersFor(found.depth));
    const down = sinkMs(share) / 1000;
    plop(0.02);
    if (share > 0) sink(share, down, 0.05);
    chime(found.points, share > 0 ? down : 0.2);
    setHit(found);
    onSubmit(found.points, { text: typed });
    setPhase("result");
  }

  /** A suggestion is an answer from the set: choosing one answers with it. */
  function choose(option: Suggestion) {
    setText(option.name);
    answer(option.name);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!set) return;
      e.preventDefault();
      if (!open) setOpen(true);
      const n = options.length;
      const down = e.key === "ArrowDown";
      if (n) setActive((a) => (down ? (a + 1) % n : a <= 0 ? n - 1 : a - 1));
    } else if (e.key === "Enter" && listOpen && active >= 0) {
      // The highlighted suggestion, rather than the text as typed
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === "Escape" && listOpen) {
      e.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }

  if (phase === "result") {
    const meters = hit ? metersFor(hit.depth) : 0;
    const rare = set?.entries.at(-1);
    const rows = hit
      ? [
          { label: "Sua resposta", value: hit.name },
          { label: "Profundidade", value: `${fmt0(meters)} m, ${zoneAt(meters).toLowerCase()}` },
        ]
      : [
          { label: "Sua resposta", value: gave === "timeout" ? "O tempo acabou" : "Você pulou" },
          ...(rare ? [{ label: "Uma rara", value: rare.name }] : []),
        ];
    return (
      <RoundResult score={hit?.points ?? 0} isLast={isLast} onNext={onNext} rows={rows}>
        <p className="raro-asked muted">{prompt}</p>
        <Sounding set={set} hit={hit} none={gave === "timeout" ? "O tempo acabou" : "Sem resposta"} />
      </RoundResult>
    );
  }

  return (
    <form
      className="raro"
      onSubmit={(e) => {
        e.preventDefault();
        answer(text);
      }}
    >
      {seconds !== null && set && <TimerBar ms={seconds * 1000} />}
      <label className="raro-label" htmlFor={`${id}-input`}>
        <span className="raro-prompt">{prompt}</span>
        <span className="small muted">
          {set ? `${fmt0(set.entries.length)} respostas aceitas. ` : ""}As comuns ficam no raso, as raras vão fundo
        </span>
      </label>
      <div className="raro-field">
        <input
          ref={input}
          id={`${id}-input`}
          className="raro-input"
          type="text"
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={listOpen ? `${id}-options` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={listOpen && active >= 0 ? optionId(active) : undefined}
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          spellCheck={false}
          enterKeyHint="go"
          maxLength={MAX_TEXT}
          placeholder="Sua resposta"
          aria-invalid={miss ? true : undefined}
          aria-describedby="raro-note"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => {
            setOpen(false);
            setActive(-1);
          }}
        />
        {listOpen && (
          <ul id={`${id}-options`} className="raro-options" role="listbox" aria-label="Sugestões">
            {options.map((o, i) => (
              <li
                key={o.index}
                id={optionId(i)}
                className="raro-option"
                role="option"
                aria-selected={i === active}
                // Keeps the focus (and the phone's keyboard) in the box. Hovering only shows,
                // it doesn't highlight: a list opening under a resting mouse mustn't change
                // what Enter answers
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(o)}
              >
                <span className="raro-option-name">{o.name}</span>
                {o.alias && <span className="raro-option-alias">{o.alias}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
      {/* The suggestions open over the note; the note's ends would show beside them, so it steps out */}
      <p id="raro-note" className="raro-note small" aria-live="polite" data-covered={listOpen || undefined}>
        {miss ? (
          <span key={miss.n} className="raro-miss">
            “{miss.text}” não está na lista. Tente outra resposta
          </span>
        ) : failed ? (
          <>
            Não deu para carregar as respostas.{" "}
            <button type="button" className="link-button" onClick={retry}>
              Tentar de novo
            </button>
          </>
        ) : set ? (
          "Escolha uma sugestão ou escreva a sua. Acentos e pequenos erros de digitação não contam"
        ) : (
          "Carregando as respostas…"
        )}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={() => finishEmpty("skipped")}>
          Pular
        </button>
        <button type="submit" className="btn btn-game" disabled={!text.trim() || !set}>
          Responder
        </button>
      </div>
    </form>
  );
}
