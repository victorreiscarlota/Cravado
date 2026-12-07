"use client";

import { useUser } from "@clerk/nextjs";
import { CalendarDays, MapPin, Pencil } from "lucide-react";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { SignInPrompt } from "@/components/Account";
import { clearUnseenAchievements } from "@/components/AchievementNotifier";
import { RankingOptIn } from "@/components/RankingOptIn";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import { GameGlyph } from "@/components/GameGlyph";
import { BadgeChip, BadgeCollection, Medals } from "@/components/Medals";
import { NavLink } from "@/components/NavLink";
import { ProfileEditor, type ClerkUser } from "@/components/ProfileEditor";
import { achievements, prestigeBadges, showcaseBadges, type Achievement } from "@/lib/achievements";
import { AUTH_ENABLED } from "@/lib/auth";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type CloudStats, type ComboKey, type ProfileView } from "@/lib/cloud";
import { DIFFICULTIES, MAX_SCORE } from "@/lib/config";
import { fmt0, fmt1, plural } from "@/lib/format";
import { GAMES, getGame } from "@/lib/games";
import { DEFAULT_PROFILE, readProfile, tintColor, type ProfileInfo } from "@/lib/profile";
import { useStore } from "@/lib/storage";

const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const fmtDay = (key: string) => shortDate.format(new Date(`${key}T12:00:00Z`)).replace(".", "");

/** The name shown on the profile: what the player typed, else their username, else the start of their e-mail. */
const displayName = (user: ClerkUser) =>
  user.fullName?.trim() || user.username || user.primaryEmailAddress?.emailAddress.split("@")[0] || "Jogador";

interface Data {
  view: ProfileView;
  medals: Achievement[];
}

/** Stats and medals for this browser, merged with the account copy when there is one. */
function useData(cloud: CloudStats | null): Data | null {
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
    return <ProfileLayout data={data} info={DEFAULT_PROFILE} hero={<DeviceHero badges={badges} />} signIn={isLoaded} />;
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
              <button type="button" className="icon-button profile-edit" onClick={() => setEditing(true)}>
                <Pencil size={16} strokeWidth={1.5} aria-hidden />
                Editar perfil
              </button>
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

/** City, favourite game and how long they have had the account, on one quiet line. */
function ProfileMeta({ info, since }: { info: ProfileInfo; since?: Date | null }) {
  const favorite = info.favorite ? getGame(info.favorite) : null;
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
      {since && (
        <span className="meta-item">
          <CalendarDays size={16} strokeWidth={1.5} aria-hidden />
          Desde {monthYear.format(since)}
        </span>
      )}
    </>
  );
}

/** Cover, photo, name with the badge collection, bio and the meta line. */
function ProfileHero({
  info,
  avatar,
  name,
  badges = [],
  meta,
  action,
}: {
  info: ProfileInfo;
  /** Left out on the signed-out page, where there is no one to picture yet. */
  avatar?: ReactNode;
  name: string;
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
          {action}
        </div>
      )}
      <div className="profile-text">
        <div className="profile-name-row">
          <h1 className="display">{name}</h1>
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

function ProfileLayout({
  data,
  info,
  hero,
  signIn,
  ranking,
}: {
  data: Data | null;
  info: ProfileInfo;
  hero: ReactNode;
  signIn?: boolean;
  /** The switch to appear in the ranking, for a signed-in player. */
  ranking?: ReactNode;
}) {
  return (
    <div className="profile" style={{ "--pf": tintColor(info.tint, info.banner) } as CSSProperties}>
      {hero}
      {ranking && <section className="profile-ranking">{ranking}</section>}

      {signIn && (
        <aside className="profile-cta">
          <p>Entre para ver seus resultados em qualquer aparelho</p>
          <SignInPrompt />
        </aside>
      )}

      {data && data.view.plays === 0 ? (
        <>
          <section className="profile-empty">
            <p>Nada por aqui ainda</p>
            <NavLink href="/" className="btn">
              Jogar
            </NavLink>
          </section>
          <MedalSection medals={data.medals} />
        </>
      ) : (
        data && <Stats view={data.view} medals={data.medals} />
      )}
    </div>
  );
}

function MedalSection({ medals }: { medals: Achievement[] }) {
  const earned = medals.filter((m) => m.earned).length;
  const rareCollection = prestigeBadges(medals);
  return (
    <>
      <section className="profile-section">
        <h2>Coleção de insígnias</h2>
        <p className="small muted">Medalhas raras, épicas e lendárias desbloqueadas por grandes marcas</p>
        <BadgeCollection badges={rareCollection} />
      </section>
      <section className="profile-section">
        <h2>Conquistas</h2>
        <p className="small muted">
          <span className="num">{earned}</span> de <span className="num">{medals.length}</span>
        </p>
        <Medals medals={medals} />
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

function Stats({ view, medals }: { view: ProfileView; medals: Achievement[] }) {
  return (
    <>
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

      <MedalSection medals={medals} />

      <section className="profile-section">
        <h2>Últimos 30 dias</h2>
        <p className="small muted">Média por dia</p>
        <DailyChart days={view.daily} />
      </section>

      <section className="profile-section">
        <h2>Por jogo</h2>
        <p className="small muted">A marca na barra é o seu recorde</p>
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
