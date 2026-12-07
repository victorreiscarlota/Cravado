# Cravado — System Architecture

Cravado (`ocravado.com.br`) is a daily perception mini-game platform in Brazilian Portuguese (`pt-BR`) built on **Next.js 16 (App Router + Cache Components)**, **React 19**, **TypeScript**, **Clerk**, **Upstash Redis**, and **Vercel**. Ten mini-games unlock a shared daily challenge at midnight Brasília time (`America/Sao_Paulo`, UTC−3) across two difficulties (`facil` and `dificil`), five rounds each, scored out of `50.0`.

Every architectural choice behind this document is recorded in [MADR 4.0](https://adr.github.io/madr/) format under [`docs/decisions/`](./decisions/README.md), and the complete suite of **20 standalone architectural & UML 2.5 diagrams** lives in [`docs/diagrams/`](./diagrams/README.md).

### Quick Diagram Navigator

- **C4 & Infrastructure**: [01 System Context](./diagrams/01-c4-system-context.md) · [02 Containers](./diagrams/02-c4-containers.md) · [03 Frontend Components](./diagrams/03-c4-components-frontend.md) · [04 Backend Components](./diagrams/04-c4-components-backend.md) · [05 Deployment](./diagrams/05-deployment-infrastructure.md) · [11 Security](./diagrams/11-security-trust-boundaries.md) · [12 CI/CD](./diagrams/12-cicd-release-pipeline.md)
- **UML Structural & Data**: [06 Class Model](./diagrams/06-domain-class-model.md) · [07 ER & Storage](./diagrams/07-data-er-storage.md) · [13 Package](./diagrams/13-uml-package-diagram.md) · [14 Object Snapshot](./diagrams/14-uml-object-diagram.md) · [15 Composite Structure](./diagrams/15-uml-composite-structure.md)
- **UML Behavioral**: [16 Use Case](./diagrams/16-uml-use-case-diagram.md) · [17 Activity](./diagrams/17-uml-activity-diagrams.md) · [10 State Machines](./diagrams/10-state-machines.md)
- **UML Interaction (all 4 types)**: [08 Gameplay & Ranking Sequences](./diagrams/08-sequence-gameplay-and-sync.md) · [09 Raro Pipeline Sequences](./diagrams/09-sequence-raro-pipeline.md) · [18 Communication](./diagrams/18-uml-communication-diagram.md) · [19 Interaction Overview](./diagrams/19-uml-interaction-overview.md) · [20 Timing](./diagrams/20-uml-timing-diagram.md)

---

## 1. System Context (C4 Level 1)

Cravado operates as a serverless web application with optional external services. Core gameplay works fully offline/without secrets (local dev, CI, previews), while Clerk, Upstash Redis, Wikidata, Google AdSense, and Vercel Analytics layer on accounts, server-verified rankings, live open-ended Raro answer sets, monetization, and traffic insights.

```mermaid
flowchart TD
  Player["Player (Phone / Desktop Browser)"]

  subgraph Vercel["Vercel Platform (ocravado.com.br)"]
    App["Cravado Web Application (Next.js 16 App Router)"]
  end

  Clerk["Clerk (Auth, Profiles & Cloud Metadata)"]
  Redis["Upstash Redis (Rankings, Raro Cache/Pins, Rate Limits, HLL)"]
  Wikidata["Wikidata SPARQL Endpoint (query.wikidata.org)"]
  AdSense["Google AdSense (Responsive Display Ads)"]
  Analytics["Vercel Analytics (Cookieless Page Views)"]

  Player -->|"HTTPS (Pages, APIs, Web Audio, localStorage)"| App
  Player -.->|"Optional Sign-In / Profile Modal"| Clerk
  Player -.->|"Display Ads (prod only)"| AdSense
  Player -.->|"Page Views (prod)"| Analytics

  App -->|"auth() & getUserList() (cached)"| Clerk
  App -->|"REST API (Lua scripts, Sorted Sets, HLL, Ratelimit)"| Redis
  App -->|"Background SPARQL POST via after()"| Wikidata
```

---

## 2. Container & Runtime Architecture (C4 Level 2)

`next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`. Static shells prerender cleanly with zero clock dependencies (`lib/clock.ts` returns `null` during SSR/prerender), while dynamic server components (`/ranking`) opt into per-request rendering via `await connection()` and micro-cache Clerk lookups via `"use cache"` + `cacheLife("minutes")`.

```mermaid
flowchart LR
  subgraph Client["Browser Runtime"]
    Shell["GameShell & 10 Mini-Games (games/*.tsx)"]
    Audio["Procedural Web Audio & Haptics (lib/audio.ts)"]
    Local["localStorage Store (lib/storage.ts)"]
    Sync["Background Syncers (CloudSync, RankingSync)"]
    Nav["Header, ThemePicker, PageTransition (ViewTransition)"]
  end

  subgraph Server["Next.js 16 Server / Edge (Vercel)"]
    Proxy["proxy.ts (Conditional clerkMiddleware)"]
    Pages["App Router Pages (Static Shells + Dynamic /ranking)"]
    API["Route Handlers (app/api/** & app/ads.txt)"]
    Rules["Shared Pure Rules Engine (lib/rules/* & lib/daily.ts)"]
    ServerLibs["server-only Data Layer (lib/ranking.ts, lib/raro/source.ts)"]
  end

  subgraph External["External Services"]
    ClerkAPI["Clerk API"]
    Upstash["Upstash Redis"]
    WD["Wikidata SPARQL"]
  end

  Shell <--> Local
  Shell --> Audio
  Shell -->|"GET /api/raro/set, POST hit/miss/players"| API
  Sync -->|"POST /api/ranking/submit"| API
  Sync -->|"user.updateMetadata()"| ClerkAPI
  Nav --> Pages

  Proxy --> Pages
  Proxy --> API
  Pages --> ServerLibs
  API --> Rules
  API --> ServerLibs
  Shell -.->|"Same pure scoring code"| Rules

  ServerLibs --> Upstash
  ServerLibs -->|"after() refresh"| WD
  Pages -->|"lookupPlayers() cached"| ClerkAPI
```

### Route Inventory

| Route | Kind | Auth / Guard | Caching & Rendering | Backing Store |
| --- | --- | --- | --- | --- |
| `/` | Page | Public | Prerendered shell + client `TodayPanel`/`GameBoard` | `localStorage`, `GET /api/players` |
| `/tom`, `/cor`, `/angulo`, `/quantos`, `/ritmo`, `/tempo`, `/centro`, `/medida`, `/chegada`, `/raro` | Page (×10) | Public | Prerendered shell (`GamePage` + client `GameShell`) | `localStorage` (+ `/api/raro/*` for Raro) |
| `/ranking` | Page | Public (opt-in toggle needs Clerk) | `<Suspense>` + `await connection()`; `lookupPlayers` uses `"use cache"` (`cacheLife("minutes")`) | Upstash Redis (`rk:*`) + Clerk |
| `/perfil` | Page (`noindex`) | Public (enhanced with Clerk) | Prerendered shell + client `Profile` merge | `localStorage` + Clerk `unsafeMetadata` |
| `/sobre`, `/privacidade`, `/not-found` | Page | Public | Static prerender | None |
| `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/icon.svg`, `/ads.txt` | Metadata / Route | Public | Static / env-driven | `lib/config.ts`, `lib/games.ts` |
| `GET /api/players` | Route Handler | Public | `public, s-maxage=60, stale-while-revalidate=300` | Redis HyperLogLog `pl:day:{day}` |
| `POST /api/players` | Route Handler | Public; IP-hash RL `10/1m` (`pl:rl`) | Dynamic (`204`) | Redis HyperLogLog `pl:day:{day}` (3d TTL) |
| `GET / POST /api/ranking/me` | Route Handler | Clerk `auth()` (`401`); `503` if unconfigured | Dynamic | Redis Set `rk:optin` |
| `POST /api/ranking/submit` | Route Handler | Clerk `auth()` (`401`); userId RL `30/1m` (`rk:rl`) | Dynamic (`200`/`400`/`410`/`503`) | Deterministic `scoreDaily()` + Redis Lua `RECORD` |
| `GET /api/raro/set` | Route Handler | Public; today or yesterday only (`400`) | `public, max-age=600, s-maxage=86400` | In-memory `Map` → Redis `raro:pin/v/set` → bundled + `after()` Wikidata |
| `POST /api/raro/hit` | Route Handler | Public; IP-hash RL `40/1m` (`raro:rl:hit`) | Dynamic (`204`); validates id against today's `daySet` | Redis Sorted Sets `raro:hit:{q}` & `raro:hit:{q}:{day}` |
| `POST /api/raro/miss` | Route Handler | Public; IP-hash RL `40/1m` (`raro:rl`) | Dynamic (`204`); rejects known answers | Redis Sorted Set `raro:miss:{q}` (trimmed to top 1000) |

---

## 3. Game Engine & Shared Rules Layer

All ten games share a single lifecycle host (`components/GameShell.tsx`) and an isomorphic rules contract (`lib/rules/types.ts`). Because `lib/rules/*` and `lib/daily.ts` are pure, dependency-free TypeScript modules, the **browser** and the **ranking server** execute the exact same target generation and scoring math.

### Session Lifecycle (`GameShell<T, A>`)

```mermaid
stateDiagram-v2
  [*] --> Intro: Load game page & read localStorage
  Intro --> Playing: Start Daily (dailyRng) or Practice (mulberry32)
  note right of Playing
    Optional prefetch() warms Raro
    sets for all 5 targets at start
  end note
  Playing --> RoundFeedback: onSubmit(score, answer)
  note right of RoundFeedback
    Daily saves rounds + answers
    to localStorage immediately
    (prevents reload re-rolling)
  end note
  RoundFeedback --> Playing: onNext() when round < 5
  RoundFeedback --> ResultPanel: onNext() after round 5
  note right of ResultPanel
    Marks daily done, calls markPlayed(),
    triggers CloudSync & RankingSync,
    renders ShareButton + Result AdSlot
  end note
  ResultPanel --> Intro: Switch difficulty or start practice
```

### Deterministic Daily Seeding (`lib/daily.ts`)

1. The current date in `America/Sao_Paulo` (`YYYY-MM-DD`) is formatted via `dateKey()` (puzzle `#1` = `LAUNCH_DATE` `"2026-11-30"`).
2. `dailyRng(slug, difficulty, day)` hashes `"cravado/${slug}/${difficulty}/${day}"` through `hash32()` (32-bit Murmur3-style avalanche mixer) to seed `mulberry32()`, a fast deterministic PRNG.
3. `makeDailyTargets(slug, difficulty, day)` calls `rules.makeTarget(rng, difficulty, i, day)` for `i = 0..4`.
4. Reloading a page cannot re-roll a daily run because `GameShell` persists `rounds` and `answers` to `localStorage` (`cravado:v2`) on every single round submission and resumes from the saved index.

### Scoring Curve & Mini-Game Catalog

Nine perception games use a smooth inverse-quadratic scoring function (`closeness(error, half, grace)` in `lib/format.ts`):

$$\text{score} = \operatorname{round}_1\!\left(\frac{10}{1 + \left(\frac{\max(0, |e| - g)}{h}\right)^2}\right)$$

where $g$ is a small perceptual grace zone (perfect `10.0` within human/input threshold) and $h$ is the half-score error (`5.0` points). Raro uses rarity depth mapped linearly from `1.0` (most common) to `10.0` (rarest).

| Slug | Perception Domain | Input / Modality | Error Metric | Grace ($g$) | Half-Score ($h$) (Fácil / Difícil) | Rules Module |
| --- | --- | --- | --- | --- | --- | --- |
| `tom` | Pitch memory | Web Audio 5-partial synth + drag pad / arrows | Cents (`1200 log2(f1/f2)`) | `10 c` | `160 c` / `170 c` | `lib/rules/tom.ts` |
| `cor` | Color memory | HSL sliders with live CSS gradients | CIEDE2000 ($\Delta E_{00}$) | `1 ΔE` | `14 ΔE` / `16 ΔE` | `lib/rules/cor.ts` |
| `angulo` | Angular memory | Interactive SVG dial (pointer capture / arrows) | Shortest angular diff | `1°` | `10°` / `11°` | `lib/rules/angulo.ts` |
| `quantos` | Numerosity estimation | Flashed SVG dot field + log slider / numeric input | Log ratio `ln(n / target)` | `0.03` | `0.30` / `0.38` | `lib/rules/quantos.ts` |
| `ritmo` | Rhythm reproduction | Web Audio marimba + tap pad / Space (`perf.now`) | Mean timing error (shape / absolute ms) | `15 ms` | `110 ms` / `110 ms` | `lib/rules/ritmo.ts` |
| `tempo` | Duration reproduction | Tone or empty interval + hold pad (`timeStamp`) | Percentage error `(a/t - 1) * 100` | `2%` | `18%` / `21%` | `lib/rules/tempo.ts` |
| `centro` | Circle center estimation | Interactive SVG plane + detented audio ticks | `% of radius` | `1.5 u` (`% of r`) | `12%` / `28%` | `lib/rules/centro.ts` |
| `medida` | Length reproduction | Interactive SVG plane (rotated in Difícil) | Log `%` error `ln(a/t) * 100` | `max(1.5%, 2/len%)` | `10%` / `15%` | `lib/rules/medida.ts` |
| `chegada` | Occluded motion timing | Imperative `rAF` SVG ball + noise roll audio | `% of max(hiddenMs, 1000)` | `3%` | `18%` / `16%` | `lib/rules/chegada.ts` |
| `raro` | Semantic rarity recall | Combobox + live suggestions + ocean depth chart | Rarity depth (`0..1` → `1.0..10.0`) | N/A | Linear `1 + 9 * depth` | `lib/rules/raro.ts` |

---

## 4. Server-Verified Ranking & Anti-Cheat Flow

The browser never submits scores to the leaderboard—only raw round `answers`. The server deterministically reconstructs the day's targets, parses and validates every answer, recomputes the score in tenths (`0–500`), and atomically records the result in Upstash Redis via a single Lua script (`RECORD` in `lib/ranking.ts`).

```mermaid
sequenceDiagram
  autonumber
  actor User as Signed-in Player
  participant Shell as GameShell (Browser)
  participant LS as localStorage (cravado:v2)
  participant RSync as RankingSync (Browser)
  participant API as POST /api/ranking/submit
  participant Clerk as Clerk Auth
  participant Rules as scoreDaily() + daySet()
  participant Redis as Upstash Redis (Lua RECORD)

  User->>Shell: Complete round 5 of daily challenge
  Shell->>LS: Save rounds, answers, done=true, sent=false
  LS-->>RSync: useStore() notifies unsent finished daily
  RSync->>API: POST { slug, difficulty, day, answers }
  API->>Clerk: auth() -> userId
  API->>Redis: Ratelimit slidingWindow(30, 1m) on rk:rl:{userId}
  API->>API: Verify day is today or within 1h midnight grace (410 else)
  API->>Rules: scoreDaily(slug, difficulty, day, answers)
  Note over Rules: Re-seeds dailyRng (or loads pinned Raro daySet)<br/>and parses/scores all 5 answers server-side
  Rules-->>API: { total (tenths 0..500) }
  API->>Redis: EVAL RECORD (atomic Lua script)
  Note over Redis: 1. ZADD NX rk:day:{day}:{diff}:{game}<br/>2. If new: EXPIRE 45d + ZINCRBY rk:day:...:all<br/>3. HINCRBY rk:u:{user} (.n, .t) for game & all<br/>4. If n>=5 or all.n>=10: ZADD rk:avg:... t/n
  Redis-->>API: [added, storedTotal]
  API-->>RSync: 200 { added, total }
  RSync->>LS: markDailySent(slug, difficulty, day)
```

### Identity & Privacy Model on `/ranking`

- Every signed-in player automatically appears on the boards under a deterministic, non-identifying alias (`anonName(userId)` → `"Jogador 1000"`–`"Jogador 9999"` derived from `hash32("cravado/jogador/${userId}")`), with no avatar.
- Only players whose `userId` is in Redis set `rk:optin` (toggled via `RankingOptIn` → `POST /api/ranking/me`) have their Clerk profile name, photo, or favorite game glyph resolved.
- On `/ranking`, `RankingBoard` reads the top 50 entries via `readBoard()`, runs `SMISMEMBER rk:optin` in a single batch, and calls `lookupPlayers(optedInIds)`—which is wrapped in `"use cache"` (`cacheLife("minutes")`) so Clerk is never queried for anonymous players or on every page load.
- Tied scores use standard competition ranking (`1, 2, 2, 4`). If the signed-in viewer is outside the top 50, `readBoard()` appends a personal rank row using `ZSCORE` + `ZCOUNT(score + 0.0001, +inf)`.

---

## 5. Raro Dynamic Answer Pipeline

Raro combines ~100 questions across **curated lists** (`lib/raro/*.ts`) and **Wikidata SPARQL queries** (`lib/raro/wikidata.ts`) with a non-repeating deterministic schedule (`lib/raro/schedule.ts`), daily version pinning (`lib/raro/source.ts`), background refreshes via Next.js `after()`, and blended fame + player-hit rarity (`lib/raro/rarity.ts`).

### Deterministic Non-Repeating Schedule (`lib/raro/schedule.ts`)

Starting `SCHEDULE_FROM = "2026-12-07"`, `makeSchedule()` plans days sequentially from `CATEGORIES`:
- **10 distinct questions/day**: alternating into 5 `facil` and 5 `dificil` slots.
- **Cycle fairness**: sorts open categories (`since <= date <= until`) by `(timesAsked, hash32("raro/${id}/${times}"), id)` so no question repeats before every other question has had a turn, and every cycle shuffles differently.
- **Rest & family exclusion**: enforces a rest window of `floor(open / 20)` days (~half a cycle) and prevents two questions of the same `family` (e.g., two `"Um país de …"` prompts) from sharing a day.
- **Immutability**: questions are never deleted or renamed—retiring uses `until`, adding uses `since`, and days before `2026-12-07` preserve `LEGACY_SHELVES` + `legacyData()` so historical scoring never drifts.

### Pinning, Multi-Tier Caching & Background Wikidata Refresh

```mermaid
sequenceDiagram
  autonumber
  participant Browser as Raro Client (games/raro.tsx)
  participant Edge as Vercel CDN (s-maxage=86400)
  participant Route as GET /api/raro/set
  participant Mem as Instance Map Cache (days / versions)
  participant Redis as Upstash Redis
  participant WD as Wikidata SPARQL

  Browser->>Edge: GET /api/raro/set?d=YYYY-MM-DD&c=lua
  alt Edge Cache HIT
    Edge-->>Browser: 200 RaroSetData (pinned for the day)
  else Edge Cache MISS
    Edge->>Route: Forward request (validate today or yesterday)
    Route->>Mem: Check days.get("day/q")
    alt In-memory HIT
      Mem-->>Route: RaroSetData
    else In-memory MISS
      Route->>Redis: GET raro:pin:{day}:{q}
      alt Pin missing (first request of the day)
        Route->>Redis: currentVersion(q) -> raro:v:{q} (seed bundled if absent)
        Route->>Redis: earlierHits(q, day) -> ZRANGE raro:hit:{q} minus raro:hit:{q}:{day}
        Route->>Redis: SET raro:pin:{day}:{q} {v, hits} NX EX 259200
        Note over Route: NX guarantees concurrent first requests<br/>converge on the exact same pin
        Route->>Route: Schedule after(() => freshen(day, q, stale))
      end
      Route->>Redis: loadVersion(q, pin.v) -> raro:set:{q}:{v}
      Route->>Route: dayRows(version, pin.hits) -> compute 1.0..10.0 points
      Route-->>Edge: 200 RaroSetData (Cache-Control: max-age=600, s-maxage=86400)
      Edge-->>Browser: 200 RaroSetData
    end
  end

  par Non-blocking post-response work (Next.js after(), 45s budget)
    Route->>Redis: SET raro:lock:{q} 1 NX EX 300
    Route->>WD: POST SPARQL query (User-Agent: Cravado)
    WD-->>Route: JSON bindings (labels, aliases, sitelinks/pop)
    Route->>Route: cleanEntries() + guard >= 15 & >= 50% previous size
    Route->>Redis: SET raro:set:{q}:w{ts} + SET raro:v:{q} + EXPIRE old 3d
    Route->>Redis: SET raro:warm:{day} 1 NX EX 3600 -> refresh tomorrow's stale Wikidata qs
  end
```

### Blended Rarity Scoring (`lib/raro/rarity.ts`)

1. **Prior fame (`prior`)**: For Wikidata sets, log-scaled popularity (`sitelinks` count across Wikipedia editions, or population for places) mapped to `0..1` via `1 - log1p(pop) / log1p(maxPop)` (capped at top `FAMOUS = 5` entries). For curated lists, linear rank order.
2. **Player frequency (`empirical`)**: Counts from `raro:hit:{q}` minus `raro:hit:{q}:{day}` (earlier days only, frozen into `raro:pin:{day}:{q}` so points never shift mid-day).
3. **Smooth blend**: With total earlier hits $H$, weight $w = \frac{H}{H + 300}$ (`HITS_HALF = 300`). Depth blends $(1 - w) \cdot \text{prior} + w \cdot \text{empirical}$, then stretches across `[0, 1]` and maps to tenths `10..100` (`1.0` to `10.0` points).

### Answer Matching & Non-Spoiling Suggestions (`lib/rules/raro.ts`)

- **Matching pipeline** (`findAnswer`): exact normalized/squeezed spelling (accents, case, hyphens, spaces stripped; articles, Roman/ordinal numbers, `LEADS` prefixes like `"rio de"`, `"clube do"`, and trailing `"s"` stripped) → unambiguous whole-word subset match (`byWords`, disabled on legacy sets, rejects generic words matching `> max(5, 2%)` entries) → unique Damerau-Levenshtein typo tolerance (`1` edit for `>= 5` chars, `2` edits for `>= 9` chars).
- **Post-submit suggestions** (`suggest`, after an unrecognized submit, `>= 3` letters): offers up to 4 close answers ("Você quis dizer") for ambiguous whole-word matches, strong prefixes, and close typos—never while typing (preventing fishing) and never ordered by rarity, so points aren't leaked.
- **Feedback loops**: recognized hits fire `POST /api/raro/hit` (validated against today's `daySet`); unrecognized inputs fire `POST /api/raro/miss` into `raro:miss:{q}` for periodic review via `node scripts/raro-misses.mjs`.

---

## 6. Data Model & Storage Topology

Cravado intentionally avoids a traditional relational database. State is split across three lightweight persistence layers matched to latency, privacy, and cost requirements:

```mermaid
erDiagram
  LOCAL_STORAGE ||--o{ DAILY_RUN : "daily[game][diff][day]"
  LOCAL_STORAGE ||--o{ PRACTICE_STATS : "practice[game][diff]"
  LOCAL_STORAGE ||--|| PREFS : "prefs / theme / sound / anon"

  CLERK_USER ||--o| CLOUD_STATS : "unsafeMetadata.cravado (v1)"
  CLERK_USER ||--o| USER_PROFILE : "unsafeMetadata.perfil"

  REDIS ||--o{ RK_DAY_BOARD : "rk:day:{day}:{diff}:{board}"
  REDIS ||--o{ RK_AVG_BOARD : "rk:avg:{diff}:{board}"
  REDIS ||--o{ RK_USER_STATS : "rk:u:{userId}"
  REDIS ||--|| RK_OPTIN : "rk:optin"
  REDIS ||--o{ RARO_VERSION : "raro:v:{q} & raro:set:{q}:{id}"
  REDIS ||--o{ RARO_PIN : "raro:pin:{day}:{q}"
  REDIS ||--o{ RARO_HITS : "raro:hit:{q} & raro:hit:{q}:{day}"
  REDIS ||--o{ RARO_MISSES : "raro:miss:{q}"
  REDIS ||--o{ PLAYERS_HLL : "pl:day:{day}"

  DAILY_RUN {
    number[] rounds "0..10 scores"
    boolean done "true after 5 rounds"
    unknown[] answers "raw answers for server re-scoring"
    boolean sent "synced to /api/ranking/submit"
  }

  CLOUD_STATS {
    number v "schema version (1)"
    object totals "per-combo {n, sum, best, last}"
    object recent "60-day compact day:tenths strings"
    number bestStreak "max daily streak"
    boolean ace "earned perfect 10.0"
  }

  RK_USER_STATS {
    int diff_game_n "count of dailies for avg"
    int diff_game_t "sum of tenths for avg"
    int diff_all_n "overall daily count"
    int diff_all_t "overall sum of tenths"
  }
```

### Complete Upstash Redis Key Catalog

| Key Pattern | Redis Type | TTL | Purpose | Module |
| --- | --- | --- | --- | --- |
| `rk:day:{day}:{diff}:{game}` | Sorted Set (`userId → tenths`) | 45 days | Daily per-game leaderboard (`0–500`) | `lib/ranking.ts` |
| `rk:day:{day}:{diff}:all` | Sorted Set (`userId → sum tenths`) | 45 days | Daily combined leaderboard across games | `lib/ranking.ts` |
| `rk:avg:{diff}:{game}` | Sorted Set (`userId → avg tenths`) | None | All-time game average (once `n >= 5`) | `lib/ranking.ts` |
| `rk:avg:{diff}:all` | Sorted Set (`userId → avg tenths`) | None | All-time overall average (once `n >= 10`) | `lib/ranking.ts` |
| `rk:u:{userId}` | Hash (`{diff}.{board}.{n\|t}`) | None | Running counts & sums backing averages | `lib/ranking.ts` |
| `rk:optin` | Set (`userId`) | None | Players who opted into showing profile name/photo | `lib/ranking.ts` |
| `raro:v:{q}` | String (JSON `Meta`) | None | Pointer to latest version (`id`, `fetched`, `at`, `size`, `tried`) | `lib/raro/source.ts` |
| `raro:set:{q}:{id}` | String (JSON `Version`) | None (3d once superseded) | Full cleaned answer set for a version (`b…` or `w…`) | `lib/raro/source.ts` |
| `raro:pin:{day}:{q}` | String (JSON `Pin`) | 3 days | Frozen `{ v, hits }` pinned on first request of `day` | `lib/raro/source.ts` |
| `raro:hit:{q}` | Sorted Set (`answerId → count`) | None | Cumulative answer frequency across all days | `lib/raro/source.ts` |
| `raro:hit:{q}:{day}` | Sorted Set (`answerId → count`) | 3 days | Same-day hits subtracted so day points stay static | `lib/raro/source.ts` |
| `raro:lock:{q}` | String (`1`) | 5 min | Distributed lock preventing concurrent Wikidata fetches | `lib/raro/source.ts` |
| `raro:warm:{day}` | String (`1`) | 1 hour | Rate-gates next-day Wikidata warm-up per day | `lib/raro/source.ts` |
| `raro:miss:{q}` | Sorted Set (`text → count`) | None (trimmed to top 1000) | Unrecognized player inputs for curation | `lib/raro/misses.ts` |
| `pl:day:{day}` | HyperLogLog (`anonUuid`) | 3 days | Privacy-preserving daily unique player estimate | `app/api/players/route.ts` |
| `rk:rl:*`, `pl:rl:*`, `raro:rl:*`, `raro:rl:hit:*` | Upstash Ratelimit | 1 min sliding | Per-user (`rk:rl`) or per-SHA256-IP abuse protection | `app/api/**` |

### Browser Storage Keys (`localStorage` & `sessionStorage`)

| Key | Storage | Purpose |
| --- | --- | --- |
| `cravado:v2` | `localStorage` | Full daily runs (rounds, raw answers, sent flags), practice counters/bests, prefs (`difficulty`, `lastGame`) |
| `cravado:theme` | `localStorage` | Selected theme ID (`claro`, `escuro`, and 16 additional palettes) |
| `cravado:sound` | `localStorage` | Audio mute preference (`"muted"`) |
| `cravado:anon` | `localStorage` | Random browser UUID sent to HyperLogLog (`POST /api/players`) |
| `cravado:played` | `localStorage` | Last Brasília `dateKey` already reported to `/api/players` |
| `cravado:intro` | `sessionStorage` | Marks first-visit CSS preloader as seen (`data-intro="seen"`) |

---

## 7. Progressive Enhancement & Environment Degradation Matrix

Every external integration degrades gracefully when its environment variables are absent, allowing CI and local development to run with **zero secrets**.

| Capability | Local Dev (no `.env.local`) | GitHub Actions CI | Vercel Preview | Production (`ocravado.com.br`) |
| --- | --- | --- | --- | --- |
| All 10 games & daily seeding | Full (`localStorage`) | Full (`localStorage`) | Full | Full |
| Raro answers | Bundled lists + `snapshot.json` (no Wikidata fetch) | Bundled lists + `snapshot.json` (no Wikidata fetch) | Redis + Wikidata if KV set, else bundled | Upstash Redis pinned + weekly Wikidata via `after()` |
| Clerk accounts & CloudSync | Off (`AUTH_ENABLED=false`) | Off | On (dev/preview keys) | On (live Clerk keys) |
| Ranking & `RankingSync` | API returns `503`; `/ranking` shows notice | API returns `503`; E2E ranking spec skips cleanly | Live if Clerk + Redis set | Full server-verified ranking |
| Players counter (`TodayPanel`) | Simulated curve (`simulatedPlaying()`) | Real path (0 → hidden) | Simulated curve (`NEXT_PUBLIC_VERCEL_ENV=preview`) | Real HyperLogLog only (shown when `>= 10`; never fake) |
| Google AdSense | Dashed `.ad-placeholder` boxes | Disabled (no script) | Disabled unless env set | Live responsive display units + `/ads.txt` |

---

## 8. UI, Accessibility, Theming & Motion Architecture

- **18 CSS Custom Property Themes (`app/globals.css`, `lib/config.ts`)**: `THEME_SCRIPT` runs inline before first paint to set `html[data-theme]`, `meta[name="theme-color"]`, and `data-intro="seen"` without flash of unstyled content (FOUC). Switching themes uses `document.startViewTransition` + `flushSync` with a circular clip-path reveal from the clicked button coordinates (`--reveal-x/y/r`).
- **Directional View Transitions (`components/NavLink.tsx`, `components/PageTransition.tsx`)**: Computes route direction (`"nav-forward"` / `"nav-back"`) along a canonical `ORDER` array and wraps pages in React's `<ViewTransition>`.
- **Zero-Asset Procedural Audio (`lib/audio.ts`)**: Pure Web Audio API synthesis (5-partial additive voice with vibrato + algorithmic impulse-response reverb, marimba plucks, filtered noise rolling ball, ocean plop/sink, score-mapped chimes) plus `navigator.vibrate()` haptics (`lib/haptics.ts`)—zero MP3/WAV network assets.
- **320 px × 300% Text Accessibility Contract**: Layout uses `rem`/`em` breakpoints, `minmax(0, 1fr)` grid tracks, `auto-fill` responsive wrapping, and `min(Xrem, Yvw)` caps on display headings so **every route** renders with `scrollWidth <= 320` from `100%` up to `300%` browser text scaling (guarded by Playwright in `tests/e2e/pages.spec.ts`).
- **AdSense Policy Compliance (`components/AdSlot.tsx`)**: Three slots (`home`, `result`, `game`) placed away from interactive controls; ads are never hidden via CSS and collapse naturally when unfilled.

---

## 9. Quality Assurance, Security & Release Pipeline

```mermaid
flowchart LR
  Feature["Branch off develop (feat/*, fix/*, chore/*)"] --> PRDev["Pull Request -> develop"]

  subgraph CI["GitHub Actions CI (.github/workflows/ci.yml)"]
    Check["Job 1: check\n(eslint, next typegen, tsc --noEmit,\nVitest + 85%/75% coverage thresholds)"]
    E2E["Job 2: e2e\n(pnpm build -> next start :3100\nPlaywright Chrome: phone + desktop)"]
    Check --> E2E
  end

  PRDev --> CI
  PRDev --> Preview["Vercel Private Preview Deploy"]
  CI -->|"All green + squash merge"| Develop["develop branch"]
  Develop -->|"Release PR (develop -> master)"| ReleaseGate["Release Gate Workflow\n(only develop or hotfix/*)"]
  ReleaseGate -->|"All green + merge commit"| Master["master branch"]
  Master --> Prod["Vercel Production\n(ocravado.com.br)"]
```

### Security & Abuse Controls
- **Zero-Trust Scoring**: Client scores are ignored; `POST /api/ranking/submit` recomputes scores deterministically server-side and rejects stale dates outside a 1-hour post-midnight Brasília grace window (`410`).
- **Privacy-Preserving Rate Limiting**: Anonymous endpoints (`/api/players`, `/api/raro/hit`, `/api/raro/miss`) rate-limit on a 24-hex-char SHA-256 hash of `x-forwarded-for` (`lib/sender.ts`) rather than storing raw IP addresses.
- **Server-Only Isolation**: `lib/ranking.ts` and `lib/raro/source.ts` import `"server-only"`, preventing Redis credentials, Lua scripts, and the 385 KB `lib/raro/snapshot.json` fallback from ever entering client bundles.
- **Supply-Chain & Build Gating**: `pnpm build` runs `vitest run` before `next build`; CI verifies `pnpm install --frozen-lockfile` and enforces Vitest coverage thresholds (`85%` lines/functions/statements, `75%` branches).

---

## 10. Architectural Decision Records (MADR 4.0)

All major architectural decisions are documented in [`docs/decisions/`](./decisions/README.md):

- [ADR-0001: Use MADR 4.0 for Architectural Decision Records](./decisions/0001-use-madr-for-architectural-decisions.md)
- [ADR-0002: Next.js 16 App Router with Cache Components and Request Proxy](./decisions/0002-nextjs-app-router-and-cache-components.md)
- [ADR-0003: Deterministic Date-Seeded Daily Challenges Without a Challenge Database](./decisions/0003-deterministic-date-seeded-daily-challenges.md)
- [ADR-0004: Client-First `localStorage` Persistence with Optional Clerk Metadata Cloud Sync](./decisions/0004-client-first-storage-and-optional-clerk-cloud-sync.md)
- [ADR-0005: Server-Verified Ranking with Atomic Upstash Redis Lua Scripts](./decisions/0005-server-verified-ranking-with-upstash-redis-lua.md)
- [ADR-0006: Anonymous-by-Default Ranking with Opt-In Profile Identity](./decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md)
- [ADR-0007: Raro Non-Repeating Schedule, Wikidata Daily Pinning, and Blended Rarity](./decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md)
- [ADR-0008: Zero-Asset Procedural Web Audio and Interactive SVG/Canvas Rendering](./decisions/0008-zero-asset-procedural-audio-and-svg-game-rendering.md)
- [ADR-0009: Progressive Enhancement and Zero-Secrets Local/CI Execution](./decisions/0009-progressive-enhancement-and-zero-secrets-ci.md)
- [ADR-0010: Narrow-Screen (`320px`) / Large-Text (`300%`) Responsiveness and Native View Transitions](./decisions/0010-responsive-rem-accessibility-and-view-transitions.md)
- [ADR-0011: Privacy-Preserving Daily Player Counter (HyperLogLog) and Policy-Safe AdSense Placement](./decisions/0011-privacy-preserving-analytics-and-adsense-placement.md)
- [ADR-0012: Two-Branch Release Gate (`develop` → `master`) and Three-Tier Testing Pyramid](./decisions/0012-two-branch-release-gate-and-testing-pyramid.md)
