import type { Metadata } from "next";
import { ArrowLeft, Lock, Users } from "lucide-react";
import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { SignInPrompt } from "@/components/Account";
import { Banner } from "@/components/Banner";
import { CatedraSeal, CatedraTag } from "@/components/CatedraMark";
import { JoinCatedraButton } from "@/components/JoinCatedraButton";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { AUTH_ENABLED } from "@/lib/auth";
import { CATEDRA_MAX_MEMBERS } from "@/lib/catedra-types";
import { getUserCatedraSlug, resolveInviteCode } from "@/lib/catedras";
import { isOptedIn, redis } from "@/lib/ranking";

export const metadata: Metadata = {
  title: "Convite de cátedra",
  description: "Entre em uma cátedra do Cravado usando um link de convite.",
  robots: { index: false },
};

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function JoinCatedraPage({ searchParams }: PageProps<"/catedra/entrar">) {
  return (
    <PageTransition>
      <div className="wrap narrow">
        <nav className="profile-nav" aria-label="Navegação do convite">
          <NavLink href="/catedras" className="profile-back">
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            Todas as cátedras
          </NavLink>
        </nav>
        <Suspense fallback={<p className="muted ranking-loading">Verificando convite</p>}>
          <JoinContent searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

async function JoinContent({ searchParams }: { searchParams: PageProps<"/catedra/entrar">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const code = (first(sp.c) ?? "").trim().toUpperCase();
  const db = redis();

  if (!AUTH_ENABLED || !db) {
    return (
      <section className="profile-unavailable">
        <span className="profile-unavailable-icon" aria-hidden>
          <Lock size={24} strokeWidth={1.5} />
        </span>
        <h1 className="display">Convites indisponíveis</h1>
        <p className="muted">As cátedras ainda não estão disponíveis neste ambiente.</p>
      </section>
    );
  }

  const catedra = code ? await resolveInviteCode(db, code) : null;
  if (!catedra) {
    return (
      <section className="profile-unavailable">
        <span className="profile-unavailable-icon" aria-hidden>
          <Lock size={24} strokeWidth={1.5} />
        </span>
        <h1 className="display">Convite inválido ou expirado</h1>
        <p className="muted">Peça um novo link ao titular da cátedra ou explore os grupos abertos.</p>
        <NavLink href="/catedras" className="btn">
          Explorar cátedras
        </NavLink>
      </section>
    );
  }

  const { userId } = await auth();
  const [mySlug, optedIn] = userId
    ? await Promise.all([getUserCatedraSlug(db, userId), isOptedIn(db, userId)])
    : [null, false];

  const alreadyHere = mySlug === catedra.slug;
  const inAnother = Boolean(mySlug && !alreadyHere);

  return (
    <section className="catedra-invite-card">
      <div className="catedra-invite-banner">
        <Banner id={catedra.banner} tint={catedra.tint} />
      </div>
      <div className="catedra-invite-body">
        <CatedraSeal glyph={catedra.glyph} tint={catedra.tint} size={56} />
        <p className="small muted">Convite para cátedra</p>
        <div className="catedra-mine-title">
          <h1 className="display">{catedra.name}</h1>
          <CatedraTag catedra={catedra} linked={false} />
        </div>
        {catedra.motto && <p className="muted">{catedra.motto}</p>}
        <p className="small muted meta-item">
          <Users size={15} strokeWidth={1.5} aria-hidden />
          <span className="num">
            {catedra.memberCount}/{CATEDRA_MAX_MEMBERS}
          </span>{" "}
          {catedra.memberCount === 1 ? "membro" : "membros"}
        </p>

        <div className="catedra-invite-cta">
          {!userId ? (
            <SignInPrompt label="Entrar na conta para aceitar" />
          ) : alreadyHere ? (
            <NavLink href={`/catedra/${catedra.slug}`} className="btn">
              Você já está nesta cátedra · Abrir
            </NavLink>
          ) : inAnother ? (
            <div className="catedra-join-box">
              <p className="small muted">
                Você já participa de outra cátedra. Saia dela primeiro para aceitar este convite.
              </p>
              <NavLink href={`/catedra/${mySlug}`} className="btn btn-ghost">
                Ver minha cátedra atual
              </NavLink>
            </div>
          ) : (
            <JoinCatedraButton slug={catedra.slug} code={code} optedIn={optedIn} />
          )}
        </div>
      </div>
    </section>
  );
}
