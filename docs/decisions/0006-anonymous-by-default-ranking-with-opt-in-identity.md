---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Anonymous-by-Default Ranking with Opt-In Profile Identity

## Context and Problem Statement

Initially, signed-in players only appeared on `/ranking` after explicitly opting in. As a result, daily leaderboards often looked empty even when signed-in players had completed challenges—discouraging competition—while automatically exposing real names and profile photos from Clerk accounts would violate privacy expectations and LGPD data-minimization principles.

How should signed-in players be represented on public leaderboards so boards feel alive from day one while keeping personal identity strictly opt-in?

## Decision Drivers

* **Lively leaderboards**: Every signed-in player's verified daily score should count and appear on the board immediately so players can see where they rank.
* **Privacy by default (LGPD)**: Real names, usernames, and profile photos must never be shown publicly without explicit user consent.
* **Stable, recognizable pseudonym**: An anonymous player should have the same neutral identifier across boards and days so they can recognize themselves.
* **Low Clerk API usage**: Public leaderboard loads must not call Clerk's `getUserList()` for players who have not opted in to showing their identity.

## Considered Options

* **List all signed-in players under a deterministic neutral alias (`"Jogador NNNN"`, no photo) by default, with an explicit `"Mostrar meu nome"` opt-in stored in Redis (`rk:optin`)**
* **Strict opt-in to appear on the board at all (previous behavior)**
* **Show Clerk profile names and photos publicly by default with an opt-out toggle**

## Decision Outcome

Chosen option: **List all signed-in players under a deterministic neutral alias (`"Jogador NNNN"`, no photo) by default, with an explicit `"Mostrar meu nome"` opt-in stored in Redis (`rk:optin`)**, because it populates leaderboards immediately while guaranteeing zero PII exposure until the player explicitly opts in.

### Consequences

* Good, because `anonName(userId)` deterministically computes `"Jogador "` + `1000 + (hash32("cravado/jogador/${userId}") % 9000)`—consistent across every board and day, yet non-identifying.
* Good, because `app/ranking/page.tsx` only passes `named` (`rk:optin`) user IDs to `lookupPlayers()` (cached via `"use cache"` + `cacheLife("minutes")`), reducing Clerk API calls and avoiding unnecessary PII fetches.
* Good, because players can toggle `"Mostrar meu nome"` at any time from `/ranking` or `/perfil` (`components/RankingOptIn.tsx` → `GET`/`POST /api/ranking/me`), immediately refreshing the board.
* Good, because the neutral alias is returned by `GET /api/ranking/me` (`{ optIn, alias }`) so players always know exactly how they currently appear.
* Neutral, because two distinct accounts have a tiny birthday-paradox chance of sharing a 4-digit number among 9,000 possibilities (acceptable since the row is still highlighted for the viewer and keyed internally by `userId`).

### Confirmation

* `tests/unit/ranking-board.test.ts` verifies `readBoard()` includes non-opted-in players with `named: false`, marks opted-in players `named: true`, and computes deterministic `anonName()`.
* `tests/unit/api-me.test.ts` verifies `GET`/`POST /api/ranking/me` returns `{ optIn, alias }` and updates `rk:optin`.
* `app/privacidade/page.tsx` explicitly explains neutral `"Jogador 4821"` listing and the `"Mostrar meu nome"` opt-in.

## Pros and Cons of the Options

### Anonymous-by-default (`"Jogador NNNN"`) + opt-in profile identity (`rk:optin`)

* Good, because boards show real participation immediately without forcing players to reveal personal info.
* Good, because privacy is opt-in and transparent on `/privacidade` and in the toggle copy.
* Bad, because `readBoard()` must batch-check `SMISMEMBER rk:optin` on every board read (a single cheap O(K) Redis command for ≤51 IDs).

### Strict opt-in to appear on the board at all

* Good, because zero leaderboard visibility before opt-in.
* Bad, because leaderboards appeared empty for most visitors, hurting discoverability and motivation.

### Public profile names/photos by default with opt-out

* Good, because boards show real names immediately.
* Bad, because exposing Clerk names/photos without prior affirmative action conflicts with LGPD privacy-by-default expectations.

## More Information

* [`lib/ranking.ts`](../../lib/ranking.ts) (`OPT_IN`, `anonName`, `readBoard`, `isOptedIn`, `setOptIn`)
* [`app/api/ranking/me/route.ts`](../../app/api/ranking/me/route.ts)
* [`app/ranking/page.tsx`](../../app/ranking/page.tsx)
* [`components/RankingOptIn.tsx`](../../components/RankingOptIn.tsx)
* [`app/privacidade/page.tsx`](../../app/privacidade/page.tsx)
* Related: [ADR-0005](./0005-server-verified-ranking-with-upstash-redis-lua.md), [ADR-0011](./0011-privacy-preserving-analytics-and-adsense-placement.md)
