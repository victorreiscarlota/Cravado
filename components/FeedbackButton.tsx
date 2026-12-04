"use client";

import { useId, useRef } from "react";
import { SITE } from "@/lib/site";

/** The link that opens X with a tweet already addressed to the game's account. */
export const feedbackTweetUrl = (handle: string) =>
  `https://x.com/intent/post?text=${encodeURIComponent(`@${handle} `)}`;

/**
 * "Feedback" in the footer. It doesn't just send people away: a small window first says
 * where feedback goes and what will happen, then opens X with the tweet started.
 */
export function FeedbackButton() {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  if (!SITE.feedbackHandle) return null;
  return (
    <>
      <button type="button" className="footer-button" onClick={() => ref.current?.showModal()}>
        Feedback
      </button>
      <dialog
        ref={ref}
        className="editor feedback"
        aria-labelledby={`${id}-title`}
        // A press on the dimmed area outside the window closes it
        onClick={(e) => e.target === e.currentTarget && ref.current?.close()}
      >
        <div className="feedback-body">
          <h2 id={`${id}-title`}>Conte o que achou</h2>
          <p>
            Ideias de jogos, respostas que faltam no Raro, erros e elogios chegam pelo X, em <strong>@{SITE.feedbackHandle}</strong>.
          </p>
          <p className="muted small">
            Vamos abrir o X com um tweet já endereçado ao jogo. Você escreve e publica com a sua conta, e o tweet fica público.
          </p>
          <div className="actions">
            <button type="button" className="btn btn-ghost" onClick={() => ref.current?.close()}>
              Agora não
            </button>
            <a
              className="btn btn-game"
              href={feedbackTweetUrl(SITE.feedbackHandle)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => ref.current?.close()}
            >
              Escrever tweet
            </a>
          </div>
        </div>
      </dialog>
    </>
  );
}
