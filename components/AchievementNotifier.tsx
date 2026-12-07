"use client";

import { useUser } from "@clerk/nextjs";
import { ArrowRight, Trophy, X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MedalIcon, RarityTag } from "@/components/Medals";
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
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type CloudStats } from "@/lib/cloud";
import { useStore } from "@/lib/storage";

const SEEN_KEY = "cravado:ach:seen";
const UNSEEN_KEY = "cravado:ach:unseen";
const EVENT = "cravado:achievements";
const TOAST_MS = 6500;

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
          <MedalIcon id={lead.id} size={20} />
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
        <X size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </aside>
  );
}

/**
 * Little notification icon in the site header whenever the player has newly unlocked
 * achievements. Styled in the highest unread rarity's colour.
 */
export function AchievementBell() {
  return AUTH_ENABLED ? <AccountAchievementBell /> : <BellImpl cloud={null} />;
}

function AccountAchievementBell() {
  const { user } = useUser();
  return <BellImpl cloud={user ? readCloud(user.unsafeMetadata) : null} />;
}

function BellImpl({ cloud }: { cloud: CloudStats | null }) {
  const unseenIds = useSyncExternalStore(subscribeUnseen, getUnseenSnapshot, () => EMPTY);
  const medals = useCurrentMedals(cloud);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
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
  }, [open]);

  const byId = new Map(medals.map((m) => [m.id, m]));
  const items = unseenIds
    .map((id) => byId.get(id))
    .filter((m): m is Achievement => Boolean(m))
    .sort((a, b) => RARITY_META[b.rarity].rank - RARITY_META[a.rarity].rank);

  if (!items.length) return null;

  const topRarity = highestRarity(items);
  return (
    <div className="ach-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className="icon-button ach-bell"
        data-rarity={topRarity}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          items.length === 1
            ? `1 nova conquista desbloqueada: ${items[0].title}`
            : `${items.length} novas conquistas desbloqueadas`
        }
        onClick={() => setOpen((o) => !o)}
      >
        <Trophy size={18} strokeWidth={1.6} aria-hidden />
        <span className="ach-bell-count num" aria-hidden>
          {items.length}
        </span>
      </button>

      {open && (
        <div className="ach-popover" role="dialog" aria-label="Novas conquistas">
          <div className="ach-popover-head">
            <span className="small">
              {items.length === 1 ? "Nova conquista" : `${items.length} novas conquistas`}
            </span>
            <button
              type="button"
              className="link-button small"
              onClick={() => {
                clearUnseenAchievements();
                setOpen(false);
              }}
            >
              Limpar
            </button>
          </div>
          <ul className="ach-popover-list">
            {items.map((m) => (
              <li key={m.id} className="ach-popover-item" data-rarity={m.rarity}>
                <span className="ach-popover-icon">
                  <MedalIcon id={m.id} size={18} />
                </span>
                <span className="ach-popover-text">
                  <span className="ach-popover-row">
                    <strong>{m.title}</strong>
                    <RarityTag rarity={m.rarity} />
                  </span>
                  <span className="small muted">{m.goalText}</span>
                </span>
              </li>
            ))}
          </ul>
          <NavLink
            href="/perfil"
            className="ach-popover-foot"
            onClick={() => {
              clearUnseenAchievements();
              setOpen(false);
            }}
          >
            Ver coleção no perfil
            <ArrowRight size={15} strokeWidth={1.6} aria-hidden />
          </NavLink>
        </div>
      )}
    </div>
  );
}
