# Cravado

Daily perception mini-games in Brazilian Portuguese. Five games, five rounds each, scored out of 50. A new challenge unlocks every day at midnight Brasília time. Everyone gets the same one, so results can be shared and compared.

<p align="center">
  <a href="docs/demo.mp4"><img src="docs/demo.gif" width="560" alt="A miniature Cravado home screen drawn with bars, dots and tiles: a cursor hovers the Ritmo card, taps it, and the card springs open into a round result with five score tiles and a total"></a>
</p>
<p align="center"><sub>A sketch of the site, not a recording: pick one of today's games, get a score for each of its five rounds · <a href="docs/demo.mp4">ver em vídeo</a> · <a href="https://ocravado.com.br">ocravado.com.br</a></sub></p>

| Game | What you do |
| --- | --- |
| **Tom** (`/tom`) | Hear a tone once, then find the same pitch on a strip. Scored in cents. |
| **Cor** (`/cor`) | See a color for 3 s, rebuild it with hue/saturation/light. Scored by ΔE (CIELAB). |
| **Ângulo** (`/angulo`) | A clock hand flashes for 1.5 s. Point it back. Scored in degrees. |
| **Quantos** (`/quantos`) | Dots flash for 1.2 s. Estimate how many. Scored by ratio error. |
| **Ritmo** (`/ritmo`) | Hear 8 beats, then tap the same tempo from memory. Scored by BPM % error. |

## How "new every day" works

There's no database and no daily deploy. `lib/daily.ts` turns today's date in `America/Sao_Paulo` into a seed (`cravado/<game>/<YYYY-MM-DD>`). Each game builds its five rounds from that seed, so every player gets identical rounds and they change at midnight on their own. Puzzle numbers count from `LAUNCH_DATE` in `lib/config.ts`.

Progress, streaks and records live in the visitor's `localStorage` (`lib/storage.ts`). The daily run is saved after every round, so reloading the page can't re-roll a bad round.

## Run it

```bash
pnpm install
pnpm dev           # http://localhost:3000
pnpm build         # production build (all pages are static)
```

The demo above is a small animated sketch, `docs/demo/scene.html` (open it in a browser to watch it live). To regenerate `docs/demo.gif` and `docs/demo.mp4` after changing it: `node docs/demo/render.mjs`. It needs ffmpeg on PATH and Google Chrome (driven by Playwright); no server.

## Adding a game

1. Add its metadata to `GAMES` in `lib/games.ts`.
2. Create `games/<slug>.tsx` exporting a `GameImpl` (`makeTarget(rng)` plus a `Round` component that calls `onSubmit(score0to10)` and then `onNext()`).
3. Add `app/<slug>/page.tsx` (copy any existing one) and a glyph in `components/GameGlyph.tsx`.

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
