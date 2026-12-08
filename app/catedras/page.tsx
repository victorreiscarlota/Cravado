import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { CatedraDirectory } from "@/components/CatedraDirectory";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { AUTH_ENABLED } from "@/lib/auth";
import { getCatedra, getUserCatedraSlug, listOpenCatedras, stripInviteCode } from "@/lib/catedras";
import { isOptedIn, redis } from "@/lib/ranking";

export const metadata: Metadata = {
  title: "Cátedras",
  description: "Grupos de jogadores no Cravado com selo próprio, placar interno e disputa diária.",
  alternates: { canonical: "/catedras" },
};

export default function CatedrasPage() {
  return (
    <PageTransition>
      <div className="wrap narrow ranking">
        <header className="ranking-head">
          <div className="catedras-head-row">
            <h1 className="display">Cátedras</h1>
            <NavLink href="/ranking?ver=catedras" className="link-button small">
              Ver ranking de cátedras
            </NavLink>
          </div>
          <p className="muted">
            Grupos de até 25 jogadores com selo e sigla próprios. A pontuação diária de cada cátedra é a média dos seus 5 melhores membros do dia.
          </p>
        </header>
        <Suspense fallback={<p className="muted ranking-loading">Carregando cátedras</p>}>
          <CatedrasContent />
        </Suspense>
      </div>
    </PageTransition>
  );
}

async function CatedrasContent() {
  await connection();
  const db = redis();
  if (!AUTH_ENABLED || !db) {
    return <p className="muted ranking-empty">As cátedras ainda não estão disponíveis neste ambiente.</p>;
  }

  const { userId } = await auth();
  const [openList, mySlug, optedIn] = await Promise.all([
    listOpenCatedras(db),
    userId ? getUserCatedraSlug(db, userId) : Promise.resolve(null),
    userId ? isOptedIn(db, userId) : Promise.resolve(false),
  ]);
  const myFull = mySlug ? await getCatedra(db, mySlug) : null;

  return (
    <CatedraDirectory
      initialCatedras={openList}
      myCatedra={myFull ? stripInviteCode(myFull) : null}
      signedIn={Boolean(userId)}
      optedIn={optedIn}
    />
  );
}
