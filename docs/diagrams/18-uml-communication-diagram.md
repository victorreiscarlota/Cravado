# UML Communication (Collaboration) Diagrams

Emphasizes the structural links between collaborating runtime objects and the hierarchical numbering (`1:`, `1.1:`, `2:`, `2.1:`) of messages exchanged across those links.

---

## 1. Daily Completion, Verified Ranking & Cloud Sync Collaboration

```mermaid
flowchart LR
  P([":Player"])
  GS[":GameShell"]
  LS[":LocalStore\n(cravado:v2)"]
  PL[":PlayersAPI\n(/api/players)"]
  CS[":ClerkCloudSync"]
  RS[":RankingSync"]
  SubAPI[":SubmitAPI\n(/api/ranking/submit)"]
  Rules[":RulesEngine\n(scoreDaily)"]
  Clerk[":ClerkAPI"]
  Redis[":UpstashRedis"]

  P -->|"1: completeRound(score, answer)"| GS
  GS -->|"1.1: saveDailyRounds(rounds, answers, done)"| LS
  GS -->|"1.2: markPlayed(anonUuid)"| PL
  PL -->|"1.2.1: PFADD pl:day:{day}"| Redis

  LS -->|"2: notifyStoreChange()"| CS
  CS -->|"2.1: mergeStats() [after 800ms]"| Clerk

  LS -->|"3: notifyUnsentDaily()"| RS
  RS -->|"3.1: POST {slug, diff, day, answers}"| SubAPI
  SubAPI -->|"3.1.1: auth() -> userId"| Clerk
  SubAPI -->|"3.1.2: limit(rk:rl:userId)"| Redis
  SubAPI -->|"3.1.3: scoreDaily(slug, diff, day, answers)"| Rules
  SubAPI -->|"3.1.4: EVAL RECORD (atomic Lua)"| Redis
  SubAPI -->|"3.2: 200 {added, total}"| RS
  RS -->|"3.3: markDailySent(slug, diff, day)"| LS
```

---

## 2. Raro Daily Pinning, Background Wikidata Refresh & Telemetry Collaboration

```mermaid
flowchart LR
  UI[":RaroGame"]
  Eng[":RaroRules\n(buildSet / suggest / findAnswer)"]
  CDN[":VercelCDN"]
  SetAPI[":RaroSetAPI\n(/api/raro/set)"]
  Src[":RaroSource\n(server-only)"]
  HitAPI[":RaroHitAPI\n(/api/raro/hit)"]
  MissAPI[":RaroMissAPI\n(/api/raro/miss)"]
  Redis[":UpstashRedis"]
  WD[":WikidataSPARQL"]

  UI -->|"1: prefetch(targets, day)"| CDN
  CDN -->|"1.1 [MISS]: GET ?d=day&c=q"| SetAPI
  SetAPI -->|"1.1.1: daySet(day, q, after)"| Src
  Src -->|"1.1.2: GET/SET NX raro:pin & loadVersion"| Redis
  Src -->|"1.2 [async after()]: lock + fetchWikidata()"| WD
  Src -->|"1.2.1: SET raro:set:w{ts} & warm tomorrow"| Redis

  UI -->|"2: suggest(set, typed) & findAnswer(set, text)"| Eng
  UI -->|"3a [hit]: POST {category, id}"| HitAPI
  HitAPI -->|"3a.1: verify id in daySet()"| Src
  HitAPI -->|"3a.2: ZINCRBY raro:hit:{q} & :day"| Redis

  UI -->|"3b [miss]: POST {category, text}"| MissAPI
  MissAPI -->|"3b.1: confirm unknown in daySet()"| Src
  MissAPI -->|"3b.2: ZINCRBY raro:miss:{q} (trim 1000)"| Redis
```

Related: [Sequence: Gameplay & Sync](./08-sequence-gameplay-and-sync.md) · [Sequence: Raro Pipeline](./09-sequence-raro-pipeline.md) · [Interaction Overview](./19-uml-interaction-overview.md)
