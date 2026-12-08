"use client";

import { useUser } from "@clerk/nextjs";
import { ArrowRight, Bell, Check, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/Avatar";
import { CatedraSeal } from "@/components/CatedraMark";
import { BadgeSeal, RarityTag } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import {
  achievements,
  isAchievementId,
  RARITY_META,
  type Achievement,
  type AchievementId,
  type AchievementRarity,
} from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import type { CatedraGlyph } from "@/lib/catedra-types";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type CloudStats } from "@/lib/cloud";
import type { GameSlug } from "@/lib/games";
import type { TintId } from "@/lib/profile";
import { useStore } from "@/lib/storage";

const SEEN_KEY = "cravado:ach:seen";
const UNSEEN_KEY = "cravado:ach:unseen";
const EVENT = "cravado:achievements";
export const SOCIAL_EVENT = "cravado:social";
const TOAST_MS = 6500;

export function notifySocialChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SOCIAL_EVENT));
}

interface InboxFriendRequest {
  userId: string;
  at: number;
  name: string;
  image: string | null;
  glyph: GameSlug | null;
}

interface InboxCatedraInvite {
  slug: string;
  name: string;
  tag: string;
  glyph: CatedraGlyph;
  tint: TintId;
  from: string;
  fromName: string;
  at: number;
}

interface SocialInboxState {
  friendRequests: InboxFriendRequest[];
  catedraInvites: InboxCatedraInvite[];
}

const EMPTY_INBOX: SocialInboxState = { friendRequests: [], catedraInvites: [] };

let cachedRaw: string | null | undefined;
let cachedUnseen: AchievementId[] = [];
const EMPTY: AchievementId[] = [];
let toastQueue: Achievement[] = [];
let toastTimer: ReturnType<typeof setTimeout> | null = null;
const EMPTY_TOASTS: Achievement[] = [];

function getToastSnapshot(): Achievement[] {
  return toastQueue;
}

function pushToasts(ordered: Achievement[]) {
  toastQueue = [...ordered, ...toastQueue.filter((c) => !ordered.some((o) => o.id === c.id))].slice(0, 3);
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastQueue = EMPTY_TOASTS;
    toastTimer = null;
    notify();
  }, TOAST_MS);
  notify();
}

function dismissToasts() {
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = null;
  if (!toastQueue.length) return;
  toastQueue = EMPTY_TOASTS;
  notify();
}

function readIdList(key: string): AchievementId[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? [...new Set(parsed.filter(isAchievementId))] : [];
  } catch {
    return null;
  }
}

function writeIdList(key: string, ids: AchievementId[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Private browsing or full quota: keep running without crashing.
  }
}

function notify() {
  window.dispatchEvent(new Event(EVENT));
}

function getUnseenSnapshot(): AchievementId[] {
  try {
    const raw = localStorage.getItem(UNSEEN_KEY);
    if (raw === cachedRaw) return cachedUnseen;
    cachedRaw = raw;
    if (!raw) {
      cachedUnseen = EMPTY;
      return cachedUnseen;
    }
    const parsed = JSON.parse(raw);
    cachedUnseen = Array.isArray(parsed) ? [...new Set(parsed.filter(isAchievementId))] : EMPTY;
    return cachedUnseen;
  } catch {
    return EMPTY;
  }
}

function subscribeUnseen(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === UNSEEN_KEY || e.key === null) listener();
  };
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function clearUnseenAchievements() {
  if (typeof window === "undefined") return;
  writeIdList(UNSEEN_KEY, []);
  notify();
}

function highestRarity(list: readonly Achievement[]): AchievementRarity {
  let best: AchievementRarity = "comum";
  for (const a of list) {
    if (RARITY_META[a.rarity].rank > RARITY_META[best].rank) best = a.rarity;
  }
  return best;
}

function useCurrentMedals(cloud: CloudStats | null): Achievement[] {
  const store = useStore();
  const today = useToday();
  if (!today) return [];
  const stats = mergeStats(cloud, store, today);
  return achievements(stats, profileView(stats, today));
}

/**
 * Watches the player's progress across the site and pops a rarity-styled toast whenever
 * a new achievement unlocks, while keeping it in the header notification bell until viewed.
 */
export function AchievementWatcher() {
  return AUTH_ENABLED ? <AccountAchievementWatcher /> : <WatcherImpl cloud={null} ready />;
}

function AccountAchievementWatcher() {
  const { user, isLoaded } = useUser();
  return <WatcherImpl cloud={user ? readCloud(user.unsafeMetadata) : null} ready={isLoaded} />;
}

function WatcherImpl({ cloud, ready }: { cloud: CloudStats | null; ready: boolean }) {
  const medals = useCurrentMedals(cloud);
  const toasts = useSyncExternalStore(subscribeUnseen, getToastSnapshot, () => EMPTY_TOASTS);

  useEffect(() => {
    if (!ready || !medals.length) return;
    const earned = medals.filter((m) => m.earned);
    const earnedIds = earned.map((m) => m.id);
    const seen = readIdList(SEEN_KEY);

    // First load on this device: baseline existing earned medals silently (no flood).
    if (seen === null) {
      writeIdList(SEEN_KEY, earnedIds);
      return;
    }

    const seenSet = new Set(seen);
    const fresh = earned.filter((m) => !seenSet.has(m.id));
    if (!fresh.length) return;

    writeIdList(SEEN_KEY, [...seen, ...fresh.map((m) => m.id)]);
    const prevUnseen = readIdList(UNSEEN_KEY) ?? [];
    writeIdList(UNSEEN_KEY, [...new Set([...fresh.map((m) => m.id), ...prevUnseen])]);

    // Sort toast queue rarest first so a legendary unlock leads the celebration.
    const ordered = [...fresh].sort((a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank);
    pushToasts(ordered);
  }, [medals, ready]);

  if (!toasts.length) return null;

  const lead = toasts[0];
  const extra = toasts.length - 1;
  return (
    <aside className="ach-toast" data-rarity={lead.rarity} role="status" aria-live="polite">
      <NavLink
        href="/perfil"
        className="ach-toast-link"
        onClick={() => {
          dismissToasts();
          clearUnseenAchievements();
        }}
      >
        <span className="ach-toast-icon">
          <BadgeSeal id={lead.id} rarity={lead.rarity} size={36} />
        </span>
        <span className="ach-toast-body">
          <span className="ach-toast-eyebrow">
            Nova conquista · <RarityTag rarity={lead.rarity} />
          </span>
          <strong className="ach-toast-title">{lead.title}</strong>
          <span className="ach-toast-goal small muted">
            {lead.goalText}
            {extra > 0 ? ` (+${extra})` : ""}
          </span>
        </span>
      </NavLink>
      <button
        type="button"
        className="ach-toast-close"
        onClick={dismissToasts}
        aria-label="Fechar notificação de conquista"
      >
        <X size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </aside>
  );
}

/**
 * Unified header notification icon for newly unlocked achievements, incoming Colegas
 * requests, and incoming Cátedra invites — kept inside a single icon to fit 320px phones.
 */
export function AchievementBell() {
  return AUTH_ENABLED ? <AccountAchievementBell /> : <BellImpl cloud={null} inbox={EMPTY_INBOX} />;
}

function AccountAchievementBell() {
  const { user, isLoaded } = useUser();
  const [inbox, setInbox] = useState<SocialInboxState>(EMPTY_INBOX);

  const loadInbox = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/social/inbox", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<SocialInboxState>;
      setInbox({
        friendRequests: Array.isArray(data.friendRequests) ? data.friendRequests : [],
        catedraInvites: Array.isArray(data.catedraInvites) ? data.catedraInvites : [],
      });
    } catch {
      // Quietly ignore transient network errors.
    }
  }, [user]);

  useEffect(() => {
    if (!isLoaded || !user) return;
    let alive = true;
    const run = () => {
      fetch("/api/social/inbox", { cache: "no-store" })
        .then((res) => (res.ok ? (res.json() as Promise<Partial<SocialInboxState>>) : null))
        .then((data) => {
          if (!alive || !data) return;
          setInbox({
            friendRequests: Array.isArray(data.friendRequests) ? data.friendRequests : [],
            catedraInvites: Array.isArray(data.catedraInvites) ? data.catedraInvites : [],
          });
        })
        .catch(() => {});
    };
    run();
    window.addEventListener(SOCIAL_EVENT, run);
    return () => {
      alive = false;
      window.removeEventListener(SOCIAL_EVENT, run);
    };
  }, [isLoaded, user]);

  return (
    <BellImpl
      cloud={user ? readCloud(user.unsafeMetadata) : null}
      inbox={user ? inbox : EMPTY_INBOX}
      onRefreshInbox={loadInbox}
    />
  );
}

function BellImpl({
  cloud,
  inbox,
  onRefreshInbox,
}: {
  cloud: CloudStats | null;
  inbox: SocialInboxState;
  onRefreshInbox?: () => Promise<void>;
}) {
  const unseenIds = useSyncExternalStore(subscribeUnseen, getUnseenSnapshot, () => EMPTY);
  const medals = useCurrentMedals(cloud);
  const [open, setOpen] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [socialError, setSocialError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    if (onRefreshInbox) void onRefreshInbox();
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onRefreshInbox]);

  const byId = new Map(medals.map((m) => [m.id, m]));
  const items = unseenIds
    .map((id) => byId.get(id))
    .filter((m): m is Achievement => Boolean(m))
    .sort((a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank);

  const socialCount = inbox.friendRequests.length + inbox.catedraInvites.length;
  const totalCount = items.length + socialCount;
  const hasUnread = totalCount > 0;
  const topRarity = items.length ? highestRarity(items) : undefined;

  async function respondFriend(userId: string, action: "accept" | "decline") {
    setBusyKey(`fr:${userId}`);
    setSocialError(null);
    try {
      const res = await fetch("/api/social/friends", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, targetId: userId }),
      });
      if (!res.ok) setSocialError("Não foi possível responder ao pedido.");
      else notifySocialChanged();
    } catch {
      setSocialError("Sem conexão no momento.");
    } finally {
      setBusyKey(null);
    }
  }

  async function respondCatedra(slug: string, action: "accept" | "decline") {
    setBusyKey(`cat:${slug}`);
    setSocialError(null);
    try {
      const res = await fetch(`/api/catedras/${slug}/membership`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, optInConfirm: true }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setSocialError(
          data.error === "already-in-catedra"
            ? "Saia da sua cátedra atual antes de aceitar outra."
            : data.error === "full"
              ? "Esta cátedra está cheia."
              : "Não foi possível responder ao convite.",
        );
      } else {
        notifySocialChanged();
      }
    } catch {
      setSocialError("Sem conexão no momento.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="ach-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-button ach-bell"
        data-unread={hasUnread ? "true" : undefined}
        data-rarity={topRarity}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          !hasUnread
            ? "Notificações"
            : totalCount === 1
              ? "1 notificação não lida"
              : `${totalCount} notificações não lidas`
        }
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={18} strokeWidth={1.5} aria-hidden />
        {hasUnread && (
          <span className="ach-bell-count num" aria-hidden>
            {totalCount > 99 ? "99+" : totalCount}
          </span>
        )}
      </button>

      {open && (
        <div className="ach-popover" role="dialog" aria-label="Notificações">
          <div className="ach-popover-head">
            <span className="ach-popover-title">Notificações</span>
            {items.length > 0 && (
              <button
                type="button"
                className="link-button small"
                onClick={() => clearUnseenAchievements()}
              >
                Limpar
              </button>
            )}
          </div>

          {socialError && (
            <p className="inbox-error small" role="alert">
              {socialError}
            </p>
          )}

          {!hasUnread ? (
            <div className="ach-popover-empty">
              <span className="ach-popover-empty-icon" aria-hidden>
                <Bell size={18} strokeWidth={1.5} />
              </span>
              <p className="ach-popover-empty-title">Tudo em dia</p>
              <p className="small muted">Conquistas, pedidos de colega e convites aparecem aqui</p>
            </div>
          ) : (
            <div className="ach-popover-body">
              {inbox.friendRequests.length > 0 && (
                <div className="inbox-section">
                  <p className="inbox-section-label small muted">Pedidos de colega</p>
                  <ul className="ach-popover-list">
                    {inbox.friendRequests.map((req) => (
                      <li key={req.userId} className="ach-popover-item is-social">
                        <NavLink
                          href={`/perfil/${req.userId}`}
                          className="inbox-item-who"
                          onClick={() => setOpen(false)}
                        >
                          <Avatar src={req.image} name={req.name} glyph={req.glyph} className="inbox-avatar" />
                          <span className="ach-popover-text">
                            <span className="ach-popover-name">{req.name}</span>
                            <span className="small muted">Quer ser seu colega</span>
                          </span>
                        </NavLink>
                        <span className="inbox-item-actions">
                          <button
                            type="button"
                            className="inbox-btn is-accept"
                            disabled={busyKey === `fr:${req.userId}`}
                            onClick={() => void respondFriend(req.userId, "accept")}
                            aria-label={`Aceitar ${req.name}`}
                          >
                            <Check size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="inbox-btn"
                            disabled={busyKey === `fr:${req.userId}`}
                            onClick={() => void respondFriend(req.userId, "decline")}
                            aria-label={`Recusar ${req.name}`}
                          >
                            <X size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {inbox.catedraInvites.length > 0 && (
                <div className="inbox-section">
                  <p className="inbox-section-label small muted">Convites de cátedra</p>
                  <ul className="ach-popover-list">
                    {inbox.catedraInvites.map((inv) => (
                      <li key={inv.slug} className="ach-popover-item is-social">
                        <NavLink
                          href={`/catedra/${inv.slug}`}
                          className="inbox-item-who"
                          onClick={() => setOpen(false)}
                        >
                          <CatedraSeal glyph={inv.glyph} tint={inv.tint} size={32} />
                          <span className="ach-popover-text">
                            <span className="ach-popover-name">
                              <span className="num">[{inv.tag}]</span> {inv.name}
                            </span>
                            <span className="small muted">Convite de {inv.fromName}</span>
                          </span>
                        </NavLink>
                        <span className="inbox-item-actions">
                          <button
                            type="button"
                            className="inbox-btn is-accept"
                            disabled={busyKey === `cat:${inv.slug}`}
                            onClick={() => void respondCatedra(inv.slug, "accept")}
                            aria-label={`Entrar na cátedra ${inv.name}`}
                          >
                            <Check size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="inbox-btn"
                            disabled={busyKey === `cat:${inv.slug}`}
                            onClick={() => void respondCatedra(inv.slug, "decline")}
                            aria-label={`Recusar convite de ${inv.name}`}
                          >
                            <X size={16} strokeWidth={1.5} aria-hidden />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {items.length > 0 && (
                <div className="inbox-section">
                  {socialCount > 0 && (
                    <p className="inbox-section-label small muted">
                      {items.length === 1 ? "Nova conquista" : `${items.length} novas conquistas`}
                    </p>
                  )}
                  <ul className="ach-popover-list">
                    {items.map((m) => (
                      <li key={m.id} className="ach-popover-item" data-rarity={m.rarity}>
                        <span className="ach-popover-icon">
                          <BadgeSeal id={m.id} rarity={m.rarity} size={32} />
                        </span>
                        <span className="ach-popover-text">
                          <span className="ach-popover-row">
                            <span className="ach-popover-name">{m.title}</span>
                            <RarityTag rarity={m.rarity} />
                          </span>
                          <span className="small muted">{m.goalText}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <div className="ach-popover-footer">
            <NavLink
              href="/perfil"
              className="ach-popover-foot"
              onClick={() => {
                if (items.length) clearUnseenAchievements();
                setOpen(false);
              }}
            >
              Ver coleção no perfil
              <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
            </NavLink>
            <NavLink
              href="/catedras"
              className="ach-popover-foot is-secondary"
              onClick={() => setOpen(false)}
            >
              Cátedras
              <ArrowRight size={16} strokeWidth={1.5} aria-hidden />
            </NavLink>
          </div>
        </div>
      )}
    </div>
  );
}
