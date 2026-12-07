# UML Timing Diagrams — Real-Time Gameplay Windows & Server TTL Budgets

Captures time-critical constraints across two scales: **(1) Millisecond-to-minute interactive UI/game/sync timing** and **(2) Hour-to-day server TTL, caching, rollover, and refresh schedules**.

---

## 1. Interactive Client Timing Budget (Milliseconds to Seconds)

```mermaid
flowchart LR
  subgraph Boot["Page Boot & First Visit"]
    direction LR
    B0["t = 0ms\nTHEME_SCRIPT sets\ndata-theme & intro"] --> B1["0..1450ms\nPreloader ruler +\nwordmark + dot drop"] --> B2["1450..1900ms\npl-out 450ms fade\n(skipped on next visit)"]
  end

  subgraph Chegada["Chegada Round Timing (Difícil)"]
    direction LR
    C0["0..700-1200ms\nBall visible + roll() audio\n(imperative rAF)"] --> C1["t_hide\nhide() thud,\nball enters cover"] --> C2["+1100-2400ms\nOccluded flight (silent)\nPlayer predicts arrival"] --> C3["t_arrive +/- 3% grace\nTap / Space\ncloseness(missPct, 16, 3)"]
  end

  subgraph RaroTimer["Raro Round & Post-Run Sync Timing"]
    direction LR
    R0["0ms\nPrefetch /api/raro/set\nDifícil 30s TimerBar starts"] --> R1["Typing\nuseDeferredValue\n+ suggest(>=2 chars)"] --> R2["Round 5 Done\nImmediate saveDailyRounds()\n+ POST /api/players"] --> R3["+800ms\nClerkCloudSync\ndebounced mergeStats()"]
    R2 --> R4["Immediate\nRankingSync POST\n/api/ranking/submit"] --> R5["On 429/503/net err\nRetry after 30,000ms"]
  end
```

---

## 2. Daily Rollover, Grace Period, Caching & Redis TTL Lifelines (Brasília UTC−3)

```mermaid
flowchart LR
  subgraph DayRoll["Day D Rollover & Submission Window"]
    direction LR
    D0["Day D 00:00 BRT\nNew dailyRng seed &\nRaro questionsFor(D)"] --> D1["First /api/raro/set\nPins raro:pin:D:q (NX)\nCDN s-maxage=86400\nBrowser max-age=600"] --> D2["after() <= 45s\nWikidata refresh\nlock 5m (300s)\nwarm lock 1h (3600s)"] --> D3["Day D+1 00:00 BRT\nDay D+1 unlocks"] --> D4["Day D+1 01:00 BRT\nGRACE_MS (1h) expires\nDay D submits -> HTTP 410"]
  end

  subgraph Retention["Server Key & Cache Lifetimes"]
    direction LR
    T1["1 min (60s)\nRate limits (rk:rl, pl:rl, raro:rl)\n/api/players CDN s-maxage"]
    T2["~5 min ('minutes')\n/ranking lookupPlayers()\n'use cache' Clerk batch"]
    T3["1 hour (3600s)\nWikidata failed retry\n(RETRY_MS) & warm lock"]
    T4["3 days (259,200s)\nraro:pin, raro:hit:day,\nreplaced raro:set, pl:day HLL"]
    T5["7 days (604,800s)\nWikidata version freshness\n(REFRESH_MS -> stale)"]
    T6["45 days (3,888,000s)\nrk:day leaderboard ZSETs"]
    T7["60 days\nClerk unsafeMetadata\nrolling recent history"]
    T1 --> T2 --> T3 --> T4 --> T5 --> T6 --> T7
  end
```

---

## 3. Timing Constants Reference

| Component / Mechanism | Exact Constant | Duration | Source File |
| --- | --- | --- | --- |
| Preloader hold + exit fade | `pl-out` delay + duration | `1450 ms` + `450 ms` | `app/globals.css` |
| Color memory flash (`cor`) | `COR_SHOW` | `4000 ms` (`facil`) / `2000 ms` (`dificil`) + `450 ms` mask | `lib/rules/cor.ts` |
| Angle memory flash (`angulo`) | `ANGULO_SHOW` | `2000 ms` (`facil`) / `900 ms` (`dificil`) + `500 ms` mask | `lib/rules/angulo.ts` |
| Dot field flash (`quantos`) | `QUANTOS_SHOW` | `1800 ms` (`facil`) / `850 ms` (`dificil`) + `400 ms` mask | `lib/rules/quantos.ts` |
| Length flash (`medida`) | `MEDIDA_SHOW` | `2000 ms` (`facil`) / `900 ms` (`dificil`) + `500 ms` mask | `lib/rules/medida.ts` |
| Raro hard mode countdown | `RARO_PARAMS.dificil.seconds` | `30 s` per round | `lib/rules/raro.ts` |
| Clerk CloudSync debounce | `setTimeout` in `ClerkCloudSync` | `800 ms` | `components/Account.tsx` |
| RankingSync transient retry | retry timer | `30 s` | `components/RankingSync.tsx` |
| Ranking post-midnight grace | `GRACE_MS` | `1 h` (`3,600,000 ms`) | `app/api/ranking/submit/route.ts` |
| `after()` Wikidata budget | `BUDGET_MS` | `45 s` (`45,000 ms`) | `lib/raro/source.ts` |
| Cold-start Wikidata fetch budget | `COLD_FETCH_MS` | `12 s` (`12,000 ms`) | `lib/raro/source.ts` |
| Wikidata lock TTL | `lockKey` EX | `5 min` (`300 s`) | `lib/raro/source.ts` |
| Wikidata failure backoff | `RETRY_MS` | `1 h` (`3,600,000 ms`) | `lib/raro/source.ts` |
| Raro pin / daily hit / HLL TTL | `PIN_TTL`, `OLD_VERSION_TTL`, HLL EX | `3 days` (`259,200 s`) | `lib/raro/source.ts`, `app/api/players/route.ts` |
| Wikidata version refresh age | `REFRESH_MS` | `7 days` (`604,800,000 ms`) | `lib/raro/source.ts` |
| Daily leaderboard TTL | `DAY_TTL_SECONDS` | `45 days` (`3,888,000 s`) | `lib/ranking.ts` |
| Cloud rolling daily history | `HISTORY_DAYS` | `60 days` | `lib/cloud.ts` |

Related: [State Machines](./10-state-machines.md) · [Interaction Overview](./19-uml-interaction-overview.md) · [Raro Pipeline Sequence](./09-sequence-raro-pipeline.md)
