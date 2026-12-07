import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { Suspense, type CSSProperties } from "react";
import { cacheLife } from "next/cache";
import { connection } from "next/server";
import { auth, createClerkClient } from "@clerk/nextjs/server";
import { SignInPrompt } from "@/components/Account";
import { Avatar } from "@/components/Avatar";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { PlayerSearch } from "@/components/PlayerSearch";
import { RankingOptIn } from "@/components/RankingOptIn";
import { achievements, showcaseBadges, type Achievement } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import { profileView, readCloud } from "@/lib/cloud";
import { DIFFICULTIES, type Difficulty } from "@/lib/config";
import { dateKey, formatLongDate } from "@/lib/daily";
import { fmt1 } from "@/lib/format";
import { GAMES, type GameSlug } from "@/lib/games";
import { readProfile } from "@/lib/profile";
import { publicDisplayName } from "@/lib/public-profile";
import { anonName, avgKey, dayKey, MIN_ALL_DAYS, MIN_GAME_DAYS, readBoard, redis, type Board, type Entry, type Scope } from "@/lib/ranking";

export const metadata: Metadata = {
  title: "Ranking",
  description: "Os melhores resultados do desafio diário do Cravado, por jogo e no geral, conferidos pelo servidor.",
  alternates: { canonical: "/ranking" },
};

/** Rows shown on a board. */
const LIMIT = 50;

export default function RankingPage({ searchParams }: PageProps<"/ranking">) {
  return (
    <PageTransition>
      <div className="wrap narrow ranking">
        <header className="ranking-head">
          <h1 className="display">Ranking</h1>
          <p className="muted">
            Os melhores do desafio diário. Só contam desafios jogados com conta, e o servidor confere cada resposta.
          </p>
        </header>
        <Suspense fallback={<p className="muted ranking-loading">Carregando o ranking</p>}>
          <RankingBoard searchParams={searchParams} />
        </Suspense>
      </div>
    </PageTransition>
  );
}

type Params = Awaited<PageProps<"/ranking">["searchParams"]>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

function readParams(sp: Params) {
  const scope: Scope = first(sp.quando) === "geral" ? "avg" : "day";
  const difficulty: Difficulty = first(sp.nivel) === "dificil" ? "dificil" : "facil";
  const jogo = first(sp.jogo);
  const board: Board = GAMES.some((g) => g.slug === jogo) ? (jogo as GameSlug) : "all";
  return { scope, difficulty, board };
}

/** A link to the same page with one filter changed; defaults stay out of the address. */
function href(current: ReturnType<typeof readParams>, change: Partial<ReturnType<typeof readParams>>) {
  const next = { ...current, ...change };
  const q = new URLSearchParams();
  if (next.scope === "avg") q.set("quando", "geral");
  if (next.difficulty === "dificil") q.set("nivel", "dificil");
  if (next.board !== "all") q.set("jogo", next.board);
  const s = q.toString();
  return s ? `/ranking?${s}` : "/ranking";
}

interface Player {
  name: string;
  image: string | null;
  glyph: GameSlug | null;
  badges: Pick<Achievement, "id" | "title" | "rarity">[];
}

/**
 * Names, pictures and prestige badges for the players who chose to show them, from their
 * profiles. Kept for a few minutes, so a busy board doesn't ask Clerk on every visit.
 */
async function lookupPlayers(ids: string[], today: string): Promise<Record<string, Player>> {
  "use cache";
  cacheLife("minutes");
  const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
  const { data } = await clerk.users.getUserList({ userId: ids, limit: ids.length });
  return Object.fromEntries(
    data.map((u) => {
      const profile = readProfile(u.unsafeMetadata);
      const cloud = readCloud(u.unsafeMetadata);
      const medals = cloud ? achievements(cloud, profileView(cloud, today)) : [];
      const badges = showcaseBadges(medals, profile.badges, 3).map(({ id, title, rarity }) => ({ id, title, rarity }));
      const name = publicDisplayName(u);
      return [u.id, { name, image: u.hasImage ? u.imageUrl : null, glyph: profile.avatar === "jogo" ? profile.favorite : null, badges }];
    }),
  );
}

async function RankingBoard({ searchParams }: { searchParams: PageProps<"/ranking">["searchParams"] }) {
  // The board depends on today's date and the viewer: always worked out per request.
  await connection();
  const params = readParams(await searchParams);
  const { scope, difficulty, board } = params;
  const db = redis();

  const filters = <Filters params={params} />;
  if (!AUTH_ENABLED || !db) {
    return (
      <>
        {filters}
        <p className="muted ranking-empty">O ranking ainda não está disponível.</p>
      </>
    );
  }

  const { userId } = await auth();
  const today = dateKey();
  const key = scope === "day" ? dayKey(today, difficulty, board) : avgKey(difficulty, board);
  const { rows, me, viewerNamed } = await readBoard(db, key, LIMIT, userId);
  // Only the players who chose to show their name are looked up; the rest show as anonName
  const named = [...rows, ...(me ? [me] : [])].filter((r) => r.named).map((r) => r.userId);
  const ids = [...new Set(named)];
  const players = ids.length ? await lookupPlayers(ids.sort(), today) : {};
  const meShown = me && rows.some((r) => r.userId === me.userId);

  const caption =
    scope === "day"
      ? `${board === "all" ? "Soma dos jogos de hoje" : "Pontos no desafio de hoje"} · ${formatLongDate(today)}`
      : board === "all"
        ? `Média por desafio, para quem jogou ${MIN_ALL_DAYS} ou mais`
        : `Média por desafio, para quem jogou ${MIN_GAME_DAYS} dias ou mais`;

  return (
    <>
      <PlayerSearch />
      {filters}
      <p className="small muted ranking-caption">{caption}</p>
      {rows.length ? (
        <ol className="board" data-game={board === "all" ? undefined : board}>
          {rows.map((r) => (
            <Row key={r.userId} entry={r} player={players[r.userId]} isMe={r.userId === userId} />
          ))}
        </ol>
      ) : (
        <p className="muted ranking-empty">
          {scope === "day"
            ? "Ninguém no ranking de hoje ainda. Termine o desafio do dia com sua conta para aparecer aqui."
            : `O ranking geral começa quando alguém completa ${board === "all" ? MIN_ALL_DAYS : MIN_GAME_DAYS} desafios.`}
        </p>
      )}
      {me && !meShown && (
        <ol className="board board-me" start={me.rank} aria-label="Sua posição">
          <Row entry={me} player={players[me.userId]} isMe />
        </ol>
      )}
      <div className="ranking-you">
        {userId ? (
          <RankingOptIn initial={viewerNamed} alias={anonName(userId)} />
        ) : (
          <div className="optin">
            <div className="optin-text">
              <p className="optin-title">Entre para participar</p>
              <p className="small muted">Com conta, seus desafios diários contam para o ranking.</p>
            </div>
            <SignInPrompt label="Entrar" />
          </div>
        )}
      </div>
    </>
  );
}

function Row({ entry, player, isMe }: { entry: Entry; player?: Player; isMe: boolean }) {
  // A player who hasn't chosen to show their name never gets their profile's, even if it's at hand
  if (!entry.named) player = undefined;
  const name = player?.name ?? anonName(entry.userId);
  const profileHref = isMe ? "/perfil" : entry.named && player ? `/perfil/${entry.userId}` : null;
  const content = (
    <>
      <span className="board-rank num">{entry.rank}</span>
      <Avatar src={player?.image} name={name} glyph={player?.glyph} className="board-avatar" />
      <span className="board-name">
        <span className="board-name-text">
          {name}
          {isMe && <span className="small muted"> · você</span>}
        </span>
        {player && player.badges.length > 0 && (
          <span className="board-badges" aria-label="Insígnias">
            {player.badges.map((b) => (
              <BadgeChip key={b.id} badge={b} size={13} compact />
            ))}
          </span>
        )}
      </span>
      <span className="board-score num">
        {fmt1(entry.score / 10)}
        {profileHref && <ChevronRight size={15} strokeWidth={1.5} className="board-chevron" aria-hidden />}
      </span>
    </>
  );

  return (
    <li
      className={`board-row ${profileHref ? "is-link" : ""}`}
      data-me={isMe || undefined}
      data-top={entry.rank <= 3 || undefined}
    >
      {profileHref ? (
        <NavLink href={profileHref} className="board-link" aria-label={`Ver perfil de ${name}`}>
          {content}
        </NavLink>
      ) : (
        content
      )}
    </li>
  );
}

function Filters({ params }: { params: ReturnType<typeof readParams> }) {
  const scopes: { id: Scope; label: string }[] = [
    { id: "day", label: "Hoje" },
    { id: "avg", label: "Geral" },
  ];
  return (
    <nav className="ranking-filters" aria-label="Filtros do ranking">
      <div className="ranking-switches">
        <div
          className="seg"
          style={{ "--count": 2, "--active": scopes.findIndex((s) => s.id === params.scope) } as CSSProperties}
        >
          <span className="seg-thumb" aria-hidden />
          {scopes.map((s) => (
            <NavLink
              key={s.id}
              href={href(params, { scope: s.id })}
              scroll={false}
              className="seg-option"
              aria-current={params.scope === s.id ? "page" : undefined}
            >
              {s.label}
            </NavLink>
          ))}
        </div>
        <div
          className="seg"
          style={{ "--count": 2, "--active": DIFFICULTIES.findIndex((d) => d.id === params.difficulty) } as CSSProperties}
        >
          <span className="seg-thumb" aria-hidden />
          {DIFFICULTIES.map((d) => (
            <NavLink
              key={d.id}
              href={href(params, { difficulty: d.id })}
              scroll={false}
              className="seg-option"
              aria-current={params.difficulty === d.id ? "page" : undefined}
            >
              {d.label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="ranking-games">
        <NavLink
          href={href(params, { board: "all" })}
          scroll={false}
          className="rank-game"
          aria-current={params.board === "all" ? "page" : undefined}
        >
          Todos
        </NavLink>
        {GAMES.map((g) => (
          <NavLink
            key={g.slug}
            href={href(params, { board: g.slug })}
            scroll={false}
            className="rank-game"
            data-game={g.slug}
            aria-current={params.board === g.slug ? "page" : undefined}
          >
            <GameGlyph slug={g.slug} size={16} className="nav-glyph" />
            {g.name}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
