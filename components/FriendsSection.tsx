"use client";

import { ArrowRight, Check, ChevronRight, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { notifySocialChanged, SOCIAL_EVENT } from "@/components/AchievementNotifier";
import { Avatar } from "@/components/Avatar";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import type { Achievement } from "@/lib/achievements";
import { fmt0, fmt1, plural } from "@/lib/format";
import type { GameSlug } from "@/lib/games";

interface FriendCard {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
}

interface IncomingRequest {
  userId: string;
  at: number;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
}

interface SearchPlayer {
  id: string;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
  plays: number;
  average: number;
  earnedCount: number;
}

interface InboxPayload {
  optedIn?: boolean;
  friends?: FriendCard[];
  friendRequests?: IncomingRequest[];
}

const MIN_CHARS = 2;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Dedicated Colegas section on /perfil#colegas: clean colleague roster + separate Adicionar colega dialog. */
export function FriendsSection({ currentUserId }: { currentUserId: string }) {
  const inputId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [optedIn, setOptedIn] = useState(false);
  const [friends, setFriends] = useState<FriendCard[]>([]);
  const [requests, setRequests] = useState<IncomingRequest[]>([]);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [optInPromptId, setOptInPromptId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [addNeedsOptIn, setAddNeedsOptIn] = useState(false);
  const [addFeedback, setAddFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const [query, setQuery] = useState("");
  const [searchState, setSearchState] = useState<{
    forQuery: string;
    players: SearchPlayer[];
    error: string | null;
  }>({ forQuery: "", players: [], error: null });

  const openAddDialog = () => {
    setQuery("");
    setOptInPromptId(null);
    setAddFeedback(null);
    setAddNeedsOptIn(false);
    setDialogOpen(true);
  };

  const closeAddDialog = () => {
    setDialogOpen(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen) {
      if (!dialog.open) dialog.showModal();
      inputRef.current?.focus();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [dialogOpen]);

  const loadInbox = useCallback(async () => {
    try {
      const res = await fetch("/api/social/inbox", { cache: "no-store" });
      if (res.status === 503) {
        setUnavailable(true);
        setLoaded(true);
        return;
      }
      if (!res.ok) {
        setLoaded(true);
        return;
      }
      const data = (await res.json()) as InboxPayload;
      setUnavailable(false);
      setOptedIn(Boolean(data.optedIn));
      setFriends(Array.isArray(data.friends) ? data.friends : []);
      setRequests(Array.isArray(data.friendRequests) ? data.friendRequests : []);
      setLoaded(true);
    } catch {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      void loadInbox().then(() => {
        if (!alive) return;
      });
    };
    run();
    window.addEventListener(SOCIAL_EVENT, run);
    return () => {
      alive = false;
      window.removeEventListener(SOCIAL_EVENT, run);
    };
  }, [loadInbox]);

  const trimmed = query.trim();
  const looksLikeEmail = EMAIL_RE.test(trimmed);
  const searchActive = dialogOpen && trimmed.length >= MIN_CHARS;
  const searchLoading = searchActive && !looksLikeEmail && searchState.forQuery !== trimmed;

  useEffect(() => {
    if (!searchActive || looksLikeEmail) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/players/search?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then(async (res) => {
          if (res.status === 429) {
            setSearchState({
              forQuery: trimmed,
              players: [],
              error: "Muitas buscas seguidas. Tente novamente em instantes",
            });
            return;
          }
          if (!res.ok) {
            setSearchState({ forQuery: trimmed, players: [], error: "Não foi possível buscar agora" });
            return;
          }
          const data = (await res.json()) as { players?: SearchPlayer[] };
          const filtered = (data.players ?? []).filter((p) => p.id !== currentUserId);
          setSearchState({ forQuery: trimmed, players: filtered, error: null });
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          setSearchState({ forQuery: trimmed, players: [], error: "Não foi possível buscar agora" });
        });
    }, 240);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchActive, looksLikeEmail, trimmed, currentUserId]);

  if (unavailable) return null;

  const friendIdSet = new Set(friends.map((f) => f.id));
  const requestIdSet = new Set(requests.map((r) => r.userId));

  async function postFriend(
    action: "request" | "accept" | "decline" | "remove",
    targetId: string,
    optInConfirm = false,
  ) {
    setBusyKey(`${action}:${targetId}`);
    setError(null);
    try {
      const res = await fetch("/api/social/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, targetId, optInConfirm }),
      });
      const data = (await res.json().catch(() => ({}))) as { status?: string; error?: string };
      if (!res.ok) {
        if (data.error === "opt-in-required") {
          setOptInPromptId(targetId);
        } else if (data.error === "limit") {
          setError("Limite de colegas atingido");
        } else {
          setError("Não foi possível concluir agora");
        }
        return;
      }
      if (optInConfirm) {
        setOptedIn(true);
        setOptInPromptId(null);
      }
      if (action === "request") {
        if (data.status === "accepted" || data.status === "already-friends") {
          notifySocialChanged();
        } else {
          setSentIds((prev) => new Set(prev).add(targetId));
          notifySocialChanged();
        }
      } else if (action === "remove") {
        setConfirmRemoveId(null);
        setFriends((prev) => prev.filter((f) => f.id !== targetId));
        notifySocialChanged();
      } else {
        setRequests((prev) => prev.filter((r) => r.userId !== targetId));
        notifySocialChanged();
      }
    } catch {
      setError("Sem conexão no momento");
    } finally {
      setBusyKey(null);
    }
  }

  async function submitIdentifier(raw: string, optInConfirm = false) {
    const clean = raw.trim();
    if (clean.length < MIN_CHARS) {
      setAddFeedback({ kind: "error", text: "Digite pelo menos 2 caracteres" });
      return;
    }
    setAddBusy(true);
    setAddFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/social/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "request", identifier: clean, optInConfirm }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        targetName?: string | null;
        error?: string;
      };
      if (!res.ok) {
        if (data.error === "opt-in-required") {
          setAddNeedsOptIn(true);
        } else if (data.error === "not-found") {
          setAddFeedback({ kind: "error", text: "Nenhum jogador encontrado com esse apelido ou e-mail" });
        } else if (data.error === "ambiguous") {
          setAddFeedback({
            kind: "error",
            text: "Mais de um jogador usa esse nome — tente o e-mail ou selecione pela busca abaixo",
          });
        } else if (data.error === "self") {
          setAddFeedback({ kind: "error", text: "Esse é o seu próprio perfil" });
        } else if (data.error === "limit") {
          setAddFeedback({ kind: "error", text: "Limite de colegas atingido" });
        } else if (data.error === "slow-down") {
          setAddFeedback({ kind: "error", text: "Muitas tentativas seguidas. Aguarde um instante" });
        } else {
          setAddFeedback({ kind: "error", text: "Não foi possível enviar o pedido agora" });
        }
        return;
      }
      if (optInConfirm) {
        setOptedIn(true);
        setAddNeedsOptIn(false);
      }
      const who = data.targetName ? ` para ${data.targetName}` : "";
      if (data.status === "accepted") {
        setAddFeedback({ kind: "ok", text: data.targetName ? `${data.targetName} agora é seu colega` : "Vocês agora são colegas" });
      } else if (data.status === "already-friends") {
        setAddFeedback({ kind: "ok", text: data.targetName ? `${data.targetName} já está nos seus colegas` : "Vocês já são colegas" });
      } else {
        setAddFeedback({ kind: "ok", text: `Pedido enviado${who}` });
      }
      setQuery("");
      notifySocialChanged();
    } catch {
      setAddFeedback({ kind: "error", text: "Sem conexão no momento" });
    } finally {
      setAddBusy(false);
    }
  }

  return (
    <section id="colegas" className="profile-section friends-section" aria-labelledby="colegas-heading">
      <div className="friends-head">
        <div className="friends-title-group">
          <h2 id="colegas-heading">Colegas</h2>
          {loaded && <span className="friends-count num">{fmt0(friends.length)}</span>}
        </div>
        <div className="friends-head-actions">
          <NavLink href="/ranking?ver=colegas" className="friends-board-link small">
            Ver placar
            <ArrowRight size={15} strokeWidth={1.5} aria-hidden />
          </NavLink>
          <button type="button" className="icon-button friends-add-trigger" onClick={openAddDialog}>
            <UserPlus size={15} strokeWidth={1.5} aria-hidden />
            Adicionar colega
          </button>
        </div>
      </div>
      <p className="friends-subtitle small muted">Compare resultados diários e acompanhe quem joga com você</p>

      {error && (
        <p className="friends-error small" role="alert">
          {error}
        </p>
      )}

      <div className="friends-sheet">
        {requests.length > 0 && (
          <div className="friends-requests">
            <p className="friends-subhead small muted">
              Pedidos pendentes <span className="num">{fmt0(requests.length)}</span>
            </p>
            <ul className="friends-req-list">
              {requests.map((req) => {
                const busy = busyKey === `accept:${req.userId}` || busyKey === `decline:${req.userId}`;
                return (
                  <li key={req.userId} className="friends-req-item">
                    <NavLink href={`/perfil/${req.userId}`} className="friends-req-who">
                      <Avatar src={req.image} name={req.name} glyph={req.glyph} className="friend-avatar" />
                      <span className="friends-req-text">
                        <span className="friend-name">{req.name}</span>
                        <span className="small muted">Quer ser seu colega</span>
                      </span>
                    </NavLink>
                    <span className="friends-req-actions">
                      <button
                        type="button"
                        className="friends-btn is-accept"
                        disabled={busy}
                        onClick={() => void postFriend("accept", req.userId)}
                      >
                        <Check size={15} strokeWidth={1.5} aria-hidden />
                        Aceitar
                      </button>
                      <button
                        type="button"
                        className="friends-btn"
                        disabled={busy}
                        onClick={() => void postFriend("decline", req.userId)}
                        aria-label={`Recusar pedido de ${req.name}`}
                      >
                        <X size={15} strokeWidth={1.5} aria-hidden />
                        Recusar
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {!loaded ? (
          <p className="small muted friends-loading">Carregando colegas</p>
        ) : friends.length === 0 ? (
          <div className="friends-empty">
            <div className="friends-empty-stage" aria-hidden>
              <svg
                className="friends-empty-scale"
                viewBox="0 0 320 56"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                {/* Baseline & 0..50 calibration ticks */}
                <line x1="16" y1="42" x2="304" y2="42" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
                {Array.from({ length: 25 }, (_, i) => {
                  const x = 16 + i * 12;
                  const major = i % 6 === 0;
                  return (
                    <line
                      key={i}
                      x1={x}
                      y1={major ? 34 : 38}
                      x2={x}
                      y2="42"
                      stroke="currentColor"
                      strokeOpacity={major ? 0.34 : 0.16}
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Your calibration mark */}
                <line x1="238" y1="18" x2="238" y2="42" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.25" />
                <circle cx="238" cy="14" r="4" fill="currentColor" />

                {/* Open dashed slot waiting for a colleague's mark */}
                <line
                  x1="182"
                  y1="20"
                  x2="182"
                  y2="42"
                  stroke="var(--pf, var(--accent))"
                  strokeOpacity="0.55"
                  strokeWidth="1.25"
                  strokeDasharray="2 2.5"
                />
                <circle
                  cx="182"
                  cy="14"
                  r="4.5"
                  fill="var(--paper)"
                  stroke="var(--pf, var(--accent))"
                  strokeWidth="1.5"
                  strokeDasharray="2.5 2"
                />

                {/* Subtle connecting delta span between the two marks */}
                <line
                  x1="187"
                  y1="14"
                  x2="233"
                  y2="14"
                  stroke="currentColor"
                  strokeOpacity="0.2"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
              </svg>
              <div className="friends-empty-legend small muted">
                <span className="friends-empty-key">
                  <i className="is-self" /> Você
                </span>
                <span className="friends-empty-key">
                  <i className="is-slot" /> Colega
                </span>
              </div>
            </div>
            <div className="friends-empty-body">
              <div className="friends-empty-copy">
                <p className="friends-empty-title">Nenhum colega ainda</p>
                <p className="small muted">
                  Adicione pelo apelido ou e-mail, ou encontre jogadores no ranking
                </p>
              </div>
              <NavLink href="/ranking" className="friends-empty-link small">
                Abrir ranking
                <ArrowRight size={15} strokeWidth={1.5} aria-hidden />
              </NavLink>
            </div>
          </div>
        ) : (
          <ul className="friends-grid">
            {friends.map((friend) => {
              const confirming = confirmRemoveId === friend.id;
              const busy = busyKey === `remove:${friend.id}`;
              return (
                <li key={friend.id} className="friend-card">
                  <NavLink href={`/perfil/${friend.id}`} className="friend-card-link">
                    <Avatar src={friend.image} name={friend.name} glyph={friend.glyph} className="friend-avatar" />
                    <span className="friend-identity">
                      <span className="friend-name">{friend.name}</span>
                      {friend.badges.length > 0 && (
                        <span className="friend-badges" aria-label="Insígnias em destaque">
                          {friend.badges.slice(0, 3).map((b) => (
                            <BadgeChip key={b.id} badge={b} size={12} compact />
                          ))}
                        </span>
                      )}
                    </span>
                    <ChevronRight size={15} strokeWidth={1.5} className="friend-chevron" aria-hidden />
                  </NavLink>
                  <div className="friend-card-actions">
                    {confirming ? (
                      <span className="friends-confirm-inline small">
                        <button
                          type="button"
                          className="friends-btn is-danger"
                          disabled={busy}
                          onClick={() => void postFriend("remove", friend.id)}
                        >
                          <UserMinus size={15} strokeWidth={1.5} aria-hidden />
                          Remover
                        </button>
                        <button
                          type="button"
                          className="link-button small"
                          disabled={busy}
                          onClick={() => setConfirmRemoveId(null)}
                        >
                          Manter
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="friend-remove-trigger"
                        onClick={() => setConfirmRemoveId(friend.id)}
                        aria-label={`Remover ${friend.name} dos colegas`}
                        title="Remover colega"
                      >
                        <UserMinus size={15} strokeWidth={1.5} aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <dialog
        ref={dialogRef}
        className="friends-dialog"
        aria-labelledby={`${inputId}-title`}
        onClose={closeAddDialog}
        onClick={(e) => {
          if (e.target === dialogRef.current) closeAddDialog();
        }}
      >
        {dialogOpen && (
          <div className="friends-dialog-inner">
            <div className="friends-dialog-handle" aria-hidden />
            <div className="friends-dialog-head">
              <div>
                <h3 id={`${inputId}-title`}>Adicionar colega</h3>
                <p className="small muted">Por apelido, nome público ou e-mail</p>
              </div>
              <button
                type="button"
                className="friends-dialog-close"
                onClick={closeAddDialog}
                aria-label="Fechar"
              >
                <X size={18} strokeWidth={1.5} aria-hidden />
              </button>
            </div>
            <div className="steps ruler friends-dialog-ruler" aria-hidden />

            <div className="friends-dialog-body">
              <form
                className="friends-dialog-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (trimmed.length < MIN_CHARS || addBusy) return;
                  if (!optedIn) {
                    setAddNeedsOptIn(true);
                    return;
                  }
                  void submitIdentifier(trimmed);
                }}
              >
                <label className="sr-only" htmlFor={inputId}>
                  Apelido, nome ou e-mail do jogador
                </label>
                <div className="friends-dialog-field">
                  <input
                    ref={inputRef}
                    id={inputId}
                    type="text"
                    inputMode="email"
                    className="friends-dialog-input"
                    value={query}
                    placeholder="@apelido ou nome@email.com"
                    maxLength={120}
                    autoComplete="off"
                    autoFocus
                    disabled={addBusy}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setOptInPromptId(null);
                      setAddFeedback(null);
                      setAddNeedsOptIn(false);
                    }}
                  />
                  {query && !addBusy && (
                    <button
                      type="button"
                      className="friends-search-clear"
                      aria-label="Limpar"
                      onClick={() => {
                        setQuery("");
                        setOptInPromptId(null);
                        setAddFeedback(null);
                        setAddNeedsOptIn(false);
                      }}
                    >
                      <X size={15} strokeWidth={1.5} aria-hidden />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="friends-add-submit"
                    disabled={addBusy || trimmed.length < MIN_CHARS}
                  >
                    {addBusy ? "Enviando…" : "Enviar"}
                  </button>
                </div>

                {addNeedsOptIn && (
                  <div className="friends-dialog-optin small">
                    <span className="muted">Mostrar seu nome no ranking para adicionar colegas?</span>
                    <span className="friends-confirm-inline">
                      <button
                        type="button"
                        className="friends-btn is-accept"
                        disabled={addBusy}
                        onClick={() => void submitIdentifier(trimmed, true)}
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        className="link-button small"
                        disabled={addBusy}
                        onClick={() => setAddNeedsOptIn(false)}
                      >
                        Cancelar
                      </button>
                    </span>
                  </div>
                )}

                {addFeedback && (
                  <p
                    className={`friends-dialog-msg friends-add-msg small ${addFeedback.kind === "ok" ? "is-ok" : "is-error"}`}
                    role={addFeedback.kind === "error" ? "alert" : "status"}
                  >
                    {addFeedback.text}
                  </p>
                )}
              </form>

              {searchActive && !looksLikeEmail ? (
                <div className="friends-dialog-results" role="region" aria-label="Jogadores no Cravado">
                  <p className="friends-results-label small muted">Jogadores no Cravado</p>
                  <div className="friends-results-sheet">
                    {searchLoading ? (
                      <p className="small muted friends-search-msg">Buscando…</p>
                    ) : searchState.error ? (
                      <p className="small muted friends-search-msg">{searchState.error}</p>
                    ) : searchState.players.length === 0 ? (
                      <p className="small muted friends-search-msg">
                        Nenhum perfil público com esse nome — se souber o e-mail, digite completo e envie
                      </p>
                    ) : (
                      <ul className="friends-search-list">
                        {searchState.players.map((p) => {
                          const isFriend = friendIdSet.has(p.id);
                          const isIncoming = requestIdSet.has(p.id);
                          const isSent = sentIds.has(p.id);
                          const needsConfirm = optInPromptId === p.id;
                          const busy = busyKey === `request:${p.id}` || busyKey === `accept:${p.id}`;

                          return (
                            <li key={p.id} className="friends-search-row">
                              <NavLink
                                href={`/perfil/${p.id}`}
                                className="friends-search-who"
                                onClick={closeAddDialog}
                              >
                                <Avatar src={p.image} name={p.name} glyph={p.glyph} className="friend-avatar" />
                                <span className="friends-search-info">
                                  <span className="friend-name-row">
                                    <span className="friend-name">{p.name}</span>
                                    {p.badges.length > 0 && (
                                      <span className="board-badges" aria-label="Insígnias">
                                        {p.badges.slice(0, 3).map((b) => (
                                          <BadgeChip key={b.id} badge={b} size={12} compact />
                                        ))}
                                      </span>
                                    )}
                                  </span>
                                  <span className="small muted friends-search-meta">
                                    {p.plays > 0
                                      ? `${plural(p.plays, "desafio", "desafios")} · média ${fmt1(p.average)}`
                                      : `${fmt0(p.earnedCount)} ${p.earnedCount === 1 ? "conquista" : "conquistas"}`}
                                  </span>
                                </span>
                              </NavLink>

                              <div className="friends-search-action">
                                {isFriend ? (
                                  <span className="friends-status small muted">
                                    <UserCheck size={15} strokeWidth={1.5} aria-hidden />
                                    Colega
                                  </span>
                                ) : isIncoming ? (
                                  <button
                                    type="button"
                                    className="friends-btn is-accept"
                                    disabled={busy}
                                    onClick={() => void postFriend("accept", p.id)}
                                  >
                                    <Check size={15} strokeWidth={1.5} aria-hidden />
                                    Aceitar
                                  </button>
                                ) : isSent ? (
                                  <span className="friends-status small muted">
                                    <Check size={15} strokeWidth={1.5} aria-hidden />
                                    Enviado
                                  </span>
                                ) : needsConfirm ? (
                                  <span className="friends-confirm-inline small">
                                    <span className="muted">Mostrar seu nome?</span>
                                    <button
                                      type="button"
                                      className="friends-btn is-accept"
                                      disabled={busy}
                                      onClick={() => void postFriend("request", p.id, true)}
                                    >
                                      Confirmar
                                    </button>
                                    <button
                                      type="button"
                                      className="link-button small"
                                      disabled={busy}
                                      onClick={() => setOptInPromptId(null)}
                                    >
                                      Cancelar
                                    </button>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className="friends-btn"
                                    disabled={busy}
                                    onClick={() => {
                                      if (!optedIn) setOptInPromptId(p.id);
                                      else void postFriend("request", p.id);
                                    }}
                                  >
                                    <UserPlus size={15} strokeWidth={1.5} aria-hidden />
                                    Adicionar
                                  </button>
                                )}
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              ) : (
                <div className="friends-dialog-foot small muted">
                  <span>Quem receber confirma pelas notificações</span>
                  <NavLink href="/ranking" className="friends-empty-link" onClick={closeAddDialog}>
                    Ver ranking
                    <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                  </NavLink>
                </div>
              )}
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
