---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Two-Branch Release Gate (`develop` → `master`) and Three-Tier Testing Pyramid

## Context and Problem Statement

Cravado deploys `master` directly to production (`ocravado.com.br`) via Vercel, while every other branch deploys to a private Vercel preview. Because daily challenges rely on deterministic client-server scoring parity, Raro pinning runs against live Redis/Wikidata, and UI changes must never break `320px` layouts or browser interactions, shipping unverified commits straight to `master` carries high risk—especially when Dependabot opens automated dependency PRs or multiple features land rapidly.

How should branching, pull requests, automated testing, and production releases be structured to balance fast iteration with production reliability?

## Decision Drivers

* Every change must be verified in CI and previewed before reaching `ocravado.com.br`.
* Production (`master`) must never accept direct pushes or unvetted feature/Dependabot branches.
* Automated tests must cover pure game/scoring math at high coverage, real Redis Lua execution on demand, and full real-browser interactions on both phone and desktop viewports.
* Broken builds on `develop` should surface automatically even if a bad merge slips through.

## Considered Options

* **Two-branch flow (`feat/*` → `develop` via squash merge → `master` via merge commit + `release-gate.yml`) paired with a 3-tier Vitest + Redis Integration + Playwright E2E pyramid**
* **Trunk-based development directly on `master` with Vercel auto-deploy on every PR**
* **Full GitFlow with long-lived `release/*` and `support/*` branches**

## Decision Outcome

Chosen option: **Two-branch flow (`develop` → `master` + `release-gate.yml`) paired with a 3-tier testing pyramid**, because it lets features and Dependabot updates accumulate and integrate cleanly on `develop` (with private Vercel previews and full CI), while gating production deploys behind an explicit `develop` → `master` (or `hotfix/*` → `master`) release PR.

```mermaid
flowchart LR
  Branch["feat/* | fix/* | chore/*"] -->|"PR (squash merge)"| Dev["develop"]
  Dev -->|"CI: lint, typegen, tsc,\nVitest coverage (85/75%),\nbuild, Playwright phone+desktop"| Preview["Vercel Private Preview"]
  Dev -->|"Release PR (merge commit)\nverified by release-gate.yml"| Master["master"]
  Hotfix["hotfix/* (emergencies)"] -->|"PR verified by release-gate.yml"| Master
  Master --> Prod["Vercel Production\nocravado.com.br"]
  Dev -.->|"Push CI failure"| Issue["Auto-opened GitHub Issue"]
```

### Three-Tier Testing Pyramid

1. **Tier 1 — Unit Tests (`pnpm test` / `pnpm test:coverage`, Vitest)**:
   - Fast (~1.5s) tests in `tests/unit/*.test.ts` covering all 10 game rules, Raro schedule/matching/suggestions/rarity/pinning (`FakeRedis`), daily PRNG, formatting, cloud merge, `localStorage` (`jsdom`), ranking board logic, and all API route handlers.
   - Enforces coverage thresholds in `vitest.config.ts`: **85%** lines/functions/statements and **75%** branches across `lib/rules/**`, `lib/{daily,format,cloud,ranking,storage}.ts`, and `app/api/**`.
   - `pnpm build` runs `vitest run` before `next build` so unit regressions block builds locally and in CI.
2. **Tier 2 — Redis Integration Tests (`pnpm test:redis`, Vitest)**:
   - `tests/integration/ranking.redis.test.ts` runs against real Upstash Redis (using isolated `2000-01-XX` / `test_rk_*` keys with cleanup) to verify Lua `RECORD` atomicity, averages, thresholds, opt-in sets, and TTLs. Skipped by default when `RUN_REDIS_TESTS` is unset so CI needs no secrets.
3. **Tier 3 — Browser E2E Tests (`pnpm test:e2e`, Playwright + Chrome)**:
   - Runs in CI against a real production build (`next start -p 3100`) on two projects (`phone` iPhone 14 + `desktop` 1280×900, `pt-BR` locale).
   - Verifies all 15 pages + crawlers + `320px × 300%` text overflow (`pages.spec.ts`), header/nav/theme switching (`header.spec.ts`), interactive gameplay (`games.spec.ts`), daily UI-to-server `scoreDaily()` parity (`daily.spec.ts`), and ranking UI (`ranking.spec.ts`).

### Consequences

* Good, because `.github/workflows/release-gate.yml` enforces at the GitHub level that only `develop` or `hotfix/*` can target `master` (immediately catching stray PRs).
* Good, because merging `develop` → `master` with a **merge commit** preserves release boundaries cleanly, while squashing feature PRs into `develop` keeps history concise.
* Good, because `ci.yml` includes a `notify` job that opens a GitHub Issue automatically if a push to `develop` fails CI.
* Good, because `dependabot.yml` targets `develop` for grouped npm and GitHub Actions updates so dependency bumps pass full CI before ever reaching production.
* Bad, because GitHub security-alert PRs generated automatically by Dependabot default to `master` (the repo default branch) and must be retargeted/superseded onto `develop` to pass `release-gate.yml`.

### Confirmation

* `.github/workflows/ci.yml` runs `check` → `e2e` on every PR to `develop`/`master` and every push to `develop`.
* `.github/workflows/release-gate.yml` enforces `develop | hotfix/*` on every PR targeting `master`.
* `vitest.config.ts` enforces 85%/75% coverage thresholds.
* `package.json` gates `build` with `vitest run && next build`.

## Pros and Cons of the Options

### Two-branch release gate (`develop` → `master`) + 3-tier pyramid

* Good, because multiple small fixes, doc changes, and Dependabot PRs batch into a single intentional production release with post-deploy verification (e.g., warming `/api/raro/set`).
* Good, because emergencies still have a fast `hotfix/*` → `master` escape hatch.
* Bad, because releasing requires opening and merging a release PR after work lands in `develop`.

### Trunk-based development directly on `master`

* Good, because one fewer merge step per change.
* Bad, because every dependency bump or partial refactor deploys immediately to live players mid-day (risky for daily challenges and Raro schedules).

### Full GitFlow (`release/*`, `support/*`)

* Good, because useful for versioned multi-tenant enterprise software.
* Bad, because unnecessary ceremony for a single continuously deployed web game site.

## More Information

* [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)
* [`.github/workflows/release-gate.yml`](../../.github/workflows/release-gate.yml)
* [`.github/dependabot.yml`](../../.github/dependabot.yml)
* [`vitest.config.ts`](../../vitest.config.ts), [`playwright.config.ts`](../../playwright.config.ts)
* [`CLAUDE.md`](../../CLAUDE.md)
* Related: [ADR-0001](./0001-use-madr-for-architectural-decisions.md), [ADR-0009](./0009-progressive-enhancement-and-zero-secrets-ci.md)
