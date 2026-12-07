---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Server-Verified Ranking with Atomic Upstash Redis Lua Scripts

## Context and Problem Statement

Cravado offers daily and all-time leaderboards (`/ranking`) per game and overall across both difficulties (`facil` and `dificil`). Because games run in the browser and client state (`localStorage` and Clerk `unsafeMetadata`) is user-controlled, accepting a score directly from the client would make trivial score spoofing, double-submission of the same daily challenge, and corrupted all-time averages inevitable.

How should we verify daily challenge scores and persist per-day totals, combined daily sums, and all-time averages atomically in a serverless Vercel environment?

## Decision Drivers

* **Anti-cheat integrity**: Never trust client-reported scores; scores must be computed server-side from raw answers.
* **Idempotency & atomicity**: A given `(userId, game, difficulty, day)` must count at most once, and daily game total, daily `"all"` sum, user running counts/sums, and all-time averages must never drift out of sync under concurrent requests or retries.
* **Fair all-time boards**: A single lucky day must not top an all-time average leaderboard.
* **Serverless ergonomics**: HTTP/REST compatibility with Vercel serverless functions (no TCP connection pool exhaustion) and sub-50ms leaderboard reads.
* **Abuse protection**: Rate-limit submissions per signed-in user and reject old/backdated challenges.

## Considered Options

* **Server-side deterministic re-scoring (`scoreDaily`) + single atomic Upstash Redis Lua script (`RECORD`) + Upstash Ratelimit**
* **Client-submitted scores persisted to Redis via separate REST commands**
* **Relational database (PostgreSQL) with `UNIQUE(user_id, slug, difficulty, day)` and `AVG()` queries**

## Decision Outcome

Chosen option: **Server-side deterministic re-scoring (`scoreDaily`) + single atomic Upstash Redis Lua script (`RECORD`) + Upstash Ratelimit**, because it guarantees zero-trust scoring, atomic multi-key consistency in one network round-trip, native O(log N) sorted-set ranking, and zero TCP pooling overhead on Vercel.

```mermaid
flowchart TD
  Submit["POST /api/ranking/submit\n{ slug, difficulty, day, answers }"]
  Auth["Clerk auth() -> userId"]
  RL["Upstash Ratelimit\nslidingWindow(30, 1m) on rk:rl"]
  Window["Day window check\ntoday or yesterday <= 1h grace (else 410)"]
  Score["scoreDaily(slug, diff, day, answers)\n(pinned daySet for Raro)"]
  Lua["Upstash Redis EVAL RECORD (Atomic)"]

  Submit --> Auth --> RL --> Window --> Score --> Lua
  Lua --> K1["ZADD NX rk:day:{day}:{diff}:{game} (TTL 45d)"]
  Lua --> K2["ZINCRBY rk:day:{day}:{diff}:all (TTL 45d)"]
  Lua --> K3["HINCRBY rk:u:{user} (.n, .t) for game & all"]
  Lua --> K4["ZADD rk:avg:{diff}:{game} if n >= 5\nZADD rk:avg:{diff}:all if all.n >= 10"]
```

### Consequences

* Good, because `POST /api/ranking/submit` validates Clerk identity (`401`), enforces `30 req / 1 min` sliding-window rate limiting (`429`), checks the 1-hour post-midnight Brasília grace window (`410`), and re-scores raw answers via `lib/rules`.
* Good, because `ZADD NX` at the start of the Lua script makes duplicate submissions completely idempotent (`{ added: false, total: existing }`) without corrupting sums or averages.
* Good, because averages only enter `rk:avg` once a player completes `MIN_GAME_DAYS = 5` dailies for a game or `MIN_ALL_DAYS = 10` across all games, preventing one-off fluke leaders.
* Good, because scores are stored as integer tenths (`0–500`) to avoid floating-point drift, and day boards auto-expire after 45 days (`DAY_TTL_SECONDS`).
* Good, because `components/RankingSync.tsx` transparently retries unsent completed dailies every 30s without blocking gameplay.
* Bad, because Lua script changes must be validated against real Upstash Redis (`tests/integration/ranking.redis.test.ts`), since in-memory mocks (`FakeRedis`) cannot execute Lua natively.

### Confirmation

* `tests/unit/api-submit.test.ts` (19 tests) verifies auth, rate limiting, grace window (`410`), invalid payloads, Raro set errors (`503`), and server re-scoring.
* `tests/unit/ranking-board.test.ts` (12 tests) verifies competition ranking (`1, 2, 2, 4`) and off-board viewer rank calculations.
* `tests/integration/ranking.redis.test.ts` (`pnpm test:redis`) executes the real Lua `RECORD` script, idempotency, averages, thresholds, and TTLs against Upstash Redis.
* `tests/e2e/daily.spec.ts` asserts client-to-server `scoreDaily()` parity.

## Pros and Cons of the Options

### Server-side re-scoring + Upstash Redis Lua `RECORD`

* Good, because Redis Sorted Sets give instant `ZRANGE REV`, `ZSCORE`, and `ZCOUNT` leaderboard queries at negligible cost.
* Good, because Upstash REST works cleanly in serverless/edge functions with zero connection-pool issues.
* Good, because raw answers are discarded immediately after scoring—never stored in Redis.
* Bad, because ad-hoc analytical queries across historical boards are harder than SQL (acceptable since boards are fixed-shape).

### Client-submitted scores with separate Redis commands

* Good, because implementation would be slightly shorter.
* Bad, because anyone could `curl` a `50.0` score, and non-atomic `ZADD` + `ZINCRBY` + `HINCRBY` calls could double-increment averages on concurrent retries.

### Relational database (PostgreSQL)

* Good, because SQL constraints and ad-hoc analytics are straightforward.
* Bad, because adding PostgreSQL solely for rankings introduces another managed service, schema migrations, and higher cold-start/query latency compared to Redis sorted sets (which we also need for Raro caching, hits/misses, HLL, and rate limiting).

## More Information

* [`lib/ranking.ts`](../../lib/ranking.ts)
* [`app/api/ranking/submit/route.ts`](../../app/api/ranking/submit/route.ts)
* [`components/RankingSync.tsx`](../../components/RankingSync.tsx)
* [`tests/integration/ranking.redis.test.ts`](../../tests/integration/ranking.redis.test.ts)
* Related: [ADR-0003](./0003-deterministic-date-seeded-daily-challenges.md), [ADR-0006](./0006-anonymous-by-default-ranking-with-opt-in-identity.md)
