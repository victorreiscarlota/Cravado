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
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { SOCIAL_EVENT } from "@/components/AchievementNotifier";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import { CatedraTag } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import { useDismiss } from "@/components/hooks";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import { achievements, showcaseBadges } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import type { CatedraPublic } from "@/lib/catedra-types";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, sameStats } from "@/lib/cloud";
import { fmt0, fmt1 } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { bestGameHighlight, nextDailyChallenge, todayPlayedCount } from "@/lib/highlights";
import { readProfile, tintColor } from "@/lib/profile";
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
    const badges = showcaseBadges(medals, info.badges, 3);
    const playedToday = todayPlayedCount(view);
    const nextGame = nextDailyChallenge(view);
    const unplayedToday = GAMES.filter((g) => view.todayByGame[g.slug] === undefined);
    const bestGame = bestGameHighlight(view);
    return { view, medals, earned, badges, playedToday, nextGame, unplayedToday, bestGame };
  }, [user.unsafeMetadata, info.badges, store, today]);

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
        <div
          className="account-popover"
          style={{ "--pf": tintColor(info.tint, info.banner) } as CSSProperties}
          role="dialog"
          aria-label="Menu da conta"
        >
          <div className="account-pop-banner" aria-hidden>
            <Banner id={info.banner} tint={info.tint} />
          </div>

          <div className="account-pop-head">
            <div className="account-pop-id">
              <Avatar src={avatarSrc} name={name} glyph={avatarGlyph} className="account-pop-avatar" />
              {telemetry && telemetry.badges.length > 0 && (
                <div className="account-pop-badges" aria-label="Insígnias em destaque">
                  {telemetry.badges.map((b) => (
                    <BadgeChip key={b.id} badge={b} size={13} compact />
                  ))}
                </div>
              )}
            </div>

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
            </div>

            {telemetry && (
              <p className="account-pop-summary small muted" aria-label="Resumo rápido">
                <span>
                  <strong className="num">{telemetry.view.plays > 0 ? fmt1(telemetry.view.average) : "—"}</strong>{" "}
                  média
                </span>
                <span aria-hidden>·</span>
                <span>
                  <strong className="num">{fmt0(telemetry.view.streak)}d</strong> sequência
                </span>
                <span aria-hidden>·</span>
                <span>
                  <strong className="num">
                    {fmt0(telemetry.earned)}/{fmt0(telemetry.medals.length)}
                  </strong>
                </span>
              </p>
            )}
          </div>

          {telemetry && (
            <section
              className={`account-ruler-section ${telemetry.nextGame ? "" : "is-complete"}`}
              data-game={telemetry.nextGame?.slug}
              aria-label="Desafios de hoje"
            >
              <div className="account-ruler-top">
                <span className="account-ruler-label">
                  Hoje{" "}
                  <span className="num muted">
                    {telemetry.playedToday}/{GAMES.length}
                  </span>
                </span>
                <div className="account-ruler-actions">
                  {telemetry.nextGame ? (
                    <NavLink
                      href={`/${telemetry.nextGame.slug}`}
                      className="account-ruler-next small"
                      data-game={telemetry.nextGame.slug}
                      onClick={close}
                    >
                      <span>{telemetry.nextGame.name}</span>
                      <ArrowRight size={14} strokeWidth={1.5} aria-hidden />
                    </NavLink>
                  ) : (
                    <NavLink href="/ranking" className="account-ruler-next is-complete small" onClick={close}>
                      <CheckCircle2 size={14} strokeWidth={1.5} aria-hidden />
                      <span>Dia completo</span>
                    </NavLink>
                  )}
                  {telemetry.unplayedToday.length > 1 && (
                    <button
                      type="button"
                      className="account-shuffle-icon"
                      onClick={shuffleChallenge}
                      title="Sortear desafio pendente de hoje"
                      aria-label="Sortear desafio pendente de hoje"
                    >
                      <Shuffle size={14} strokeWidth={1.5} aria-hidden />
                    </button>
                  )}
                </div>
              </div>

              <div className="account-ruler-bar" role="group" aria-label="Progresso dos 10 desafios de hoje">
                {GAMES.map((g) => {
                  const score = telemetry.view.todayByGame[g.slug];
                  const done = score !== undefined;
                  return (
                    <NavLink
                      key={g.slug}
                      href={`/${g.slug}`}
                      className={`account-ruler-seg ${done ? "is-done" : ""}`}
                      data-game={g.slug}
                      title={done ? `${g.name} · ${fmt1(score)} pts hoje` : `${g.name} · jogar hoje`}
                      aria-label={
                        done
                          ? `${g.name}: concluído hoje com ${fmt1(score)} pontos`
                          : `${g.name}: abrir desafio de hoje`
                      }
                      onClick={close}
                    />
                  );
                })}
              </div>
            </section>
          )}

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
              className="account-foot-btn"
              onClick={() => {
                close();
                openUserProfile();
              }}
            >
              <Settings size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span>Gerenciar conta</span>
            </button>
            <button
              type="button"
              className="account-foot-btn is-danger"
              onClick={() => {
                close();
                void signOut({ redirectUrl: "/" });
              }}
            >
              <LogOut size={16} strokeWidth={1.5} className="account-nav-icon" aria-hidden />
              <span>Sair</span>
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
