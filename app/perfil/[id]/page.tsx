import type { Metadata } from "next";
import { ArrowLeft, Lock, Pencil } from "lucide-react";
import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { CopyProfileLink } from "@/components/CopyProfileLink";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { ProfileAvatar } from "@/components/ProfileAvatar";
import { ProfileSocialActions } from "@/components/ProfileSocialActions";
import { ProfileHero, ProfileLayout, ProfileMeta } from "@/components/ProfileView";
import { AUTH_ENABLED } from "@/lib/auth";
import { getCatedra, getPlayerCatedras, getUserCatedraSlug } from "@/lib/catedras";
import { dateKey } from "@/lib/daily";
import { fetchPublicProfile, isValidUserId } from "@/lib/public-profile";
import { isOptedIn, redis } from "@/lib/ranking";
import { getFriendRelation } from "@/lib/social";

export const metadata: Metadata = {
  title: "Perfil de jogador",
  description: "Estatísticas, conquistas e insígnias de um jogador no Cravado.",
  robots: { index: false },
};

export default function PublicProfilePage({ params }: PageProps<"/perfil/[id]">) {
  return (
    <PageTransition>
      <div className="wrap narrow">
        <nav className="profile-nav" aria-label="Navegação do perfil">
          <NavLink href="/ranking" className="profile-back">
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            Voltar ao ranking
          </NavLink>
        </nav>
        <Suspense fallback={<p className="muted ranking-loading">Carregando o perfil</p>}>
          <PublicProfileContent params={params} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

function ProfileUnavailable({
  title = "Perfil não encontrado ou privado",
  body = "Este jogador pode ter mantido o perfil anônimo no ranking ou o link não existe.",
}: {
  title?: string;
  body?: string;
}) {
  return (
    <section className="profile-unavailable">
      <span className="profile-unavailable-icon" aria-hidden>
        <Lock size={24} strokeWidth={1.5} />
      </span>
      <h1 className="display">{title}</h1>
      <p className="muted">{body}</p>
      <NavLink href="/ranking" className="btn">
        Ver ranking
      </NavLink>
    </section>
  );
}

async function PublicProfileContent({ params }: { params: PageProps<"/perfil/[id]">["params"] }) {
  await connection();
  const { id } = await params;
  const db = redis();

  if (!AUTH_ENABLED || !db) {
    return (
      <ProfileUnavailable
        title="Perfis indisponíveis"
        body="Os perfis públicos ainda não estão disponíveis neste ambiente."
      />
    );
  }

  if (!isValidUserId(id)) {
    return <ProfileUnavailable />;
  }

  const [{ userId: viewerId }, optedIn] = await Promise.all([auth(), isOptedIn(db, id)]);
  const isOwn = viewerId === id;

  // Never query Clerk or reveal existence for players who haven't opted in.
  if (!optedIn && !isOwn) {
    return <ProfileUnavailable />;
  }

  const [profile, targetCatedras, socialCtx] = await Promise.all([
    fetchPublicProfile(id, dateKey()),
    getPlayerCatedras(db, [id]),
    viewerId && !isOwn
      ? Promise.all([
          getFriendRelation(db, viewerId, id),
          isOptedIn(db, viewerId),
          getUserCatedraSlug(db, viewerId).then((slug) => (slug ? getCatedra(db, slug) : null)),
        ])
      : Promise.resolve(null),
  ]);
  if (!profile) {
    return <ProfileUnavailable />;
  }

  const targetCatedra = targetCatedras[id] ?? null;
  const [relation, viewerOptedIn, viewerCat] = socialCtx ?? [null, false, null];

  return (
    <ProfileLayout
      data={{ view: profile.view, medals: profile.medals }}
      info={profile.info}
      isOwn={isOwn}
      notice={
        isOwn && !optedIn ? (
          <aside className="profile-private-notice small">
            <Lock size={15} strokeWidth={1.5} aria-hidden />
            <span>
              Seu perfil está anônimo — só você vê esta página. Ative &ldquo;Mostrar meu nome&rdquo; em{" "}
              <NavLink href="/perfil">suas estatísticas</NavLink> para liberar o link para outros jogadores.
            </span>
          </aside>
        ) : undefined
      }
      hero={
        <ProfileHero
          info={profile.info}
          avatar={
            <ProfileAvatar
              src={profile.image}
              name={profile.name}
              glyph={profile.info.avatar === "jogo" ? profile.info.favorite : null}
            />
          }
          name={profile.name}
          catedra={targetCatedra}
          badges={profile.badges}
          meta={<ProfileMeta info={profile.info} since={profile.since} />}
          action={
            <>
              <CopyProfileLink userId={profile.id} />
              {viewerId && !isOwn && relation && (
                <ProfileSocialActions
                  targetId={profile.id}
                  targetName={profile.name}
                  initialRelation={relation}
                  viewerOptedIn={viewerOptedIn}
                  viewerCatedra={
                    viewerCat
                      ? { slug: viewerCat.slug, tag: viewerCat.tag, isOwner: viewerCat.ownerId === viewerId }
                      : null
                  }
                  targetCatedraSlug={targetCatedra?.slug ?? null}
                />
              )}
              {isOwn && (
                <NavLink href="/perfil" className="icon-button profile-edit">
                  <Pencil size={16} strokeWidth={1.5} aria-hidden />
                  Meu perfil
                </NavLink>
              )}
            </>
          }
        />
      }
    />
  );
}
