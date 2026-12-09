// Shared profile presentation components, safe on both server and client.
// Used by /perfil (own live profile) and /perfil/[id] (public player profile).

import { CalendarDays, CheckCircle2, Flame, MapPin } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { BadgeCollection } from "@/components/BadgeRack";
import { Banner } from "@/components/Banner";
import { CatedraTag } from "@/components/CatedraMark";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip, BadgeSeal } from "@/components/Medals";
import { MedalBrowser } from "@/components/MedalBrowser";
import { NavLink } from "@/components/NavLink";
import { prestigeBadges, type Achievement } from "@/lib/achievements";
import type { CatedraBadgeRef } from "@/lib/catedra-types";
import type { ComboKey, ProfileView } from "@/lib/cloud";
import { DIFFICULTIES, MAX_SCORE } from "@/lib/config";
import { fmt0, fmt1, plural } from "@/lib/format";
import { GAMES, getGame } from "@/lib/games";
import { bestGameHighlight, nextAchievementHighlight, todayPlayedCount } from "@/lib/highlights";
import { tintColor, type ProfileInfo } from "@/lib/profile";

const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const fmtDay = (key: string) => shortDate.format(new Date(`${key}T12:00:00Z`)).replace(".", "");

export interface ProfileStatsData {
  view: ProfileView;
  medals: Achievement[];
}

/** City, favourite game and how long they have had the account, on one quiet line. */
export function ProfileMeta({ info, since }: { info: ProfileInfo; since?: Date | string | null }) {
  const favorite = info.favorite ? getGame(info.favorite) : null;
  const sinceDate = typeof since === "string" ? new Date(since) : since;
  const validSince = sinceDate && !Number.isNaN(sinceDate.getTime()) ? sinceDate : null;
  return (
    <>
      {info.city && (
        <span className="meta-item">
          <MapPin size={16} strokeWidth={1.5} aria-hidden />
          {info.city}
        </span>
      )}
      {favorite && (
        <NavLink href={`/${favorite.slug}`} className="meta-item meta-game" data-game={favorite.slug}>
          <GameGlyph slug={favorite.slug} size={16} />
          Favorito: {favorite.name}
        </NavLink>
      )}
      {validSince && (
        <span className="meta-item">
          <CalendarDays size={16} strokeWidth={1.5} aria-hidden />
          Desde {monthYear.format(validSince)}
        </span>
      )}
    </>
  );
}

/** Cover, photo, name with the badge collection, bio and the meta line. */
export function ProfileHero({
  info,
  avatar,
  name,
  catedra,
  badges = [],
  meta,
  action,
}: {
  info: ProfileInfo;
  /** Left out on the signed-out page, where there is no one to picture yet. */
  avatar?: ReactNode;
  name: string;
  catedra?: CatedraBadgeRef | null;
  badges?: Achievement[];
  meta: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className={`profile-hero ${avatar ? "" : "is-plain"}`}>
      <div className="profile-banner">
        <Banner id={info.banner} tint={info.tint} key={`${info.banner}-${info.tint}`} />
      </div>
      {avatar && (
        <div className="profile-id">
          {avatar}
          {action && <div className="profile-actions">{action}</div>}
        </div>
      )}
      <div className="profile-text">
        <div className="profile-name-row">
          <h1 className="display">{name}</h1>
          {catedra && <CatedraTag catedra={catedra} />}
          {badges.length > 0 && (
            <div className="profile-badges" aria-label="Insígnias em destaque">
              {badges.map((b) => (
                <BadgeChip key={b.id} badge={b} size={15} />
              ))}
            </div>
          )}
        </div>
        {info.bio && <p className="profile-bio">{info.bio}</p>}
        <p className="profile-meta small">{meta}</p>
      </div>
    </header>
  );
}

export function ProfileLayout({
  data,
  info,
  hero,
  notice,
  cta,
  ranking,
  friends,
  isOwn = true,
}: {
  data: ProfileStatsData | null;
  info: ProfileInfo;
  hero: ReactNode;
  notice?: ReactNode;
  cta?: ReactNode;
  /** The switch to appear in the ranking, for a signed-in player. */
  ranking?: ReactNode;
  /** Dedicated Colegas section on the player's own profile. */
  friends?: ReactNode;
  isOwn?: boolean;
}) {
  return (
    <div className="profile" style={{ "--pf": tintColor(info.tint, info.banner) } as CSSProperties}>
      {hero}
      {notice}
      {ranking && <section className="profile-ranking">{ranking}</section>}
      {cta}

      {data && data.view.plays === 0 ? (
        <>
          {isOwn && <TodayStrip view={data.view} isOwn />}
          <section className="profile-empty">
            <p>{isOwn ? "Nada por aqui ainda" : "Nenhum desafio registrado ainda"}</p>
            {isOwn ? (
              <NavLink href="/" className="btn">
                Jogar
              </NavLink>
            ) : (
              <NavLink href="/ranking" className="btn btn-ghost">
                Voltar ao ranking
              </NavLink>
            )}
          </section>
          {friends}
          <MedalSection medals={data.medals} isOwn={isOwn} />
        </>
      ) : (
        data && <Stats view={data.view} medals={data.medals} isOwn={isOwn} friends={friends} />
      )}
    </div>
  );
}

/** Interactive 10-game daily completion strip: tinted with game colour + score when done, quiet paper tile when pending. */
function TodayStrip({ view, isOwn }: { view: ProfileView; isOwn: boolean }) {
  const doneCount = todayPlayedCount(view);
  return (
    <section className="profile-section today-strip-section" aria-label="Progresso de hoje">
      <div className="today-strip-head">
        <div>
          <h2>Hoje no Cravado</h2>
          <p className="small muted">
            {doneCount === GAMES.length
              ? "Todos os 10 desafios de hoje completos"
              : isOwn
                ? "Toque em um jogo para abrir o desafio do dia"
                : "Desafios concluídos hoje"}
          </p>
        </div>
        <span className="today-strip-count num">
          {doneCount} de {GAMES.length}
        </span>
      </div>
      <div className="today-strip-grid">
        {GAMES.map((g) => {
          const score = view.todayByGame[g.slug];
          const done = score !== undefined;
          return (
            <NavLink
              key={g.slug}
              href={`/${g.slug}`}
              className={`today-tile ${done ? "is-done" : ""}`}
              data-game={g.slug}
              aria-label={
                done
                  ? `${g.name}: concluído hoje com ${fmt1(score)} pontos`
                  : `${g.name}: pendente hoje, abrir desafio`
              }
            >
              <span className="today-tile-top">
                <span className="today-tile-glyph" aria-hidden>
                  <GameGlyph slug={g.slug} size={18} />
                </span>
                <span className="today-tile-name">{g.name}</span>
              </span>
              <span className={`today-tile-val ${done ? "num" : "small muted"}`}>
                {done ? fmt1(score) : isOwn ? "Jogar" : "—"}
              </span>
            </NavLink>
          );
        })}
      </div>
    </section>
  );
}

/** Three real-data highlights: strongest game with precision title, closest unearned achievement, and daily rhythm. */
function HighlightsRow({ view, medals, isOwn }: { view: ProfileView; medals: Achievement[]; isOwn: boolean }) {
  const bestGame = bestGameHighlight(view);
  const nextMedal = nextAchievementHighlight(medals);
  const playedToday = todayPlayedCount(view);
  const allDoneToday = playedToday === GAMES.length;

  const rhythmStatus =
    view.streak > 0 && playedToday > 0
      ? `Sequência ativa de ${plural(view.streak, "dia", "dias")}`
      : view.streak > 0
        ? isOwn
          ? `Jogue hoje para manter ${plural(view.streak, "dia", "dias")}`
          : `Sequência de ${plural(view.streak, "dia", "dias")}`
        : view.bestStreak > 0
          ? `Melhor sequência: ${plural(view.bestStreak, "dia", "dias")}`
          : "Desafios renovam à meia-noite";

  return (
    <section className="profile-section highlights-section" aria-label="Destaques do jogador">
      <h2>Caderno de precisão</h2>
      <p className="small muted">Destaques calculados a partir dos desafios concluídos</p>
      <div className="highlights-grid">
        {bestGame && (
          <NavLink
            href={`/${bestGame.game.slug}`}
            className="highlight-tile is-link"
            data-game={bestGame.game.slug}
          >
            <span className="highlight-label small muted">Ponto forte</span>
            <span className="highlight-main">
              <span className="highlight-icon" aria-hidden>
                <GameGlyph slug={bestGame.game.slug} size={18} />
              </span>
              <span className="highlight-value">{bestGame.title}</span>
            </span>
            <span className="highlight-meta small muted">
              {bestGame.game.name} · média <span className="num">{fmt1(bestGame.average)}</span>
            </span>
          </NavLink>
        )}

        {nextMedal ? (
          <div className="highlight-tile" data-rarity={nextMedal.rarity}>
            <span className="highlight-label small muted">Próxima conquista</span>
            <span className="highlight-main">
              <span className="highlight-icon is-rarity is-seal" aria-hidden>
                <BadgeSeal id={nextMedal.id} rarity={nextMedal.rarity} earned={false} size={30} />
              </span>
              <span className="highlight-value">{nextMedal.title}</span>
            </span>
            <span className="highlight-meta small muted">
              {nextMedal.goalText}
              {nextMedal.goal > 1 && nextMedal.progress > 0 && (
                <>
                  {" "}
                  · <span className="num">{nextMedal.progress}/{nextMedal.goal}</span>
                </>
              )}
            </span>
            {nextMedal.goal > 1 && nextMedal.progress > 0 && (
              <span className="highlight-bar" aria-hidden>
                <i style={{ "--w": nextMedal.progress / nextMedal.goal } as CSSProperties} />
              </span>
            )}
          </div>
        ) : (
          <div className="highlight-tile is-complete">
            <span className="highlight-label small muted">Próxima conquista</span>
            <span className="highlight-main">
              <span className="highlight-icon is-complete" aria-hidden>
                <CheckCircle2 size={18} strokeWidth={1.5} />
              </span>
              <span className="highlight-value">Coleção completa</span>
            </span>
            <span className="highlight-meta small muted">
              <span className="num">{medals.length}</span> de <span className="num">{medals.length}</span> conquistas
            </span>
          </div>
        )}

        <div className={`highlight-tile is-rhythm ${allDoneToday ? "is-complete" : ""}`}>
          <span className="highlight-label small muted">Ritmo diário</span>
          <span className="highlight-main">
            <span className={`highlight-icon ${allDoneToday ? "is-complete" : "is-rhythm"}`} aria-hidden>
              {allDoneToday ? (
                <CheckCircle2 size={18} strokeWidth={1.5} />
              ) : (
                <Flame size={18} strokeWidth={1.5} />
              )}
            </span>
            <span className="highlight-value num">
              {playedToday} de {GAMES.length} hoje
            </span>
          </span>
          <span className="highlight-meta small muted">{rhythmStatus}</span>
        </div>
      </div>
    </section>
  );
}

function MedalSection({ medals, isOwn }: { medals: Achievement[]; isOwn: boolean }) {
  const earned = medals.filter((m) => m.earned).length;
  const rareCollection = prestigeBadges(medals);
  return (
    <>
      <section className="profile-section">
        <h2>Coleção de insígnias</h2>
        <p className="small muted">Medalhas raras, épicas e lendárias</p>
        <BadgeCollection
          badges={rareCollection}
          emptyText={isOwn ? undefined : "Sem insígnias raras ainda"}
        />
      </section>
      <section className="profile-section">
        <h2>Conquistas</h2>
        <p className="small muted">
          <span className="num">{earned}</span> de <span className="num">{medals.length}</span>
        </p>
        <MedalBrowser medals={medals} />
      </section>
    </>
  );
}

/** A big figure: the number in the figure face, the unit after it in plain text. */
function Figure({ value, unit }: { value: string; unit?: string }) {
  return (
    <>
      <span className="num">{value}</span>
      {unit && (
        <>
          {" "}
          <span className="stat-unit">{unit}</span>
        </>
      )}
    </>
  );
}

function Stats({
  view,
  medals,
  isOwn,
  friends,
}: {
  view: ProfileView;
  medals: Achievement[];
  isOwn: boolean;
  friends?: ReactNode;
}) {
  return (
    <>
      <TodayStrip view={view} isOwn={isOwn} />

      <dl className="profile-stats">
        <div>
          <dt>Desafios terminados</dt>
          <dd>
            <Figure value={fmt0(view.plays)} />
          </dd>
        </div>
        <div>
          <dt>Média por desafio</dt>
          <dd>
            <Figure value={fmt1(view.average)} unit={`de ${MAX_SCORE}`} />
          </dd>
        </div>
        <div>
          <dt>Sequência atual</dt>
          <dd>
            <Figure value={fmt0(view.streak)} unit={view.streak === 1 ? "dia" : "dias"} />
          </dd>
        </div>
        <div>
          <dt>Melhor sequência</dt>
          <dd>
            <Figure value={fmt0(view.bestStreak)} unit={view.bestStreak === 1 ? "dia" : "dias"} />
          </dd>
        </div>
      </dl>

      <HighlightsRow view={view} medals={medals} isOwn={isOwn} />

      {friends}

      <MedalSection medals={medals} isOwn={isOwn} />

      <section className="profile-section">
        <h2>Últimos 30 dias</h2>
        <p className="small muted">Média por dia</p>
        <DailyChart days={view.daily} />
      </section>

      <section className="profile-section">
        <h2>Por jogo</h2>
        <p className="small muted">{isOwn ? "A marca na barra é o seu recorde" : "A marca na barra é o recorde"}</p>
        <GameTable view={view} />
      </section>
    </>
  );
}

/** One row per game, one column per mode: the average as a thin bar, the record as a mark on it. */
function GameTable({ view }: { view: ProfileView }) {
  return (
    <table className="game-table">
      <colgroup>
        <col className="game-table-name" />
        {DIFFICULTIES.map((d) => (
          <col key={d.id} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th scope="col">Jogo</th>
          {DIFFICULTIES.map((d) => (
            <th key={d.id} scope="col">
              {d.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {GAMES.map((g) => {
          const combos = DIFFICULTIES.map((d) => view.byCombo[`${g.slug}.${d.id}` as ComboKey]);
          const plays = combos.reduce((sum, c) => sum + c.plays, 0);
          return (
            <tr key={g.slug} className="game-row" data-game={g.slug}>
              <th scope="row">
                <NavLink href={`/${g.slug}`} className="game-row-name">
                  <GameGlyph slug={g.slug} size={20} />
                  {g.name}
                </NavLink>
                <span className="game-row-plays small muted">
                  {plays ? plural(plays, "desafio", "desafios") : "Ainda não jogou"}
                </span>
              </th>
              {combos.map((c, i) => (
                <td key={DIFFICULTIES[i].id}>
                  <span className={`mode-bar ${c.plays ? "" : "is-empty"}`} aria-hidden>
                    {c.plays > 0 && (
                      <>
                        <i style={{ "--w": c.average / MAX_SCORE } as CSSProperties} />
                        <b style={{ "--r": c.best / MAX_SCORE } as CSSProperties} />
                      </>
                    )}
                  </span>
                  {c.plays ? (
                    <span className="mode-nums">
                      <span className="num mode-avg">{fmt1(c.average)}</span>
                      <span className="small muted">
                        recorde <span className="num">{fmt1(c.best)}</span>
                      </span>
                    </span>
                  ) : (
                    <span className="mode-nums small muted">—</span>
                  )}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function DailyChart({ days }: { days: ProfileView["daily"] }) {
  const last = days.length - 1;
  return (
    <figure className="daily-chart">
      <ol className="daily-bars">
        {days.map((d, i) => (
          <li
            key={d.key}
            className={`daily-bar ${i === last ? "is-today" : ""} ${d.average === null ? "is-empty" : ""}`}
            style={{ "--h": (d.average ?? 0) / MAX_SCORE, "--i": i } as CSSProperties}
            title={
              d.average === null
                ? `${fmtDay(d.key)}: nada jogado`
                : `${fmtDay(d.key)}: média ${fmt1(d.average)} em ${plural(d.count, "desafio", "desafios")}`
            }
          >
            <i />
          </li>
        ))}
      </ol>
      <div className="daily-y num" aria-hidden>
        <span style={{ "--y": 0 } as CSSProperties}>{MAX_SCORE}</span>
        <span style={{ "--y": 0.5 } as CSSProperties}>{MAX_SCORE / 2}</span>
        <span style={{ "--y": 1 } as CSSProperties}>0</span>
      </div>
      <div className="steps ruler daily-ruler" aria-hidden />
      <figcaption className="daily-axis num">
        <span>{fmtDay(days[0].key)}</span>
        <span>{fmtDay(days[Math.floor(last / 2)].key)}</span>
        <span>hoje</span>
      </figcaption>
    </figure>
  );
}
