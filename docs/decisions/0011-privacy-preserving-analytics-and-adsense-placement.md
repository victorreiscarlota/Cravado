---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Privacy-Preserving Daily Player Counter (HyperLogLog) and Policy-Safe AdSense Placement

## Context and Problem Statement

Cravado wants to show visitors a live sense of community ("X pessoas jogaram hoje") on the home page's `TodayPanel` and sustain hosting costs via Google AdSense display ads—without tracking users across sites, storing raw IP addresses, displaying fake social-proof numbers to real visitors, or violating AdSense placement policies (which penalize ads hidden via CSS or placed next to game buttons where accidental clicks occur).

How should we count daily players privately, avoid misleading numbers on production, and integrate AdSense safely?

## Decision Drivers

* **No fake numbers in production**: Real visitors on `ocravado.com.br` must never see fabricated player counts; simulated curves are strictly restricted to local dev and private Vercel previews for layout verification.
* **Privacy & LGPD compliance**: Daily player counting and rate limiting must avoid storing raw IP addresses or personal identifiers.
* **Tiny Redis footprint & CDN friendliness**: Counting thousands of daily players must use negligible memory and cache cleanly at the edge.
* **AdSense policy compliance**: Never hide ads with CSS (`display: none`), never place ads adjacent to interactive game controls, and serve `/ads.txt` dynamically from configuration.

## Considered Options

* **Redis HyperLogLog (`pl:day:{day}`, 3d TTL) with browser random UUID + build-time gated preview simulation + 3 policy-safe responsive `AdSlot` placements + Vercel Analytics**
* **Store per-IP/session sets in Redis or a SQL analytics table**
* **Third-party invasive analytics (Google Analytics 4 + marketing pixels) and sticky game-overlay banners**

## Decision Outcome

Chosen option: **Redis HyperLogLog (`pl:day:{day}`) + build-time gated preview simulation + 3 policy-safe `AdSlot` placements + Vercel Analytics**, because it gives ~0.81% accuracy unique daily counts in ~12 KB per day with zero PII, guarantees simulated numbers are statically compiled out of production, and keeps AdSense strictly compliant.

### Consequences

* Good, because `lib/played.ts` generates a random browser UUID (`cravado:anon`) and sends `POST /api/players` at most once per Brasília day (`cravado:played`), guarded by SHA-256-hashed IP rate limiting (`10/1m` on `pl:rl`, `lib/sender.ts`).
* Good, because `GET /api/players` reads `PFCOUNT pl:day:{day}` with `cache-control: public, s-maxage=60, stale-while-revalidate=300`, keeping Redis reads minimal.
* Good, because `TodayPanel` (`components/HomeBoard.tsx`) hides the real counter until `count >= PLAYERS_MIN` (`10`) so early-morning low counts don't look broken, and gates `simulatedPlaying()` strictly on `NODE_ENV === "development" || NEXT_PUBLIC_VERCEL_ENV === "preview"`.
* Good, because `components/AdSlot.tsx` places responsive display units in three safe locations (`home` below the game grid, `result` on the finished summary panel, `game` below the folded game description), reserves space while loading, collapses only when Google returns unfilled, and never hides ads with CSS.
* Good, because `app/ads.txt/route.ts` derives `/ads.txt` directly from `NEXT_PUBLIC_ADSENSE_CLIENT`, preventing publisher ID drift.
* Neutral, because HyperLogLog is probabilistic (~0.81% standard error), which is ideal for an approximate social counter.

### Confirmation

* `tests/unit/players.test.ts` and `tests/unit/api-players.test.ts` verify UUID validation, rate limiting, `PFADD` + 3d TTL, `PFCOUNT`, and cache headers.
* `tests/e2e/pages.spec.ts` asserts `/ads.txt` returns HTTP `200`.
* `CLAUDE.md` enforces: *"Don't hide AdSense ads with CSS. No fake numbers shown to real visitors (simulated counters only on dev and previews)."*
* `app/privacidade/page.tsx` documents Vercel Analytics, Google AdSense, and anonymous counters under LGPD.

## Pros and Cons of the Options

### Redis HyperLogLog + policy-safe `AdSlot` + Vercel Analytics

* Good, because constant ~12 KB memory per day regardless of traffic spikes, auto-expiring after 3 days.
* Good, because zero raw IPs are stored anywhere in Redis (`lib/sender.ts` only uses a truncated SHA-256 digest in ephemeral 1-minute rate-limit windows).
* Bad, because exact 1-to-1 deduplication across browsers for the same person isn't possible (and isn't needed).

### Per-IP or session sets in Redis / SQL

* Good, because counts are exact.
* Bad, because storing IP addresses creates PII/LGPD obligations and scales memory linearly with daily visitors.

### GA4 + aggressive sticky ad overlays

* Good, because richer marketing funnel telemetry and potentially higher short-term ad impressions.
* Bad, because cookie banners, heavy third-party scripts, and accidental-click ad layouts degrade user trust and risk AdSense policy suspension.

## More Information

* [`lib/players.ts`](../../lib/players.ts), [`lib/played.ts`](../../lib/played.ts), [`lib/sender.ts`](../../lib/sender.ts)
* [`app/api/players/route.ts`](../../app/api/players/route.ts)
* [`components/HomeBoard.tsx`](../../components/HomeBoard.tsx) (`PlayersToday`)
* [`components/AdSlot.tsx`](../../components/AdSlot.tsx), [`app/ads.txt/route.ts`](../../app/ads.txt/route.ts)
* [`app/privacidade/page.tsx`](../../app/privacidade/page.tsx)
* Related: [ADR-0006](./0006-anonymous-by-default-ranking-with-opt-in-identity.md), [ADR-0009](./0009-progressive-enhancement-and-zero-secrets-ci.md)
