import type { Metadata } from "next";
import { ArrowLeft, ChevronRight, Lock, Users } from "lucide-react";
import { Suspense, type CSSProperties } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import { CatedraHeroActions, CatedraInviteSearch, CatedraMemberActions } from "@/components/CatedraControls";
import { CatedraSeal, CatedraTag } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { AUTH_ENABLED } from "@/lib/auth";
import { CATEDRA_MAX_MEMBERS, catedraTintColor, isValidCatedraSlug } from "@/lib/catedra-types";
import {
  getCatedra,
  getCatedraMembers,
  invitesInKey,
  readSubsetBoard,
  stripInviteCode,
} from "@/lib/catedras";
import { DIFFICULTIES, type Difficulty } from "@/lib/config";
import { dateKey, formatLongDate } from "@/lib/daily";
import { fmt1, plural } from "@/lib/format";
import { GAMES, type GameSlug } from "@/lib/games";
import { lookupPlayerCards, type PlayerCard } from "@/lib/public-profile";
import { anonName, isOptedIn, redis, type Board, type Scope } from "@/lib/ranking";

export const metadata: Metadata = {
  title: "Cátedra",
  description: "Placar interno e membros de uma cátedra no Cravado.",
  robots: { index: false },
};

type SearchParams = Awaited<PageProps<"/catedra/[slug]">["searchParams"]>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function readParams(sp: SearchParams) {
  const scope: Scope = first(sp.quando) === "geral" ? "avg" : "day";
  const difficulty: Difficulty = first(sp.nivel) === "dificil" ? "dificil" : "facil";
  const jogo = first(sp.jogo);
  const board: Board = GAMES.some((g) => g.slug === jogo) ? (jogo as GameSlug) : "all";
  return { scope, difficulty, board };
}

function boardHref(slug: string, current: ReturnType<typeof readParams>, change: Partial<ReturnType<typeof readParams>>) {
  const next = { ...current, ...change };
  const q = new URLSearchParams();
  if (next.scope === "avg") q.set("quando", "geral");
  if (next.difficulty === "dificil") q.set("nivel", "dificil");
  if (next.board !== "all") q.set("jogo", next.board);
  const s = q.toString();
  return s ? `/catedra/${slug}?${s}` : `/catedra/${slug}`;
}

export default function CatedraPage({ params, searchParams }: PageProps<"/catedra/[slug]">) {
  return (
    <PageTransition>
      <div className="wrap narrow">
        <nav className="profile-nav" aria-label="Navegação da cátedra">
          <NavLink href="/catedras" className="profile-back">
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            Todas as cátedras
          </NavLink>
          <NavLink href="/ranking?ver=catedras" className="link-button small">
            Ranking de cátedras
          </NavLink>
        </nav>
        <Suspense fallback={<p className="muted ranking-loading">Carregando a cátedra</p>}>
          <CatedraContent params={params} searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

function CatedraUnavailable({ title, body }: { title: string; body: string }) {
  return (
    <section className="profile-unavailable">
      <span className="profile-unavailable-icon" aria-hidden>
        <Lock size={24} strokeWidth={1.5} />
      </span>
      <h1 className="display">{title}</h1>
      <p className="muted">{body}</p>
      <NavLink href="/catedras" className="btn">
        Ver cátedras
      </NavLink>
    </section>
  );
}

async function CatedraContent({
  params,
  searchParams,
}: {
  params: PageProps<"/catedra/[slug]">["params"];
  searchParams: PageProps<"/catedra/[slug]">["searchParams"];
}) {
  await connection();
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const db = redis();

  if (!AUTH_ENABLED || !db) {
    return (
      <CatedraUnavailable
        title="Cátedras indisponíveis"
        body="As cátedras ainda não estão disponíveis neste ambiente."
      />
    );
  }
  if (!isValidCatedraSlug(slug)) {
    return (
      <CatedraUnavailable
        title="Cátedra não encontrada"
        body="Este grupo pode ter sido encerrado ou o endereço não existe."
      />
    );
  }

  const [catedra, members, { userId }] = await Promise.all([
    getCatedra(db, slug),
    getCatedraMembers(db, slug),
    auth(),
  ]);
  if (!catedra) {
    return (
      <CatedraUnavailable
        title="Cátedra não encontrada"
        body="Este grupo pode ter sido encerrado ou o endereço não existe."
      />
    );
  }

  const memberIds = members.map((m) => m.userId);
  const isMember = Boolean(userId && memberIds.includes(userId));
  const isOwner = Boolean(userId && catedra.ownerId === userId);
  const today = dateKey();
  const filter = readParams(sp);

  const [boardRows, cards, viewerOptedIn, hasDirectInvite] = await Promise.all([
    readSubsetBoard(db, memberIds, filter.scope, today, filter.difficulty, filter.board),
    memberIds.length ? lookupPlayerCards([...memberIds].sort(), today) : Promise.resolve({} as Record<string, PlayerCard>),
    userId ? isOptedIn(db, userId) : Promise.resolve(false),
    userId && !isMember ? db.hexists(invitesInKey(userId), slug).then((n) => n === 1) : Promise.resolve(false),
  ]);

  const activeTodayCount = boardRows.filter((r) => r.playedToday).length;
  const pub = stripInviteCode(catedra);
  const color = catedraTintColor(catedra.tint, catedra.glyph);

  const orderedMembers = [...members].sort((a, b) => {
    if (a.userId === catedra.ownerId) return -1;
    if (b.userId === catedra.ownerId) return 1;
    return a.joinedAt - b.joinedAt;
  });

  const scopes: { id: Scope; label: string }[] = [
    { id: "day", label: "Hoje" },
    { id: "avg", label: "Geral" },
  ];

  return (
    <div className="catedra-page" style={{ "--pf": color } as CSSProperties}>
      <header className="profile-hero catedra-hero">
        <div className="profile-banner">
          <Banner id={catedra.banner} tint={catedra.tint} />
        </div>
        <div className="profile-id catedra-hero-id">
          <CatedraSeal glyph={catedra.glyph} tint={catedra.tint} size={64} className="catedra-hero-seal" />
          <CatedraHeroActions
            catedra={pub}
            inviteCode={isMember ? catedra.inviteCode : null}
            isSignedIn={Boolean(userId)}
            isMember={isMember}
            isOwner={isOwner}
            viewerOptedIn={viewerOptedIn}
            hasDirectInvite={hasDirectInvite}
          />
        </div>
        <div className="profile-text">
          <div className="profile-name-row">
            <h1 className="display">{catedra.name}</h1>
            <CatedraTag catedra={pub} linked={false} />
          </div>
          {catedra.motto && <p className="profile-bio">{catedra.motto}</p>}
          <p className="profile-meta small">
            <span className="meta-item">
              <Users size={15} strokeWidth={1.5} aria-hidden />
              <span className="num">
                {catedra.memberCount}/{CATEDRA_MAX_MEMBERS}
              </span>{" "}
              {catedra.memberCount === 1 ? "membro" : "membros"}
            </span>
            <span className="meta-item">{catedra.open ? "Aberta" : "Só por convite"}</span>
            <span className="meta-item">
              <span className="num">{activeTodayCount}</span>{" "}
              {activeTodayCount === 1 ? "ativo hoje" : "ativos hoje"}
            </span>
          </p>
        </div>
      </header>

      <section className="profile-section">
        <h2>Placar da cátedra</h2>
        <nav className="ranking-filters" aria-label="Filtros do placar da cátedra">
          <div className="ranking-switches">
            <div
              className="seg"
              style={{ "--count": 2, "--active": scopes.findIndex((s) => s.id === filter.scope) } as CSSProperties}
            >
              <span className="seg-thumb" aria-hidden />
              {scopes.map((s) => (
                <NavLink
                  key={s.id}
                  href={boardHref(slug, filter, { scope: s.id })}
                  scroll={false}
                  className="seg-option"
                  aria-current={filter.scope === s.id ? "page" : undefined}
                >
                  {s.label}
                </NavLink>
              ))}
            </div>
            <div
              className="seg"
              style={
                { "--count": 2, "--active": DIFFICULTIES.findIndex((d) => d.id === filter.difficulty) } as CSSProperties
              }
            >
              <span className="seg-thumb" aria-hidden />
              {DIFFICULTIES.map((d) => (
                <NavLink
                  key={d.id}
                  href={boardHref(slug, filter, { difficulty: d.id })}
                  scroll={false}
                  className="seg-option"
                  aria-current={filter.difficulty === d.id ? "page" : undefined}
                >
                  {d.label}
                </NavLink>
              ))}
            </div>
          </div>
          <div className="ranking-games">
            <NavLink
              href={boardHref(slug, filter, { board: "all" })}
              scroll={false}
              className="rank-game"
              aria-current={filter.board === "all" ? "page" : undefined}
            >
              Todos
            </NavLink>
            {GAMES.map((g) => (
              <NavLink
                key={g.slug}
                href={boardHref(slug, filter, { board: g.slug })}
                scroll={false}
                className="rank-game"
                data-game={g.slug}
                aria-current={filter.board === g.slug ? "page" : undefined}
              >
                <GameGlyph slug={g.slug} size={16} className="nav-glyph" />
                {g.name}
              </NavLink>
            ))}
          </div>
        </nav>

        <p className="small muted ranking-caption">
          {filter.scope === "day"
            ? `${filter.board === "all" ? "Soma dos jogos de hoje" : "Pontos no desafio de hoje"} · ${formatLongDate(today)}`
            : "Média geral por desafio"}
        </p>

        <ol className="board" data-game={filter.board === "all" ? undefined : filter.board}>
          {boardRows.map((row) => {
            const p = cards[row.userId];
            const name = p?.name ?? anonName(row.userId);
            const isMe = row.userId === userId;
            const profileHref = isMe ? "/perfil" : `/perfil/${row.userId}`;
            return (
              <li
                key={row.userId}
                className="board-row is-link"
                data-me={isMe || undefined}
                data-top={row.rank !== null && row.rank <= 3 ? true : undefined}
              >
                <NavLink href={profileHref} className="board-link" aria-label={`Ver perfil de ${name}`}>
                  <span className="board-rank num">{row.rank ?? "—"}</span>
                  <Avatar src={p?.image} name={name} glyph={p?.glyph} className="board-avatar" />
                  <span className="board-name">
                    <span className="board-name-text">
                      {name}
                      {isMe && <span className="small muted"> · você</span>}
                    </span>
                    {row.playedToday && (
                      <span className="catedra-active-dot" title="Jogou hoje" aria-label="Jogou hoje" />
                    )}
                    {p && p.badges.length > 0 && (
                      <span className="board-badges" aria-label="Insígnias">
                        {p.badges.map((b) => (
                          <BadgeChip key={b.id} badge={b} size={13} compact />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="board-score num">
                    {row.score !== null ? fmt1(row.score / 10) : <span className="muted">—</span>}
                    <ChevronRight size={15} strokeWidth={1.5} className="board-chevron" aria-hidden />
                  </span>
                </NavLink>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="profile-section">
        <div className="catedra-list-head">
          <h2>Membros</h2>
          <span className="small muted num">{plural(orderedMembers.length, "membro", "membros")}</span>
        </div>

        {isOwner && orderedMembers.length < CATEDRA_MAX_MEMBERS && (
          <CatedraInviteSearch slug={slug} memberIds={memberIds} />
        )}

        <ul className="catedra-members">
          {orderedMembers.map((m) => {
            const p = cards[m.userId];
            const name = p?.name ?? anonName(m.userId);
            const isRowOwner = m.userId === catedra.ownerId;
            const isMe = m.userId === userId;
            const profileHref = isMe ? "/perfil" : `/perfil/${m.userId}`;
            return (
              <li key={m.userId} className="catedra-member-row">
                <NavLink href={profileHref} className="catedra-member-who">
                  <Avatar src={p?.image} name={name} glyph={p?.glyph} className="board-avatar" />
                  <span className="catedra-member-name">
                    <span>{name}</span>
                    {isRowOwner && <span className="catedra-role small num">Titular</span>}
                  </span>
                </NavLink>
                {isOwner && !isRowOwner && (
                  <CatedraMemberActions slug={slug} memberId={m.userId} memberName={name} />
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
