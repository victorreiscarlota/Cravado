"use client";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { Pencil } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { SignInPrompt } from "@/components/Account";
import { Avatar } from "@/components/Avatar";
import { Banner } from "@/components/Banner";
import { GameGlyph } from "@/components/GameGlyph";
import { ProfileEditor, type ClerkUser } from "@/components/ProfileEditor";
import { AUTH_ENABLED } from "@/lib/auth";
import { useToday } from "@/lib/clock";
import { mergeStats, profileView, readCloud, type ComboKey, type ProfileView } from "@/lib/cloud";
import { DIFFICULTIES, MAX_SCORE } from "@/lib/config";
import { fmt0, fmt1, plural } from "@/lib/format";
import { GAMES } from "@/lib/games";
import { DEFAULT_PROFILE, readProfile, type BannerId } from "@/lib/profile";
import { useStore } from "@/lib/storage";

const shortDate = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const fmtDay = (key: string) => shortDate.format(new Date(`${key}T12:00:00Z`)).replace(".", "");

/** The name shown on the profile: what the player typed, else their username, else the start of their e-mail. */
const displayName = (user: ClerkUser) =>
  user.fullName?.trim() || user.username || user.primaryEmailAddress?.emailAddress.split("@")[0] || "Jogador";

/** The stats page. Signed in, it combines this device with the account; signed out, it shows this device. */
export function Profile() {
  return AUTH_ENABLED ? <AccountProfile /> : <LocalProfile />;
}

function LocalProfile() {
  const store = useStore();
  const today = useToday();
  const view = today ? profileView(mergeStats(null, store, today), today) : null;
  return <ProfileLayout view={view} hero={<DeviceHero />} />;
}

function AccountProfile() {
  const { user, isLoaded } = useUser();
  const store = useStore();
  const today = useToday();
  const [editing, setEditing] = useState(false);
  const cloud = user ? readCloud(user.unsafeMetadata) : null;
  const view = today ? profileView(mergeStats(cloud, store, today), today) : null;

  if (!user) {
    return <ProfileLayout view={view} hero={<DeviceHero />} signIn={isLoaded} />;
  }

  const info = readProfile(user.unsafeMetadata);
  const name = displayName(user);
  return (
    <>
      <ProfileLayout
        view={view}
        hero={
          <ProfileHero
            banner={info.banner}
            avatar={<Avatar src={user.hasImage ? user.imageUrl : null} name={name} className="profile-avatar" />}
            name={name}
            bio={info.bio}
            meta={user.createdAt ? `Na conta desde ${monthYear.format(user.createdAt)}` : "Resultados salvos na sua conta"}
            action={
              <button type="button" className="icon-button profile-edit" onClick={() => setEditing(true)}>
                <Pencil size={16} strokeWidth={1.5} aria-hidden />
                Editar perfil
              </button>
            }
          />
        }
      />
      {editing && <ProfileEditor user={user} onClose={() => setEditing(false)} />}
    </>
  );
}

function DeviceHero() {
  return (
    <ProfileHero
      banner={DEFAULT_PROFILE.banner}
      name="Suas estatísticas"
      meta="Resultados salvos neste aparelho"
    />
  );
}

function ProfileHero({
  banner,
  avatar,
  name,
  bio,
  meta,
  action,
}: {
  banner: BannerId;
  /** Left out on the signed-out page, where there is no one to picture yet. */
  avatar?: ReactNode;
  name: string;
  bio?: string;
  meta: string;
  action?: ReactNode;
}) {
  return (
    <header className={`profile-hero ${avatar ? "" : "is-plain"}`}>
      <div className="profile-banner">
        <Banner id={banner} key={banner} />
      </div>
      {avatar && (
        <div className="profile-id">
          {avatar}
          {action}
        </div>
      )}
      <div className="profile-text">
        <h1 className="display">{name}</h1>
        {bio && <p className="profile-bio">{bio}</p>}
        <p className="profile-sub small">{meta}</p>
      </div>
    </header>
  );
}

function ProfileLayout({ view, hero, signIn }: { view: ProfileView | null; hero: ReactNode; signIn?: boolean }) {
  return (
    <div className="profile">
      {hero}

      {signIn && (
        <aside className="profile-cta">
          <p>
            Entre para guardar seus resultados na sua conta e ver as mesmas estatísticas no celular e no computador.
            O que você já jogou aqui vai junto.
          </p>
          <SignInPrompt />
        </aside>
      )}

      {view && view.plays === 0 ? (
        <section className="profile-empty">
          <p>Nenhum desafio terminado ainda. Jogue um e os números aparecem aqui.</p>
          <Link href="/" className="btn">
            Ver os jogos de hoje
          </Link>
        </section>
      ) : (
        view && <Stats view={view} />
      )}
    </div>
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

function Stats({ view }: { view: ProfileView }) {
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

      <section className="profile-section">
        <h2>Últimos 30 dias</h2>
        <p className="small muted">Média dos desafios terminados em cada dia, de 0 a {MAX_SCORE}</p>
        <DailyChart days={view.daily} />
      </section>

      <section className="profile-section">
        <h2>Por jogo</h2>
        <p className="small muted">Média de pontos em cada modo, e a marca na barra é o seu recorde</p>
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
                <Link href={`/${g.slug}`} className="game-row-name">
                  <GameGlyph slug={g.slug} size={20} />
                  {g.name}
                </Link>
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
