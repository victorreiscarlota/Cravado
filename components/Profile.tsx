"use client";

import { useUser } from "@clerk/nextjs";
import { Pencil } from "lucide-react";
import { useEffect, useState } from "react";
import { SignInPrompt } from "@/components/Account";
import { clearUnseenAchievements } from "@/components/AchievementNotifier";
import { Avatar } from "@/components/Avatar";
import { CopyProfileLink } from "@/components/CopyProfileLink";
import { ProfileEditor, type ClerkUser } from "@/components/ProfileEditor";
import { ProfileHero, ProfileLayout, ProfileMeta, type ProfileStatsData } from "@/components/ProfileView";
import { RankingOptIn } from "@/components/RankingOptIn";
import { achievements, showcaseBadges, type Achievement } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type CloudStats } from "@/lib/cloud";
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
  const data = useData(user ? readCloud(user.unsafeMetadata) : null);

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
        ranking={<RankingOptIn />}
        hero={
          <ProfileHero
            info={info}
            avatar={
              <Avatar
                src={user.hasImage ? user.imageUrl : null}
                name={name}
                glyph={info.avatar === "jogo" ? info.favorite : null}
                className="profile-avatar"
              />
            }
            name={name}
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
