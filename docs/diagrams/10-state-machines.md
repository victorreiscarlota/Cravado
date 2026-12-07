# State Machine Diagrams

Captures the three key stateful lifecycles in Cravado: **Game Session (`GameShell`)**, **Raro Answer Version & Daily Pin (`lib/raro/source.ts`)**, and **Client-to-Server Ranking Sync (`components/RankingSync.tsx`)**.

---

## 1. Game Session Lifecycle (`components/GameShell.tsx`)

```mermaid
stateDiagram-v2
  [*] --> Intro: Mount GameShell + read localStorage
  Intro --> Intro: Toggle Difficulty (facil / dificil)
  Intro --> Playing: Start Daily (dailyRng) or Practice (mulberry32)
  Intro --> ResultPanel: Today's daily for selected difficulty already done

  state Playing {
    [*] --> ActiveRound: Load target[index] (and RaroSet if Raro)
    ActiveRound --> ActiveRound: Raro unrecognized input (shake + /api/raro/miss)
    ActiveRound --> RoundFeedback: onSubmit(score, answer)
    note right of RoundFeedback
      Daily mode saves rounds + answers
      to localStorage immediately so
      page reloads resume at index + 1
    end note
    RoundFeedback --> ActiveRound: onNext() when index < 4
    RoundFeedback --> [*]: onNext() when index === 4
  }

  Playing --> ResultPanel: Run complete (5 rounds scored)
  note right of ResultPanel
    Records daily done / practice best,
    fires markPlayed() once/day,
    triggers CloudSync & RankingSync,
    displays ResultScale, ShareButton, AdSlot
  end note
  ResultPanel --> Intro: Switch difficulty or start new Practice run
```

---

## 2. Raro Wikidata Version & Daily Pin Lifecycle (`lib/raro/source.ts`)

```mermaid
stateDiagram-v2
  [*] --> BundledOnly: Redis unconfigured (dev / CI)
  BundledOnly --> BundledOnly: daySet() returns snapshot.json / curated list

  [*] --> Unseeded: Production Redis (first time question is seen)
  Unseeded --> BundledSeeded: currentVersion() writes b{hash} (fetched=false)
  BundledSeeded --> Pinned: First daySet(day, q) pins {v, hits} NX (3d TTL)
  Pinned --> Refreshing: after() acquires raro:lock:{q} (5m TTL)

  state Refreshing {
    [*] --> FetchingSPARQL: POST query.wikidata.org (45s budget)
    FetchingSPARQL --> GuardCheck: Parse & cleanEntries()
    GuardCheck --> StoreFresh: entries >= 15 and >= 50% prev size
    GuardCheck --> Backoff: Outage / too few rows / timeout
    StoreFresh --> [*]: Write raro:set:w{ts}, update raro:v, EXPIRE old 3d
    Backoff --> [*]: Record meta.tried (wait 1h RETRY_MS)
  }

  Refreshing --> FreshWikidata: New version w{ts} stored (days already pinned keep old v)
  FreshWikidata --> Stale: Age > 7 days (REFRESH_MS)
  Stale --> Refreshing: Next day pin triggers after() freshen()
  FreshWikidata --> Pinned: Next day pins w{ts} + updated earlierHits
```

---

## 3. Ranking Sync State Machine (`components/RankingSync.tsx`)

```mermaid
stateDiagram-v2
  [*] --> Idle: Signed out or no unsent finished dailies
  Idle --> Eligible: Signed in + daily done=true, sent=false, answers!=null
  Eligible --> Submitting: POST /api/ranking/submit
  Submitting --> Sent: HTTP 200 (added or already recorded)
  Submitting --> Discarded: HTTP 400 invalid or 410 too-late (marks sent=true)
  Submitting --> RetryWait: HTTP 429 / 503 / network error
  RetryWait --> Submitting: 30s timer elapses
  Sent --> Idle
  Discarded --> Idle
```

Related: [Gameplay & Ranking Sequences](./08-sequence-gameplay-and-sync.md) · [Raro Pipeline Sequence](./09-sequence-raro-pipeline.md)
