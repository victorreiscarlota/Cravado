# UML Interaction Overview Diagram — Macro Composition of All Sequences

Combines high-level activity control flow with **interaction reference frames (`ref SD-*`)**, showing how every detailed sequence diagram composes into Cravado's complete daily lifecycle.

```mermaid
flowchart TD
  Start(("Start: Player opens ocravado.com.br"))

  Visit["Pre-paint THEME_SCRIPT & Preloader\nRender Home (TodayPanel + GameBoard)"]
  Choice{"Player Action?"}

  subgraph RefPlay["ref SD-08.1: Daily Gameplay & Local Persistence"]
    SD81["Select game + difficulty -> dailyRng()\nPlay 5 rounds -> saveDailyRounds()\nPOST /api/players (HLL once/day)"]
  end

  IsRaro{"Game === 'raro'?"}

  subgraph RefRaroPin["ref SD-09.1: Raro Daily Set Pinning & after() Refresh"]
    SD91["GET /api/raro/set (CDN 24h -> Map -> Redis NX pin)\nBackground after() refreshes stale Wikidata + warms tomorrow"]
  end

  subgraph RefRaroLoop["ref SD-09.2: Raro Suggestions, Matching & Hit/Miss Loop"]
    SD92["suggest() while typing -> findAnswer()\nPOST /api/raro/miss on unknown | POST /api/raro/hit on match"]
  end

  IsSignedIn{"Player signed in\n(AUTH_ENABLED)?"}

  ForkPost{{"Fork: Parallel Signed-In Sync"}}

  subgraph RefCloud["ref SD-08.1b: ClerkCloudSync"]
    SD81b["800ms debounce -> mergeStats()\nuser.updateMetadata({ cravado })"]
  end

  subgraph RefRankSubmit["ref SD-08.2: Server-Verified Ranking Submission"]
    SD82["RankingSync -> POST /api/ranking/submit\nClerk auth + RL 30/1m + scoreDaily() + Lua RECORD\nmarkDailySent()"]
  end

  JoinPost{{"Join"}}

  subgraph RefLeaderboard["ref SD-08.3: /ranking SSR & Opt-In Identity"]
    SD83["GET /ranking -> Suspense + connection() + readBoard()\n'use cache' lookupPlayers(optedInIds)\nOptional POST /api/ranking/me ('Mostrar meu nome')"]
  end

  End(("End: Share result / next game"))

  Start --> Visit --> Choice
  Choice -->|"Play a game"| IsRaro
  Choice -->|"Open /ranking"| RefLeaderboard --> End

  IsRaro -->|"Yes"| RefRaroPin --> RefRaroLoop --> RefPlay
  IsRaro -->|"No (other 9 games)"| RefPlay

  RefPlay --> IsSignedIn
  IsSignedIn -->|"No (Guest)"| End
  IsSignedIn -->|"Yes"| ForkPost
  ForkPost --> RefCloud --> JoinPost
  ForkPost --> RefRankSubmit --> JoinPost
  JoinPost -->|"View standings"| RefLeaderboard
  JoinPost -->|"Stay on game"| End
```

## Referenced Interaction Diagrams

| Frame ID | Detailed Diagram |
| --- | --- |
| `SD-08.1` & `SD-08.1b` | [08-sequence-gameplay-and-sync.md — Section 1](./08-sequence-gameplay-and-sync.md#1-daily-gameplay-local-persistence-cloud-sync--daily-player-beacon) |
| `SD-08.2` | [08-sequence-gameplay-and-sync.md — Section 2](./08-sequence-gameplay-and-sync.md#2-server-verified-ranking-submission-zero-trust-scoring--atomic-lua) |
| `SD-08.3` | [08-sequence-gameplay-and-sync.md — Section 3](./08-sequence-gameplay-and-sync.md#3-leaderboard-read-ranking--opt-in-identity-toggle) |
| `SD-09.1` | [09-sequence-raro-pipeline.md — Section 1](./09-sequence-raro-pipeline.md#1-daily-answer-set-pinning--non-blocking-background-wikidata-refresh) |
| `SD-09.2` | [09-sequence-raro-pipeline.md — Section 2](./09-sequence-raro-pipeline.md#2-client-matching-non-spoiling-suggestions--anonymous-hit--miss-telemetry) |

Related: [Activity Diagrams](./17-uml-activity-diagrams.md) · [Communication Diagrams](./18-uml-communication-diagram.md) · [Timing Diagrams](./20-uml-timing-diagram.md)
