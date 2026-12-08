"use client";

import { useUser } from "@clerk/nextjs";
import { ChevronRight, Pencil, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { SignInPrompt } from "@/components/Account";
import { clearUnseenAchievements, SOCIAL_EVENT } from "@/components/AchievementNotifier";
import { CatedraSeal } from "@/components/CatedraMark";
import { CopyProfileLink } from "@/components/CopyProfileLink";
import { NavLink } from "@/components/NavLink";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { ProfileEditor, type ClerkUser } from "@/components/ProfileEditor";
import { ProfileHero, ProfileLayout, ProfileMeta, type ProfileStatsData } from "@/components/ProfileView";
import { RankingOptIn } from "@/components/RankingOptIn";
import { achievements, showcaseBadges, type Achievement } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import type { CatedraPublic } from "@/lib/catedra-types";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type CloudStats } from "@/lib/cloud";
import { plural } from "@/lib/format";
import { DEFAULT_PROFILE, readProfile } from "@/lib/profile";
import { useStore } from "@/lib/storage";

/** The name shown on the profile: what the player typed, else their username, else the start of their e-mail. */
const displayName = (user: ClerkUser) =>
  user.fullName?.trim() || user.username || user.primaryEmailAddress?.emailAddress.split("@")[0] || "Jogador";

/** Stats and medals for this browser, merged with the account copy when there is one. */
function useData(cloud: CloudStats | null): ProfileStatsData | null {
  const store = useStore();
  const today = useToday();
  if (!today) return null;
  const stats = mergeStats(cloud, store, today);
  const view = profileView(stats, today);
  return { view, medals: achievements(stats, view) };
}

/** The stats page. Signed in, it combines this device with the account; signed out, it shows this device. */
export function Profile() {
  useEffect(() => {
    clearUnseenAchievements();
  }, []);
  return AUTH_ENABLED ? <AccountProfile /> : <LocalProfile />;
}

function LocalProfile() {
  const data = useData(null);
  const badges = data ? showcaseBadges(data.medals, []) : [];
  return <ProfileLayout data={data} info={DEFAULT_PROFILE} hero={<DeviceHero badges={badges} />} />;
}

function AccountProfile() {
  const { user, isLoaded } = useUser();
  const [editing, setEditing] = useState(false);
  const [myCatedra, setMyCatedra] = useState<CatedraPublic | null>(null);
  const [friendCount, setFriendCount] = useState<number | null>(null);
  const data = useData(user ? readCloud(user.unsafeMetadata) : null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/social/inbox", { cache: "no-store" });
        if (!res.ok || !alive) return;
        const json = (await res.json()) as { myCatedra?: CatedraPublic | null; friends?: unknown[] };
        setMyCatedra(json.myCatedra ?? null);
        setFriendCount(Array.isArray(json.friends) ? json.friends.length : 0);
      } catch {
        // Ignore offline/unavailable state.
      }
    };
    void load();
    const onSocial = () => void load();
    window.addEventListener(SOCIAL_EVENT, onSocial);
    return () => {
      alive = false;
      window.removeEventListener(SOCIAL_EVENT, onSocial);
    };
  }, [user]);

  if (!user) {
    const badges = data ? showcaseBadges(data.medals, []) : [];
    return (
      <ProfileLayout
        data={data}
        info={DEFAULT_PROFILE}
        hero={<DeviceHero badges={badges} />}
        cta={
          isLoaded ? (
            <aside className="profile-cta">
              <p>Entre para ver seus resultados em qualquer aparelho</p>
              <SignInPrompt />
            </aside>
          ) : undefined
        }
      />
    );
  }

  const info = readProfile(user.unsafeMetadata);
  const name = displayName(user);
  const badges = data ? showcaseBadges(data.medals, info.badges) : [];
  return (
    <>
      <ProfileLayout
        data={data}
        info={info}
        ranking={
          <div className="profile-social-stack">
            <RankingOptIn />
            <div className="profile-social-strip">
              <NavLink
                href={myCatedra ? `/catedra/${myCatedra.slug}` : "/catedras"}
                className="social-card"
              >
                {myCatedra ? (
                  <CatedraSeal glyph={myCatedra.glyph} tint={myCatedra.tint} size={32} />
                ) : (
                  <CatedraSeal glyph="regua" tint="auto" size={32} />
                )}
                <span className="social-card-text">
                  <strong>
                    {myCatedra ? (
                      <>
                        <span className="num">[{myCatedra.tag}]</span> {myCatedra.name}
                      </>
                    ) : (
                      "Cátedras"
                    )}
                  </strong>
                  <span className="small muted">
                    {myCatedra
                      ? plural(myCatedra.memberCount, "membro", "membros")
                      : "Crie ou entre em um grupo de jogadores"}
                  </span>
                </span>
                <ChevronRight size={16} strokeWidth={1.5} className="muted" aria-hidden />
              </NavLink>
              <NavLink href="/ranking?ver=colegas" className="social-card">
                <span className="catedra-seal" aria-hidden>
                  <Users size={18} strokeWidth={1.6} />
                </span>
                <span className="social-card-text">
                  <strong>Colegas</strong>
                  <span className="small muted">
                    {friendCount === null
                      ? "Placar entre amigos"
                      : friendCount === 0
                        ? "Nenhum colega ainda"
                        : plural(friendCount, "colega", "colegas")}
                  </span>
                </span>
                <ChevronRight size={16} strokeWidth={1.5} className="muted" aria-hidden />
              </NavLink>
            </div>
          </div>
        }
        hero={
          <ProfileHero
            info={info}
            avatar={
              <ProfileAvatar
                src={user.hasImage ? user.imageUrl : null}
                name={name}
                glyph={info.avatar === "jogo" ? info.favorite : null}
              />
            }
            name={name}
            catedra={myCatedra}
            badges={badges}
            meta={<ProfileMeta info={info} since={user.createdAt} />}
            action={
              <>
                <CopyProfileLink userId={user.id} />
                <button type="button" className="icon-button profile-edit" onClick={() => setEditing(true)}>
                  <Pencil size={16} strokeWidth={1.5} aria-hidden />
                  Editar perfil
                </button>
              </>
            }
          />
        }
      />
      {editing && <ProfileEditor user={user} medals={data?.medals ?? []} onClose={() => setEditing(false)} />}
    </>
  );
}

function DeviceHero({ badges }: { badges: Achievement[] }) {
  return <ProfileHero info={DEFAULT_PROFILE} name="Suas estatísticas" badges={badges} meta="Resultados salvos neste aparelho" />;
}
