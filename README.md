# Cravado

Daily perception mini-games in Brazilian Portuguese. Ten games, each with an easy and a hard mode, five rounds each, scored out of 50. A new challenge unlocks every day at midnight Brasília time. Everyone gets the same one, so results can be shared and compared.

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.gif" width="560" alt="A sketch of Cravado drawn with bars, dots and tiles: the wordmark builds on a ruler and its dot lands like a dart, on the home page the cursor passes over today's game cards, each lifting and playing its little picture, a round of Raro lets a weight down to the answer's depth, then the last round of Tempo is held and let go, and the day's result fills its five rulers"></a>
</p>
<p align="center"><sub>A sketch of the site, not a recording: the preloader, the home page, a round of Raro, the last round of Tempo and the day's result · <a href="docs/demo.mp4">ver em vídeo</a> · <a href="https://ocravado.com.br">ocravado.com.br</a></sub></p>

| Game | What you do |
| --- | --- |
| **Tom** (`/tom`) | Hear a tone, then find the same pitch by ear. Scored in cents. |
| **Cor** (`/cor`) | See a color for a few seconds, rebuild it with hue, saturation and light. Scored by CIEDE2000 color difference. |
| **Ângulo** (`/angulo`) | A pointer flashes on a small dial. Point the big one the same way. Scored in degrees. |
| **Quantos** (`/quantos`) | Dots flash for a moment. Estimate how many. Scored by ratio error. |
| **Ritmo** (`/ritmo`) | Hear a short rhythm, then tap it back. Easy scores its shape; hard also its tempo. |
| **Tempo** (`/tempo`) | Hear how long a sound (or the silence between two beats) lasts, then hold for as long. Scored by % error. |
| **Centro** (`/centro`) | See an arc, mark the center of its circle. Scored by the miss relative to the radius. |
| **Medida** (`/medida`) | See a line, draw one as long (on hard, in another direction). Scored by % error. |
| **Chegada** (`/chegada`) | A ball rolls behind a cover. Tap when it reaches the line. Scored relative to the time it was hidden. |
| **Raro** (`/raro`) | Name something for a prompt (a Brazilian club, a moon, an opera…). The rarer the answer, the more it's worth (1 to 10); only real answers count, and close misses offer "Você quis dizer" suggestions after submit. |

## Architecture, Diagrams & Decisions (MADR 4.0)

Full system architecture documentation lives in [`docs/architecture.md`](docs/architecture.md), supported by **20 dedicated architectural & UML 2.5 diagram documents** in [`docs/diagrams/`](docs/diagrams/README.md) and **12 [MADR 4.0](https://adr.github.io/madr/) Architectural Decision Records** in [`docs/decisions/`](docs/decisions/README.md).

```mermaid
flowchart LR
  Player["Player Browser\n(10 Games, Web Audio,\nlocalStorage, ViewTransitions)"]
  Next["Cravado (Next.js 16 on Vercel)\nPrerendered Shells + /ranking RSC\n+ Isomorphic Rules + API Routes"]
  Clerk["Clerk\n(Optional Auth &\nCloud Metadata)"]
  Redis["Upstash Redis\n(Lua Rankings, Raro Pins,\nHyperLogLog, Rate Limits)"]
  Wikidata["Wikidata SPARQL\n(Background after()\nRaro Refresh)"]

  Player -->|"HTTPS"| Next
  Player -.->|"Optional Sign-In"| Clerk
  Next -->|"auth() & cached profiles"| Clerk
  Next -->|"Atomic Lua, ZSET, HLL"| Redis
  Next -->|"Weekly SPARQL refresh"| Wikidata
```

### Architectural & UML 2.5 Diagrams ([`docs/diagrams/`](docs/diagrams/README.md))

- **C4 & Infrastructure**: [01 System Context](docs/diagrams/01-c4-system-context.md) · [02 Containers](docs/diagrams/02-c4-containers.md) · [03 Frontend Components](docs/diagrams/03-c4-components-frontend.md) · [04 Backend Components](docs/diagrams/04-c4-components-backend.md) · [05 Deployment](docs/diagrams/05-deployment-infrastructure.md) · [11 Security](docs/diagrams/11-security-trust-boundaries.md) · [12 CI/CD](docs/diagrams/12-cicd-release-pipeline.md)
- **UML Structural & Data**: [06 Class](docs/diagrams/06-domain-class-model.md) · [07 ER & Storage](docs/diagrams/07-data-er-storage.md) · [13 Package](docs/diagrams/13-uml-package-diagram.md) · [14 Object](docs/diagrams/14-uml-object-diagram.md) · [15 Composite Structure](docs/diagrams/15-uml-composite-structure.md)
- **UML Behavioral**: [16 Use Case](docs/diagrams/16-uml-use-case-diagram.md) · [17 Activity](docs/diagrams/17-uml-activity-diagrams.md) · [10 State Machines](docs/diagrams/10-state-machines.md)
- **UML Interaction (all 4)**: [08 Gameplay & Ranking Sequences](docs/diagrams/08-sequence-gameplay-and-sync.md) · [09 Raro Pipeline Sequences](docs/diagrams/09-sequence-raro-pipeline.md) · [18 Communication](docs/diagrams/18-uml-communication-diagram.md) · [19 Interaction Overview](docs/diagrams/19-uml-interaction-overview.md) · [20 Timing](docs/diagrams/20-uml-timing-diagram.md)

### Architectural Decision Records ([`docs/decisions/`](docs/decisions/README.md) · [`adr-template.md`](docs/decisions/adr-template.md))

- [ADR-0001](docs/decisions/0001-use-madr-for-architectural-decisions.md) — Use MADR 4.0 for Architectural Decision Records
- [ADR-0002](docs/decisions/0002-nextjs-app-router-and-cache-components.md) — Next.js 16 App Router with Cache Components & Request Proxy
- [ADR-0003](docs/decisions/0003-deterministic-date-seeded-daily-challenges.md) — Deterministic Date-Seeded Daily Challenges
- [ADR-0004](docs/decisions/0004-client-first-storage-and-optional-clerk-cloud-sync.md) — Client-First `localStorage` & Optional Clerk Metadata Sync
- [ADR-0005](docs/decisions/0005-server-verified-ranking-with-upstash-redis-lua.md) — Server-Verified Ranking with Atomic Upstash Redis Lua Scripts
- [ADR-0006](docs/decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md) — Anonymous-by-Default Ranking with Opt-In Profile Identity
- [ADR-0007](docs/decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md) — Raro Schedule, Wikidata Daily Pinning & Blended Rarity
- [ADR-0008](docs/decisions/0008-zero-asset-procedural-audio-and-svg-game-rendering.md) — Zero-Asset Procedural Web Audio & SVG/Canvas Rendering
- [ADR-0009](docs/decisions/0009-progressive-enhancement-and-zero-secrets-ci.md) — Progressive Enhancement & Zero-Secrets Local/CI Execution
- [ADR-0010](docs/decisions/0010-responsive-rem-accessibility-and-view-transitions.md) — `320px` / `300%` Text Responsiveness & Native View Transitions
- [ADR-0011](docs/decisions/0011-privacy-preserving-analytics-and-adsense-placement.md) — HyperLogLog Player Counter & Policy-Safe AdSense Placement
- [ADR-0012](docs/decisions/0012-two-branch-release-gate-and-testing-pyramid.md) — Two-Branch Release Gate (`develop` → `master`) & Testing Pyramid

## How "new every day" works

See [ADR-0003](docs/decisions/0003-deterministic-date-seeded-daily-challenges.md) and [ADR-0004](docs/decisions/0004-client-first-storage-and-optional-clerk-cloud-sync.md) for the full design rationale.

The daily challenge needs no database and no daily deploy. `lib/daily.ts` turns today's date in `America/Sao_Paulo` into a seed (`cravado/<game>/<difficulty>/<YYYY-MM-DD>`). Each game builds its five rounds from that seed, so every player gets identical rounds and they change at midnight on their own. Puzzle numbers count from `LAUNCH_DATE` in `lib/config.ts`. The ranking relies on this too: the server rebuilds the day's rounds from the date and scores the answers itself (`lib/rules`).

Progress, streaks and records live in the visitor's `localStorage` (`lib/storage.ts`). The daily run is saved after every round, so reloading the page can't re-roll a bad round.

## Raro's questions and answers

See [ADR-0007](docs/decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md) and [`docs/architecture.md`](docs/architecture.md#5-raro-dynamic-answer-pipeline) for the full pipeline and Mermaid sequence diagram.

Raro has about a hundred questions (`lib/raro/questions.ts`). Each day asks ten of them, five in Fácil and five in Difícil, from a schedule worked out from the date (`lib/raro/schedule.ts`): the questions go round in cycles, each cycle in a new order, so none comes back until every other has been asked, none is asked two days running, and two alike ("Um país da Ásia", "Um país da Europa") never share a day. Days before 2026-12-07 keep the old random draw, so they still score the same. Never remove a question or change its id (the schedule is planned from the list): give it `until`, and give a new one `since`.

Where the answers come from is each question's `source`:

- **wikidata**: a SPARQL query (`lib/raro/wikidata.ts`), for open-ended things (cities, films, clubs, painters, dinosaurs…). The server fetches the whole set with its Portuguese names and other names, keeps it in Redis, and fetches it again once it's a week old, in the background after a reply (`lib/raro/source.ts`). Every request sends a `User-Agent` naming the site.
- **list**: a curated list in `lib/raro/*.ts`, for closed sets (countries, books of the Bible, bones) and things Wikidata models badly (colours, dishes, rhythms). Wikidata questions that used to be lists keep theirs as the fallback.

The first time a day needs a question, its answers are **pinned** for that day: everyone that day, and the ranking scoring it again, gets the same answers and points, even if a fresher version arrives at noon. The game loads a round's answers from `GET /api/raro/set?d=<day>&c=<question>`, uses them for the suggestions and to show the score, and the ranking scores with the same pinned set.

Points: the most common answer is worth 1, the rarest 10. At first that's fame: how many Wikipedia editions an answer has (population, for places), on a log scale; a list's own order for curated lists. As people play, what they actually answer (`POST /api/raro/hit`, counted per question and day, nothing about who) is blended in, from earlier days only, so a day's points never move while it's played. The formula is in `lib/raro/rarity.ts`.

Without Redis (local development, CI, previews without it) the bundled answers stand in: the curated lists and `lib/raro/snapshot.json`, the most famous answers to each Wikidata question. Tests never reach Wikidata. To check every query against the live endpoint and refresh the snapshot: `node scripts/raro-snapshot.mjs` (`--check` only prints the sizes). Answers players typed that weren't recognised: `node scripts/raro-misses.mjs`.

## Run it

```bash
pnpm install
pnpm dev           # http://localhost:3000
pnpm build         # production build (runs the unit tests first)
```

The demo above is a small animated sketch, `docs/demo/scene.html` (open it in a browser to watch it live). To regenerate `docs/demo.gif` and `docs/demo.mp4` after changing it: `node docs/demo/render.mjs`. It needs ffmpeg on PATH and Google Chrome (driven by Playwright); no server.

## Adding a game

1. Add its slug to `GameSlug` and its metadata to `GAMES` in `lib/games.ts`, and its color in `app/globals.css`: a `--<slug>` in every theme and a `[data-game="<slug>"]` line.
2. Write its rules in `lib/rules/<slug>.ts` (`makeTarget`, `score`, `parse`) and register them in `RULES` in `lib/rules/index.ts`. The game in the browser and the ranking's server both score with them.
3. Create `games/<slug>.tsx` exporting a `GameImpl` (the rules' `makeTarget` plus a `Round` component that calls `onSubmit(score, answer)` and then `onNext()`).
4. Add `app/<slug>/page.tsx` (copy any existing one), a glyph in `components/GameGlyph.tsx`, its card art in `components/GamePreview.tsx`, and answers for it in `tests/support/answers.ts`.

## Monetization (Google AdSense)

See [ADR-0011](docs/decisions/0011-privacy-preserving-analytics-and-adsense-placement.md) for policy and privacy rationale.

Ad slots are already placed: under the home game grid, on every results screen (each finished game, practice runs too, gets a fresh ad view), and below the game text. None sit next to the game controls, since AdSense penalizes layouts that invite accidental clicks.

1. The site runs on its own domain, `ocravado.com.br` (AdSense won't accept a `*.vercel.app` address). `NEXT_PUBLIC_SITE_URL` in Vercel should match it.
2. The contact address is `contactEmail` in `lib/site.ts`; review `/privacidade` before applying.
3. Apply at adsense.google.com with the domain. Once approved, create three **responsive display** ad units.
4. Set the env vars from `.env.example` (`NEXT_PUBLIC_ADSENSE_CLIENT` plus the three slot ids) in Vercel and redeploy. This turns on:
   - the AdSense script and the `google-adsense-account` verification meta tag,
   - `/ads.txt`, generated from your publisher id,
   - real ad units in place of the dev placeholders.
5. In AdSense → Privacy & messaging, enable the consent message (needed for EEA/UK visitors; good practice for LGPD).

Until the client id is set, no ad code loads. In `pnpm dev` the slots show as dashed boxes. Each slot holds its space while the ad loads, and disappears when Google has no ad to fill it.

## Accounts and stats (Clerk)

See [ADR-0004](docs/decisions/0004-client-first-storage-and-optional-clerk-cloud-sync.md), [ADR-0005](docs/decisions/0005-server-verified-ranking-with-upstash-redis-lua.md), and [ADR-0006](docs/decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md).

Sign-in is optional and runs on [Clerk](https://clerk.com). It switches on only when
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is set; without it the site works as before and the
stats page (`/perfil`) shows this browser's results.

1. Get keys, either way:
   - Vercel Marketplace: `vercel integration add clerk` in a linked project, then `vercel env pull`.
   - Clerk dashboard: create an application at dashboard.clerk.com → API keys.
2. Put them in `.env.local` (and in Vercel → Settings → Environment Variables):
   ```env
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_...
   CLERK_SECRET_KEY=sk_...
   ```
3. Restart `pnpm dev`. An "Entrar" button appears in the header.

Signed-in players keep a compact copy of their stats in their Clerk account
(`unsafeMetadata.cravado`): all-time totals per game and difficulty, plus daily totals of the
last 60 days. The full round-by-round history stays in the browser. See `lib/cloud.ts`.

Players edit their profile on `/perfil` ("Editar perfil"). The name and photo use Clerk's own
fields, so they need **First and last name** enabled under User & authentication in the Clerk
dashboard. The bio and the cover (one of seven covers drawn from the games) live in
`unsafeMetadata.perfil`. See `lib/profile.ts` and `components/ProfileEditor.tsx`.

## Deploy

```bash
pnpm add -g vercel
vercel           # preview
vercel --prod    # production
```
