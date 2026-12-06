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
| **Raro** (`/raro`) | Name something for a prompt. The rarer the answer, the more it's worth (1 to 10); only answers on the list count. |

## How "new every day" works

The daily challenge needs no database and no daily deploy. `lib/daily.ts` turns today's date in `America/Sao_Paulo` into a seed (`cravado/<game>/<difficulty>/<YYYY-MM-DD>`). Each game builds its five rounds from that seed, so every player gets identical rounds and they change at midnight on their own. Puzzle numbers count from `LAUNCH_DATE` in `lib/config.ts`. The ranking relies on this too: the server rebuilds the day's rounds from the date and scores the answers itself (`lib/rules`).

Progress, streaks and records live in the visitor's `localStorage` (`lib/storage.ts`). The daily run is saved after every round, so reloading the page can't re-roll a bad round.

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
