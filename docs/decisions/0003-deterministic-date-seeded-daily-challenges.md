---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Deterministic Date-Seeded Daily Challenges Without a Challenge Database

## Context and Problem Statement

Every day at midnight Brasília time (`America/Sao_Paulo`, UTC−3), Cravado must present the exact same 5-round daily challenge to all players across all 10 games and both difficulties (`facil` and `dificil`), so scores are comparable, shareable, and independently verifiable by the ranking server.

How should daily challenges be generated and synchronized between all players' browsers and the ranking server without requiring daily deploys, cron jobs, or a pre-generated puzzle database?

## Decision Drivers

* Every visitor worldwide must receive identical targets for a given Brasília calendar date (`YYYY-MM-DD`).
* Zero operational burden: no daily cron job, no manual puzzle publishing, and no database required to serve 9 of the 10 games (and only Raro's dynamic answer set requires pinning).
* The ranking server must be able to independently reconstruct the exact same 5 targets from `(slug, difficulty, day)` to verify player answers without trusting the client.
* Practice mode must use the same target generators with fresh non-daily entropy so players can replay indefinitely.

## Considered Options

* **Pure deterministic date-seeded PRNG (`hash32` + `mulberry32`) over `America/Sao_Paulo` date key, shared between browser and server**
* **Pre-generated puzzle table in a relational database (PostgreSQL / Supabase) seeded by a cron job**
* **Server API endpoint generating and caching random targets per day in Redis**

## Decision Outcome

Chosen option: **Pure deterministic date-seeded PRNG (`hash32` + `mulberry32`) over `America/Sao_Paulo` date key**, because it guarantees 100% client-server parity with zero network round-trips for target generation, zero database dependency, and instant midnight rollover.

```mermaid
flowchart LR
  Clock["Brasília Date\nAmerica/Sao_Paulo\nYYYY-MM-DD"] --> Seed["Seed String\ncravado/{slug}/{diff}/{day}"]
  Seed --> Hash["hash32()\n32-bit Murmur3 mixer"]
  Hash --> PRNG["mulberry32(seed)"]
  PRNG --> Targets["makeDailyTargets()\n5 rounds (i = 0..4)"]
  Targets --> Browser["Client GameShell\nrenders & plays rounds"]
  Targets --> Server["POST /api/ranking/submit\nscoreDaily() verifies answers"]
```

### Consequences

* Good, because daily rollover happens automatically at `00:00 America/Sao_Paulo` with zero deploys or cron jobs, and puzzle numbers count cleanly from `LAUNCH_DATE = "2026-11-30"`.
* Good, because browsers never wait on an API to start 9 of the 10 games (and Raro only fetches its pinned answer set).
* Good, because `lib/rules/*` is shared identically by browser UI and server ranking verification, eliminating drift.
* Bad, because any change to a game's `makeTarget()` RNG consumption order would alter historical/in-progress daily targets; rule changes must preserve determinism or gate behind a date boundary (as Raro did with `SCHEDULE_FROM = "2026-12-07"`).

### Confirmation

* `tests/unit/daily.test.ts` verifies Brasília timezone formatting, `hash32` / `mulberry32` determinism, and `puzzleNumber` calculations.
* `tests/unit/rules.test.ts` verifies deterministic generation, answer parsing, boundary validation, and scoring parity for all 10 games.
* `tests/e2e/daily.spec.ts` plays real daily runs in Chrome and asserts that the browser's displayed total matches the server's `scoreDaily()` output.

## Pros and Cons of the Options

### Pure deterministic date-seeded PRNG (`hash32` + `mulberry32`)

* Good, because zero latency, zero storage cost, and works identically in offline/local/CI environments.
* Good, because server verification is pure CPU computation (`scoreDaily()`).
* Bad, because target generation algorithms become part of a backward-compatibility contract for active days (including yesterday's 1-hour post-midnight grace period).

### Pre-generated puzzle table in a relational database

* Good, because individual days can be edited or curated manually in a DB.
* Bad, because it introduces a primary database, schema migrations, connection pooling, and operational failure modes that are unnecessary for procedural perception tasks (pitch, color, angle, dots, rhythm, duration, arc center, length, rolling ball).

### Server API generating random targets on first visit and caching in Redis

* Good, because targets are insulated from RNG refactors once generated.
* Bad, because every game would require a blocking API call before Round 1, and Redis outages would take down all 10 games instead of only rankings and live Raro refreshes.

## More Information

* [`lib/daily.ts`](../../lib/daily.ts)
* [`lib/config.ts`](../../lib/config.ts) (`LAUNCH_DATE`, `TIME_ZONE`, `ROUNDS`, `MAX_SCORE`)
* [`lib/rules/index.ts`](../../lib/rules/index.ts) (`makeDailyTargets`, `scoreDaily`)
* [`lib/rules/types.ts`](../../lib/rules/types.ts)
* Related: [ADR-0005](./0005-server-verified-ranking-with-upstash-redis-lua.md), [ADR-0007](./0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md)
