"use client";

import { useRef, useState } from "react";
import { GameShell, type GameImpl, type RoundProps } from "@/components/GameShell";
import { useAfter } from "@/components/hooks";
import { chime, plop, sink } from "@/lib/audio";
import { fmt0 } from "@/lib/format";
import { buzz } from "@/lib/haptics";
import {
  findAnswer,
  getList,
  MAX_TEXT,
  RARO_PARAMS,
  raroRules,
  type CategoryId,
  type RaroAnswer,
  type RaroMatch,
  type RaroTarget,
} from "@/lib/rules/raro";
import { metersFor, shareOfMeters, sinkMs, Sounding, zoneAt } from "./raroScene";
import { RoundResult, TimerBar } from "./ui";

const impl: GameImpl<RaroTarget, RaroAnswer> = {
  makeTarget: raroRules.makeTarget,
  Round: RaroRound,
};

export function RaroGame() {
  return <GameShell slug="raro" impl={impl} />;
}

type Phase = "ask" | "result";
/** How a round ended without an answer from the list. */
type Gave = "skipped" | "timeout";

/**
 * An answer we don't know is sent off, without a name, so the lists can grow: the words
 * real players expected to count are the best guide to what's missing.
 */
function reportMiss(category: CategoryId, text: string) {
  void fetch("/api/raro/miss", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ category, text }),
    keepalive: true,
  }).catch(() => {});
}

function RaroRound({ target, difficulty, isLast, onSubmit, onNext }: RoundProps<RaroTarget, RaroAnswer>) {
  const { seconds } = RARO_PARAMS[difficulty];
  const list = getList(target.category);
  const last = Math.max(1, list.entries.length - 1);
  const [phase, setPhase] = useState<Phase>("ask");
  const [text, setText] = useState("");
  /** The last answer we didn't recognise, and how many there were (to replay the shake). */
  const [miss, setMiss] = useState<{ text: string; n: number } | null>(null);
  const [hit, setHit] = useState<RaroMatch | null>(null);
  const [gave, setGave] = useState<Gave | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function finishEmpty(how: Gave) {
    if (phase !== "ask") return;
    chime(0, 0.1);
    setGave(how);
    onSubmit(0, { text: "" });
    setPhase("result");
  }

  useAfter(phase === "ask" && seconds !== null, (seconds ?? 0) * 1000, () => finishEmpty("timeout"));

  function answer() {
    const typed = text.trim();
    if (!typed || phase !== "ask") return;
    const found = findAnswer(target.category, typed);
    if (!found) {
      // Not on the list: it never counts. Say so, keep the text to fix, and let them try again.
      setMiss((m) => ({ text: typed, n: (m?.n ?? 0) + 1 }));
      buzz(20);
      plop(0, 0.08);
      reportMiss(target.category, typed);
      input.current?.select();
      return;
    }
    // The weight goes in with a plop and is let down to its depth (longer and lower the
    // rarer); the verdict sounds when it stops
    const share = shareOfMeters(metersFor(found.rank / last));
    const down = sinkMs(share) / 1000;
    plop(0.02);
    if (share > 0) sink(share, down, 0.05);
    chime(found.points, share > 0 ? down : 0.2);
    setHit(found);
    onSubmit(found.points, { text: typed });
    setPhase("result");
  }

  if (phase === "result") {
    const meters = hit ? metersFor(hit.rank / last) : 0;
    const rows = hit
      ? [
          { label: "Sua resposta", value: hit.name },
          { label: "Profundidade", value: `${fmt0(meters)} m, ${zoneAt(meters).toLowerCase()}` },
        ]
      : [
          { label: "Sua resposta", value: gave === "timeout" ? "O tempo acabou" : "Você pulou" },
          { label: "Uma rara", value: list.entries[last].name },
        ];
    return (
      <RoundResult score={hit?.points ?? 0} isLast={isLast} onNext={onNext} rows={rows}>
        <p className="raro-asked muted">{list.prompt}</p>
        <Sounding list={list} hit={hit} none={gave === "timeout" ? "O tempo acabou" : "Sem resposta"} />
      </RoundResult>
    );
  }

  return (
    <form
      className="raro"
      onSubmit={(e) => {
        e.preventDefault();
        answer();
      }}
    >
      {seconds !== null && <TimerBar ms={seconds * 1000} />}
      <label className="raro-label">
        <span className="raro-prompt">{list.prompt}</span>
        <span className="small muted">
          {fmt0(list.entries.length)} respostas aceitas. As comuns ficam no raso, as raras vão fundo
        </span>
        <input
          ref={input}
          className="raro-input"
          type="text"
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
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <p id="raro-note" className="raro-note small" aria-live="polite">
        {miss ? (
          <span key={miss.n} className="raro-miss">
            “{miss.text}” não está na lista. Tente outra resposta
          </span>
        ) : (
          "Só valem respostas da lista. Acentos e pequenos erros de digitação não contam"
        )}
      </p>
      <div className="actions">
        <button type="button" className="btn btn-ghost" onClick={() => finishEmpty("skipped")}>
          Pular
        </button>
        <button type="submit" className="btn btn-game" disabled={!text.trim()}>
          Responder
        </button>
      </div>
    </form>
  );
}
