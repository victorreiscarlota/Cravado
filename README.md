# Cravado

Daily perception mini-games in Brazilian Portuguese. Five games, five rounds each, scored out of 50. A new challenge unlocks every day at midnight Brasília time. Everyone gets the same one, so results can be shared and compared.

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

## Adding a game

1. Add its metadata to `GAMES` in `lib/games.ts`.
2. Create `games/<slug>.tsx` exporting a `GameImpl` (`makeTarget(rng)` plus a `Round` component that calls `onSubmit(score0to10)` and then `onNext()`).
3. Add `app/<slug>/page.tsx` (copy any existing one) and a glyph in `components/GameGlyph.tsx`.

## Monetization (Google AdSense)

Ad slots are already placed: under the home game grid, on every results screen (each finished game, practice runs too, gets a fresh ad view), and below the game text. None sit next to the game controls, since AdSense penalizes layouts that invite accidental clicks.

1. Deploy to your own domain first. AdSense reviews a live site and works better on a real domain than on `*.vercel.app`.
2. Replace `contactEmail` in `lib/site.ts`, and review `/privacidade`.
3. Apply at adsense.google.com. Once approved, create three **responsive display** ad units.
4. Set the env vars from `.env.example` (`NEXT_PUBLIC_ADSENSE_CLIENT` plus the three slot ids) in Vercel and redeploy. This turns on:
   - the AdSense script and the `google-adsense-account` verification meta tag,
   - `/ads.txt`, generated from your publisher id,
   - real ad units in place of the dev placeholders.
5. In AdSense → Privacy & messaging, enable the consent message (needed for EEA/UK visitors; good practice for LGPD).

Until the client id is set, no ad code loads. In `pnpm dev` the slots show as dashed boxes.

## Deploy

```bash
pnpm add -g vercel
vercel           # preview
vercel --prod    # production
```
