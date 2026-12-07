# UML Activity Diagrams — Control Flow, Decisions & Parallel Forks

Three end-to-end activity workflows showing decision diamonds, parallel forks/joins, and error/retry branches.

---

## 1. Daily Challenge Play, Persistence & Background Sync Activity

```mermaid
flowchart TD
  Start(("Start: Open /{game}"))
  CheckLocal{"Saved daily for\n(slug, diff, today)?"}
  ShowResult["Render ResultPanel\n(scores, ShareButton, AdSlot)"]
  ResumeOrStart{"Saved run\nin progress?"}
  InitFresh["Generate 5 targets via dailyRng()\nindex = 0"]
  InitResume["Rebuild same 5 targets via dailyRng()\nresume at saved rounds.length"]
  Prefetch{"Is game Raro?"}
  PrefetchSets["Prefetch GET /api/raro/set\nfor all 5 daily categories"]
  PlayRound["Render impl.Round(target[index])\nCollect perceptual input & score"]
  SaveStep["saveDailyRounds(rounds, answers, done=index===4)\nto localStorage cravado:v2"]
  MoreRounds{"index < 4?"}
  NextIdx["index = index + 1"]

  ForkSync{{"Fork: Post-Completion Side Effects"}}
  Beacon["markPlayed() -> POST /api/players\n(once per Brasília day)"]
  CheckAuth{"Signed in\n(AUTH_ENABLED)?"}
  CloudMerge["ClerkCloudSync (800ms debounce)\nmergeStats() -> user.updateMetadata()"]
  RankSubmit["RankingSync -> POST /api/ranking/submit\n(server scoreDaily + Lua RECORD)"]
  RankOutcome{"HTTP status?"}
  MarkSent["markDailySent() in localStorage"]
  WaitRetry["Wait 30s -> retry RankingSync"]
  JoinSync{{"Join"}}
  End(("End: ResultPanel displayed"))

  Start --> CheckLocal
  CheckLocal -->|"done === true"| ShowResult --> End
  CheckLocal -->|"not done"| ResumeOrStart
  ResumeOrStart -->|"Yes"| InitResume --> Prefetch
  ResumeOrStart -->|"No"| InitFresh --> Prefetch
  Prefetch -->|"Yes"| PrefetchSets --> PlayRound
  Prefetch -->|"No"| PlayRound
  PlayRound --> SaveStep --> MoreRounds
  MoreRounds -->|"Yes"| NextIdx --> PlayRound
  MoreRounds -->|"No (Round 5 done)"| ForkSync

  ForkSync --> Beacon --> JoinSync
  ForkSync --> CheckAuth
  CheckAuth -->|"No (Guest)"| JoinSync
  CheckAuth -->|"Yes"| CloudMerge --> JoinSync
  CheckAuth -->|"Yes"| RankSubmit --> RankOutcome
  RankOutcome -->|"200 / 400 / 410"| MarkSent --> JoinSync
  RankOutcome -->|"429 / 503 / network"| WaitRetry --> RankSubmit
  JoinSync --> ShowResult
```

---

## 2. Raro Answer Matching & Hit/Miss Activity (`lib/rules/raro.ts`)

```mermaid
flowchart TD
  Start(("Start: Player submits text"))
  Empty{"text.trim()\nempty or timeout?"}
  ZeroPts["Score = 0.0 (skipped / timeout)"]
  Norm["readings(text): NFD strip accents,\nlowercase, strip articles, numbers,\nLEADS prefixes & trailing 's'"]
  Exact{"Exact squeezed key\nin set.keys?"}
  MatchExact["RaroMatch (corrected = false)"]
  IsLegacy{"set.legacy === true?"}
  WordMatch{"byWords(): unambiguous\nwhole-word match\n(<= max(5, 2%))?"}
  TypoLen{"typed.length >= 5?"}
  Damerau{"Unique entry within\nDamerau-Levenshtein\n(1 edit >=5, 2 edits >=9)?"}
  MatchTypo["RaroMatch (corrected = true)"]

  MissUI["Shake input & show miss note\n(round stays open)"]
  PostMiss["POST /api/raro/miss (keepalive)\n-> ZINCRBY raro:miss:{q}"]

  HitUI["Animate Sounding depth chart\nPlay plop/sink/chime"]
  PostHit["POST /api/raro/hit (keepalive)\n-> ZINCRBY raro:hit:{q} & :day"]
  SubmitRound["onSubmit(match.points, { text })"]
  End(("End Round"))

  Start --> Empty
  Empty -->|"Yes"| ZeroPts --> End
  Empty -->|"No"| Norm --> Exact
  Exact -->|"Yes"| MatchExact --> HitUI
  Exact -->|"No"| IsLegacy
  IsLegacy -->|"No"| WordMatch
  IsLegacy -->|"Yes"| TypoLen
  WordMatch -->|"Yes"| MatchExact
  WordMatch -->|"No"| TypoLen
  TypoLen -->|"No"| MissUI
  TypoLen -->|"Yes"| Damerau
  Damerau -->|"Yes"| MatchTypo --> HitUI
  Damerau -->|"No"| MissUI

  MissUI --> PostMiss --> Start
  HitUI --> PostHit --> SubmitRound --> End
```

---

## 3. Server `daySet()` Resolution & Background Wikidata Refresh Activity (`lib/raro/source.ts`)

```mermaid
flowchart TD
  Start(("Start: daySet(day, q, defer)"))
  ValidCat{"isCategory(q)?"}
  ThrowErr["Throw Error (HTTP 503 / 400)"]
  CheckLegacy{"day < SCHEDULE_FROM\nand legacyData(q)?"}
  RetLegacy["Return legacyData(q)"]
  CheckMemo{"In-memory days.get(day/q)?"}
  RetMemo["Return memoized RaroSetData"]
  CheckRedis{"redis() configured?"}
  RetBundled["Memoize & return bundledData(q)\n(no Wikidata fetch)"]
  GetPin{"GET raro:pin:{day}:{q}\nexists?"}
  CurVer["currentVersion(q): read raro:v:{q}\n(seed bundled if missing/reset)"]
  CalcHits["earlierHits(q, day) =\nraro:hit:{q} minus raro:hit:{q}:{day}"]
  SetPinNX["SET raro:pin:{day}:{q} {v, hits}\nNX EX 259200"]
  WonPin{"NX succeeded?"}
  ReReadPin["GET winning pin from Redis"]
  ScheduleAfter{"defer provided?"}
  DeferTask["after(() => freshen(day, q, stale))"]
  LoadVer["loadVersion(q, pin.v) -> raro:set:{q}:{v}"]
  Blend["dayRows(version, pin.hits)\nblended prior + hits -> 1.0..10.0"]
  ReturnSet(("Return RaroSetData"))

  subgraph BG["Background after() freshen() — 45s budget"]
    direction TB
    IsStale{"stale === true?"}
    LockQ{"SET raro:lock:{q} NX EX 300?"}
    FetchWD["POST Wikidata SPARQL"]
    ValidSize{"entries >= 15 and\n>= 50% prev size?"}
    SaveWD["SET raro:set:w{ts} & raro:v\nEXPIRE old version 3d"]
    MarkTried["Update meta.tried = now\n(1h RETRY_MS backoff)"]
    UnlockQ["DEL raro:lock:{q}"]
    WarmLock{"SET raro:warm:{day} NX EX 3600?"}
    WarmTomorrow["Refresh tomorrow's stale\nWikidata questions until deadline"]
  end

  Start --> ValidCat
  ValidCat -->|"No"| ThrowErr
  ValidCat -->|"Yes"| CheckLegacy
  CheckLegacy -->|"Yes"| RetLegacy --> ReturnSet
  CheckLegacy -->|"No"| CheckMemo
  CheckMemo -->|"Yes"| RetMemo --> ReturnSet
  CheckMemo -->|"No"| CheckRedis
  CheckRedis -->|"No"| RetBundled --> ReturnSet
  CheckRedis -->|"Yes"| GetPin
  GetPin -->|"Yes"| LoadVer
  GetPin -->|"No"| CurVer --> CalcHits --> SetPinNX --> WonPin
  WonPin -->|"Yes"| ScheduleAfter
  WonPin -->|"No"| ReReadPin --> ScheduleAfter
  ScheduleAfter -->|"Yes"| DeferTask --> LoadVer
  ScheduleAfter -->|"No"| LoadVer
  LoadVer --> Blend --> ReturnSet

  DeferTask -.->|"async post-response"| IsStale
  IsStale -->|"Yes"| LockQ
  IsStale -->|"No"| WarmLock
  LockQ -->|"Yes"| FetchWD --> ValidSize
  LockQ -->|"No"| WarmLock
  ValidSize -->|"Yes"| SaveWD --> UnlockQ --> WarmLock
  ValidSize -->|"No / error"| MarkTried --> UnlockQ --> WarmLock
  WarmLock -->|"Yes"| WarmTomorrow
```

Related: [Use Case Diagram](./16-uml-use-case-diagram.md) · [Interaction Overview](./19-uml-interaction-overview.md) · [State Machines](./10-state-machines.md)
