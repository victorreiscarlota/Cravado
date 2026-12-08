"use client";

import { SignInButton, useAuth, useClerk, useUser } from "@clerk/nextjs";
import {
  ArrowRight,
  CheckCircle2,
  LogIn,
  LogOut,
  Settings,
  Shield,
  Shuffle,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SOCIAL_EVENT } from "@/components/AchievementNotifier";
import { Avatar } from "@/components/Avatar";
import { CatedraTag } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import { useDismiss } from "@/components/hooks";
import { NavLink } from "@/components/NavLink";
import { achievements } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import type { CatedraPublic } from "@/lib/catedra-types";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, sameStats } from "@/lib/cloud";
import { fmt0, fmt1 } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { bestGameHighlight, nextDailyChallenge, todayPlayedCount } from "@/lib/highlights";
import { readProfile } from "@/lib/profile";
import { useStore } from "@/lib/storage";

interface AccountSocialState {
  myCatedra: CatedraPublic | null;
  friendCount: number | null;
  pendingRequests: number;
}

const EMPTY_SOCIAL: AccountSocialState = {
  myCatedra: null,
  friendCount: null,
  pendingRequests: 0,
};

/** "Entrar" when signed out, the custom Cravado account menu when signed in. */
export function AccountButton() {
  return AUTH_ENABLED ? <ClerkAccountButton /> : null;
}

function ClerkAccountButton() {
  const { isLoaded, isSignedIn } = useAuth();
  const { user } = useUser();

  if (!isLoaded) return <span className="account-slot" aria-hidden />;

  if (!isSignedIn || !user) {
    return (
      <SignInButton mode="modal">
        <button type="button" className="icon-button account-signin">
          <LogIn size={18} strokeWidth={1.5} aria-hidden />
          <span className="account-label">Entrar</span>
        </button>
      </SignInButton>
    );
  }

  return <AccountMenu user={user} />;
}

function AccountMenu({ user }: { user: NonNullable<ReturnType<typeof useUser>["user"]> }) {
  const { openUserProfile, signOut } = useClerk();
  const router = useRouter();
  const store = useStore();
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [social, setSocial] = useState<AccountSocialState>(EMPTY_SOCIAL);
  const rootRef = useRef<HTMLDivElement>(null);

  useDismiss(open, () => setOpen(false), rootRef);

  const loadSocial = useCallback(async () => {
    try {
      const res = await fetch("/api/social/inbox", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as {
        myCatedra?: CatedraPublic | null;
        friends?: unknown[];
        friendRequests?: unknown[];
      };
      setSocial({
        myCatedra: json.myCatedra ?? null,
        friendCount: Array.isArray(json.friends) ? json.friends.length : 0,
        pendingRequests: Array.isArray(json.friendRequests) ? json.friendRequests.length : 0,
      });
    } catch {
      // Quietly ignore offline/unavailable state.
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      fetch("/api/social/inbox", { cache: "no-store" })
        .then((res) =>
          res.ok
            ? (res.json() as Promise<{
                myCatedra?: CatedraPublic | null;
                friends?: unknown[];
                friendRequests?: unknown[];
              }>)
            : null,
        )
        .then((json) => {
          if (!alive || !json) return;
          setSocial({
            myCatedra: json.myCatedra ?? null,
            friendCount: Array.isArray(json.friends) ? json.friends.length : 0,
            pendingRequests: Array.isArray(json.friendRequests) ? json.friendRequests.length : 0,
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
  }, [user.id]);

  const info = readProfile(user.unsafeMetadata);
  const name =
    user.fullName?.trim() ||
    user.username ||
    user.primaryEmailAddress?.emailAddress.split("@")[0] ||
    "Jogador";
  const avatarSrc = user.hasImage ? user.imageUrl : null;
  const avatarGlyph = info.avatar === "jogo" ? info.favorite : null;

  const telemetry = useMemo(() => {
    if (!today) return null;
    const stats = mergeStats(readCloud(user.unsafeMetadata), store, today);
    const view = profileView(stats, today);
    const medals = achievements(stats, view);
    const earned = medals.filter((m) => m.earned).length;
    const playedToday = todayPlayedCount(view);
    const nextGame = nextDailyChallenge(view);
    const unplayedToday = GAMES.filter((g) => view.todayByGame[g.slug] === undefined);
    const bestGame = bestGameHighlight(view);
    return { view, medals, earned, playedToday, nextGame, unplayedToday, bestGame };
  }, [user.unsafeMetadata, store, today]);

  const close = () => setOpen(false);

  function toggleMenu() {
    const next = !open;
    setOpen(next);
    if (next) void loadSocial();
  }

  function shuffleChallenge() {
    if (!telemetry || telemetry.unplayedToday.length === 0) return;
    const pool = telemetry.unplayedToday;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    close();
    router.push(`/${picked.slug}`);
  }

  return (
    <div className="account-slot account-menu-wrap" ref={rootRef}>
      <button
        type="button"
        className="account-trigger"
        data-open={open ? "true" : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Conta de ${name}`}
        onClick={toggleMenu}
      >
        <Avatar src={avatarSrc} name={name} glyph={avatarGlyph} className="account-trigger-avatar" />
      </button>

      {open && (
        <div className="account-popover" role="dialog" aria-label="Menu da conta">
          <div className="account-pop-id">
            <Avatar src={avatarSrc} name={name} glyph={avatarGlyph} className="account-pop-avatar" />
            <div className="account-pop-who">
              <div className="account-pop-name-row">
                <span className="account-pop-name">{name}</span>
                {social.myCatedra && (
                  <span onClick={close}>
                    <CatedraTag catedra={social.myCatedra} compact />
                  </span>
                )}
              </div>
              {telemetry?.bestGame ? (
                <p className="account-pop-title small" data-game={telemetry.bestGame.game.slug}>
                  <span className="account-pop-title-glyph" aria-hidden>
                    <GameGlyph slug={telemetry.bestGame.game.slug} size={14} />
                  </span>
                  <span>{telemetry.bestGame.title}</span>
                  <span className="muted">· {telemetry.bestGame.game.name}</span>
                </p>
              ) : (
                <p className="account-pop-sub small muted">{info.bio || "Caderno de precisão"}</p>
              )}
              {telemetry?.bestGame && info.bio && (
                <p className="account-pop-sub small muted">{info.bio}</p>
              )}
            </div>
          </div>

          <dl className="account-pop-stats" aria-label="Resumo rápido">
            <div>
              <dt>Hoje</dt>
              <dd className="num">
                {telemetry ? `${telemetry.playedToday}/${GAMES.length}` : "—"}
              </dd>
            </div>
            <div>
              <dt>Sequência</dt>
              <dd className="num">{telemetry ? `${fmt0(telemetry.view.streak)} d` : "—"}</dd>
            </div>
            <div>
              <dt>Média</dt>
              <dd className="num">
                {telemetry && telemetry.view.plays > 0 ? fmt1(telemetry.view.average) : "—"}
              </dd>
            </div>
            <div>
              <dt>Conquistas</dt>
              <dd className="num">
                {telemetry ? `${fmt0(telemetry.earned)}/${fmt0(telemetry.medals.length)}` : "—"}
              </dd>
            </div>
          </dl>

          {telemetry && (
            <div className="account-daily-block">
              <div className="account-daily-head">
                <span className="small muted">Régua de hoje</span>
                <span className="small num muted">
                  {telemetry.playedToday}/{GAMES.length}
                </span>
              </div>
              <div className="account-mini-ruler" role="group" aria-label="Os 10 desafios de hoje">
                {GAMES.map((g) => {
                  const score = telemetry.view.todayByGame[g.slug];
                  const done = score !== undefined;
                  return (
                    <NavLink
                      key={g.slug}
                      href={`/${g.slug}`}
                      className={`account-mini-slot ${done ? "is-done" : ""}`}
                      data-game={g.slug}
                      title={
                        done ? `${g.name} · ${fmt1(score)} pts hoje` : `${g.name} · jogar hoje`
                      }
                      aria-label={
                        done
                          ? `${g.name}: concluído hoje com ${fmt1(score)} pontos`
                          : `${g.name}: abrir desafio de hoje`
                      }
                      onClick={close}
                    >
                      <GameGlyph slug={g.slug} size={16} />
                    </NavLink>
                  );
                })}
              </div>
            </div>
          )}

          {telemetry &&
            (telemetry.nextGame ? (
              <div className="account-next-row">
                <NavLink
                  href={`/${telemetry.nextGame.slug}`}
                  className="account-next"
                  data-game={telemetry.nextGame.slug}
                  onClick={close}
                >
                  <span className="account-next-glyph" aria-hidden>
                    <GameGlyph slug={telemetry.nextGame.slug} size={18} />
                  </span>
                  <span className="account-next-body">
                    <span className="account-next-eyebrow muted">Próximo desafio</span>
                    <span className="account-next-title">{telemetry.nextGame.name}</span>
                  </span>
                  <ArrowRight size={16} strokeWidth={1.5} className="account-next-arrow" aria-hidden />
                </NavLink>
                {telemetry.unplayedToday.length > 1 && (
                  <button
                    type="button"
                    className="account-shuffle-btn"
                    onClick={shuffleChallenge}
                    title="Sortear um desafio pendente de hoje"
                    aria-label="Sortear desafio"
                  >
                    <Shuffle size={16} strokeWidth={1.5} aria-hidden />
                    <span>Sortear</span>
                  </button>
                )}
              </div>
            ) : (
              <NavLink href="/ranking" className="account-next is-complete" onClick={close}>
                <span className="account-next-glyph" aria-hidden>
                  <CheckCircle2 size={16} strokeWidth={1.5} />
                </span>
                <span className="account-next-body">
                  <span className="account-next-title">Todos os 10 desafios de hoje completos</span>
                  <span className="account-next-eyebrow muted">Ver posição no ranking</span>
                </span>
                <ArrowRight size={16} strokeWidth={1.5} className="account-next-arrow" aria-hidden />
              </NavLink>
            ))}

          <nav className="account-pop-nav" aria-label="Atalhos da conta">
            <NavLink href="/perfil" className="account-nav-row" onClick={close}>
              <UserRound size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">Meu perfil</span>
            </NavLink>

            <NavLink
              href={social.myCatedra ? `/catedra/${social.myCatedra.slug}` : "/catedras"}
              className="account-nav-row"
              onClick={close}
            >
              <Shield size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">
                {social.myCatedra ? "Minha cátedra" : "Cátedras"}
              </span>
              {social.myCatedra && (
                <span className="account-nav-meta num">[{social.myCatedra.tag}]</span>
              )}
            </NavLink>

            <NavLink href="/perfil#colegas" className="account-nav-row" onClick={close}>
              <Users size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">Colegas</span>
              {social.friendCount !== null && (
                <span className="account-nav-meta num">
                  {fmt0(social.friendCount)}
                  {social.pendingRequests > 0 ? ` · +${fmt0(social.pendingRequests)}` : ""}
                </span>
              )}
            </NavLink>

            <NavLink href="/ranking" className="account-nav-row" onClick={close}>
              <Trophy size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">Ranking</span>
            </NavLink>
          </nav>

          <div className="account-pop-foot">
            <button
              type="button"
              className="account-nav-row"
              onClick={() => {
                close();
                openUserProfile();
              }}
            >
              <Settings size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">Gerenciar conta</span>
            </button>
            <button
              type="button"
              className="account-nav-row is-danger"
              onClick={() => {
                close();
                void signOut({ redirectUrl: "/" });
              }}
            >
              <LogOut size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span className="account-nav-label">Sair</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Sign-in prompt used on the stats page. */
export function SignInPrompt({ label = "Entrar ou criar conta" }: { label?: string }) {
  if (!AUTH_ENABLED) return null;
  return (
    <SignInButton mode="modal">
      <button type="button" className="btn">
        <LogIn size={18} strokeWidth={1.5} aria-hidden />
        {label}
      </button>
    </SignInButton>
  );
}

/**
 * Keeps the compact copy of the player's stats in their Clerk account up to date,
 * so they follow them to other devices. Renders nothing.
 */
export function CloudSync() {
  return AUTH_ENABLED ? <ClerkCloudSync /> : null;
}

function ClerkCloudSync() {
  const { user, isLoaded } = useUser();
  const store = useStore();
  const today = useToday();

  useEffect(() => {
    if (!isLoaded || !user || !store || !today) return;
    const cloud = readCloud(user.unsafeMetadata);
    const next = mergeStats(cloud, store, today);
    if (sameStats(cloud, next)) return;
    // updateMetadata deep-merges, so the profile fields saved next to the stats are left alone.
    // Recent days that fell out of the window are removed by setting them to null.
    const dropped = Object.fromEntries(
      Object.keys(cloud?.recent ?? {})
        .filter((combo) => !(combo in next.recent))
        .map((combo) => [combo, null]),
    );
    const patch = { ...next, recent: { ...dropped, ...next.recent } };
    const timer = setTimeout(() => {
      user.updateMetadata({ unsafeMetadata: { cravado: patch } }).catch(() => {
        // Offline or rate limited: the next change tries again, and nothing local is lost.
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [isLoaded, user, store, today]);

  return null;
}
