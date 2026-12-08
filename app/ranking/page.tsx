import type { Metadata } from "next";
import { ChevronRight } from "lucide-react";
import { Suspense, type CSSProperties } from "react";
import { connection } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { SignInPrompt } from "@/components/Account";
import { Avatar } from "@/components/Avatar";
import { CatedraSeal, CatedraTag } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import { PageTransition } from "@/components/PageTransition";
import { PlayerSearch } from "@/components/PlayerSearch";
import { RankingOptIn } from "@/components/RankingOptIn";
import { AUTH_ENABLED } from "@/lib/auth";
import { CATEDRA_MIN_RANK_ACTIVE, CATEDRA_TOP_N, type CatedraBadgeRef } from "@/lib/catedra-types";
import { getPlayerCatedras, readCatedraBoard, readSubsetBoard } from "@/lib/catedras";
import { DIFFICULTIES, type Difficulty } from "@/lib/config";
import { dateKey, formatLongDate } from "@/lib/daily";
import { fmt1, plural } from "@/lib/format";
import { GAMES, type GameSlug } from "@/lib/games";
import { lookupPlayerCards, type PlayerCard } from "@/lib/public-profile";
import { anonName, avgKey, dayKey, MIN_ALL_DAYS, MIN_GAME_DAYS, readBoard, redis, type Board, type Entry, type Scope } from "@/lib/ranking";
import { listFriends } from "@/lib/social";

export const metadata: Metadata = {
  title: "Ranking",
  description: "Os melhores resultados do desafio diário do Cravado, por jogo, entre colegas e por cátedra.",
  alternates: { canonical: "/ranking" },
};

/** Rows shown on a board. */
const LIMIT = 50;

type View = "jogadores" | "colegas" | "catedras";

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
  const ver = first(sp.ver);
  const view: View = ver === "colegas" ? "colegas" : ver === "catedras" ? "catedras" : "jogadores";
  const scope: Scope = first(sp.quando) === "geral" ? "avg" : "day";
  const difficulty: Difficulty = first(sp.nivel) === "dificil" ? "dificil" : "facil";
  const jogo = first(sp.jogo);
  const board: Board = GAMES.some((g) => g.slug === jogo) ? (jogo as GameSlug) : "all";
  return { view, scope, difficulty, board };
}

/** A link to the same page with one filter changed; defaults stay out of the address. */
function href(current: ReturnType<typeof readParams>, change: Partial<ReturnType<typeof readParams>>) {
  const next = { ...current, ...change };
  const q = new URLSearchParams();
  if (next.view !== "jogadores") q.set("ver", next.view);
  if (next.view !== "catedras" && next.scope === "avg") q.set("quando", "geral");
  if (next.difficulty === "dificil") q.set("nivel", "dificil");
  if (next.board !== "all") q.set("jogo", next.board);
  const s = q.toString();
  return s ? `/ranking?${s}` : "/ranking";
}

async function RankingBoard({ searchParams }: { searchParams: PageProps<"/ranking">["searchParams"] }) {
  // The board depends on today's date and the viewer: always worked out per request.
  await connection();
  const params = readParams(await searchParams);
  const { view, scope, difficulty, board } = params;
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

  if (view === "catedras") {
    const entries = await readCatedraBoard(db, today, difficulty, board, LIMIT);
    return (
      <>
        <PlayerSearch />
        {filters}
        <p className="small muted ranking-caption">
          Média dos {CATEDRA_TOP_N} melhores membros hoje (mínimo {CATEDRA_MIN_RANK_ACTIVE} ativos) · {formatLongDate(today)}
        </p>
        {entries.length ? (
          <ol className="board" data-game={board === "all" ? undefined : board}>
            {entries.map((e) => (
              <li key={e.catedra.slug} className="board-row is-link" data-top={e.rank <= 3 || undefined}>
                <NavLink
                  href={`/catedra/${e.catedra.slug}`}
                  className="board-link"
                  aria-label={`Ver cátedra ${e.catedra.name}`}
                >
                  <span className="board-rank num">{e.rank}</span>
                  <CatedraSeal glyph={e.catedra.glyph} tint={e.catedra.tint} size={28} />
                  <span className="board-name">
                    <span className="board-name-text">{e.catedra.name}</span>
                    <CatedraTag catedra={e.catedra} linked={false} compact />
                    <span className="small muted catedra-board-active">
                      {plural(e.activeToday, "ativo", "ativos")}
                    </span>
                  </span>
                  <span className="board-score num">
                    {fmt1(e.score / 10)}
                    <ChevronRight size={15} strokeWidth={1.5} className="board-chevron" aria-hidden />
                  </span>
                </NavLink>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted ranking-empty">
            Nenhuma cátedra pontuou hoje ainda. Uma cátedra entra no placar quando pelo menos{" "}
            {CATEDRA_MIN_RANK_ACTIVE} membros completam o desafio do dia.
          </p>
        )}
        <div className="ranking-you">
          <div className="optin">
            <div className="optin-text">
              <p className="optin-title">Dispute em grupo</p>
              <p className="small muted">Crie uma cátedra ou entre em uma já aberta.</p>
            </div>
            <NavLink href="/catedras" className="btn">
              Ver cátedras
            </NavLink>
          </div>
        </div>
      </>
    );
  }

  if (view === "colegas") {
    if (!userId) {
      return (
        <>
          <PlayerSearch />
          {filters}
          <div className="ranking-you">
            <div className="optin">
              <div className="optin-text">
                <p className="optin-title">Placar entre colegas</p>
                <p className="small muted">Entre com sua conta para adicionar colegas e comparar seus resultados diários.</p>
              </div>
              <SignInPrompt label="Entrar" />
            </div>
          </div>
        </>
      );
    }

    const friendIds = await listFriends(db, userId);
    if (!friendIds.length) {
      return (
        <>
          <PlayerSearch />
          {filters}
          <p className="muted ranking-empty">
            Você ainda não adicionou colegas. Busque um jogador acima ou abra um perfil no ranking para enviar um pedido.
          </p>
        </>
      );
    }

    const subsetIds = [userId, ...friendIds];
    const [subsetRows, players, playerCatedras] = await Promise.all([
      readSubsetBoard(db, subsetIds, scope, today, difficulty, board),
      lookupPlayerCards([...subsetIds].sort(), today),
      getPlayerCatedras(db, subsetIds),
    ]);

    const caption =
      scope === "day"
        ? `${board === "all" ? "Soma dos jogos de hoje" : "Pontos no desafio de hoje"} entre colegas · ${formatLongDate(today)}`
        : "Média geral por desafio entre colegas";

    return (
      <>
        <PlayerSearch />
        {filters}
        <p className="small muted ranking-caption">{caption}</p>
        <ol className="board" data-game={board === "all" ? undefined : board}>
          {subsetRows.map((r) => {
            const isMe = r.userId === userId;
            const p = players[r.userId];
            const name = p?.name ?? anonName(r.userId);
            const catedra = playerCatedras[r.userId];
            const profileHref = isMe ? "/perfil" : `/perfil/${r.userId}`;
            return (
              <li
                key={r.userId}
                className="board-row is-link"
                data-me={isMe || undefined}
                data-top={r.rank !== null && r.rank <= 3 ? true : undefined}
              >
                <NavLink href={profileHref} className="board-link" aria-label={`Ver perfil de ${name}`}>
                  <span className="board-rank num">{r.rank ?? "—"}</span>
                  <Avatar src={p?.image} name={name} glyph={p?.glyph} className="board-avatar" />
                  <span className="board-name">
                    <span className="board-name-text">
                      {name}
                      {isMe && <span className="small muted"> · você</span>}
                    </span>
                    {catedra && <CatedraTag catedra={catedra} linked={false} compact />}
                    {p && p.badges.length > 0 && (
                      <span className="board-badges" aria-label="Insígnias">
                        {p.badges.map((b) => (
                          <BadgeChip key={b.id} badge={b} size={13} compact />
                        ))}
                      </span>
                    )}
                  </span>
                  <span className="board-score num">
                    {r.score !== null ? fmt1(r.score / 10) : <span className="muted">—</span>}
                    <ChevronRight size={15} strokeWidth={1.5} className="board-chevron" aria-hidden />
                  </span>
                </NavLink>
              </li>
            );
          })}
        </ol>
      </>
    );
  }

  const key = scope === "day" ? dayKey(today, difficulty, board) : avgKey(difficulty, board);
  const { rows, me, viewerNamed } = await readBoard(db, key, LIMIT, userId);
  // Only the players who chose to show their name are looked up; the rest show as anonName
  const named = [...rows, ...(me ? [me] : [])].filter((r) => r.named).map((r) => r.userId);
  const ids = [...new Set(named)];
  const [players, playerCatedras] = ids.length
    ? await Promise.all([lookupPlayerCards(ids.sort(), today), getPlayerCatedras(db, ids)])
    : [{}, {}];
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
            <Row
              key={r.userId}
              entry={r}
              player={players[r.userId]}
              catedra={r.named ? playerCatedras[r.userId] : undefined}
              isMe={r.userId === userId}
            />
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
          <Row
            entry={me}
            player={players[me.userId]}
            catedra={me.named ? playerCatedras[me.userId] : undefined}
            isMe
          />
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

function Row({
  entry,
  player,
  catedra,
  isMe,
}: {
  entry: Entry;
  player?: PlayerCard;
  catedra?: CatedraBadgeRef;
  isMe: boolean;
}) {
  // A player who hasn't chosen to show their name never gets their profile's, even if it's at hand
  if (!entry.named) {
    player = undefined;
    catedra = undefined;
  }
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
        {catedra && <CatedraTag catedra={catedra} linked={false} compact />}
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
  const views: { id: View; label: string }[] = [
    { id: "jogadores", label: "Jogadores" },
    { id: "colegas", label: "Colegas" },
    { id: "catedras", label: "Cátedras" },
  ];
  const scopes: { id: Scope; label: string }[] = [
    { id: "day", label: "Hoje" },
    { id: "avg", label: "Geral" },
  ];
  return (
    <nav className="ranking-filters" aria-label="Filtros do ranking">
      <div className="ranking-views">
        <div
          className="seg"
          style={{ "--count": 3, "--active": views.findIndex((v) => v.id === params.view) } as CSSProperties}
        >
          <span className="seg-thumb" aria-hidden />
          {views.map((v) => (
            <NavLink
              key={v.id}
              href={href(params, { view: v.id })}
              scroll={false}
              className="seg-option"
              aria-current={params.view === v.id ? "page" : undefined}
            >
              {v.label}
            </NavLink>
          ))}
        </div>
      </div>
      <div className="ranking-switches">
        {params.view !== "catedras" && (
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
        )}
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
