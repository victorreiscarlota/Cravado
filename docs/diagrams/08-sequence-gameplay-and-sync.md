# Sequence Diagrams — Gameplay, Cloud Sync, Server-Verified Ranking & Opt-In

Three core end-to-end runtime flows covering page boot/gameplay, atomic ranking submission, and `/ranking` rendering with opt-in identity.

---

## 1. Daily Gameplay, Local Persistence, Cloud Sync & Daily Player Beacon

```mermaid
sequenceDiagram
  autonumber
  actor Player as Player (Browser)
  participant Head as Inline THEME_SCRIPT
  participant Shell as GameShell + GameImpl
  participant LS as localStorage (cravado:v2)
  participant PlayersAPI as POST /api/players
  participant CloudSync as ClerkCloudSync (800ms)
  participant Clerk as Clerk unsafeMetadata

  Player->>Head: Navigate to /tom (or any game)
  Head->>Head: Set html[data-theme], theme-color, data-intro before first paint
  Shell->>LS: Read daily[slug][diff][today] via useStore()
  Shell->>Shell: dailyRng(slug, diff, today) -> 5 deterministic targets
  loop Rounds 1 to 5
    Player->>Shell: Submit perceptual input (audio/SVG/slider/text)
    Shell->>Shell: Score via lib/rules/{slug}.ts
    Shell->>LS: saveDailyRounds(rounds, answers, done=i===5)
  end
  Shell->>PlayersAPI: POST { id: cravado:anon } (once per Brasília day)
  PlayersAPI-->>Shell: 204 No Content (PFADD pl:day:{day})
  opt Player is signed in (AUTH_ENABLED)
    LS-->>CloudSync: Store change triggers 800ms debounce
    CloudSync->>CloudSync: mergeStats(local, clerk.cravado)
    alt !sameStats(merged, current)
      CloudSync->>Clerk: user.updateMetadata({ cravado: merged })
    end
  end
```

---

## 2. Server-Verified Ranking Submission (Zero-Trust Scoring + Atomic Lua)

```mermaid
sequenceDiagram
  autonumber
  participant LS as localStorage (cravado:v2)
  participant RSync as RankingSync (Client)
  participant API as POST /api/ranking/submit
  participant Clerk as Clerk auth()
  participant RL as Upstash Ratelimit (rk:rl)
  participant Rules as scoreDaily() (lib/rules)
  participant Redis as Upstash Redis (Lua RECORD)

  LS-->>RSync: Detects done=true, sent=false daily (today or yesterday)
  RSync->>API: POST { slug, difficulty, day, answers }
  API->>Clerk: auth() -> userId
  alt Not signed in
    API-->>RSync: 401 signed-out
  end
  API->>RL: limit(userId) [30 req / 1 min]
  API->>API: Check day === today || day === (now - 1h)
  alt Outside 1h post-midnight Brasília grace window
    API-->>RSync: 410 too-late (RSync marks sent to stop retrying)
  end
  API->>Rules: scoreDaily(slug, difficulty, day, answers, { raroSet })
  Note over Rules: Rebuilds exact 5 targets from date seed<br/>Parses & validates every answer, computes total (0..500 tenths)
  Rules-->>API: { total }
  API->>Redis: EVAL RECORD [dayGame, dayAll, userHash, avgGame, avgAll]
  Note over Redis: ZADD NX dayGame -> if new: EXPIRE 45d,<br/>ZINCRBY dayAll, HINCRBY .n/.t, update avg if n>=5 / all>=10
  Redis-->>API: [added, storedTotal]
  API-->>RSync: 200 { added, total }
  RSync->>LS: markDailySent(slug, difficulty, day)
```

---

## 3. Leaderboard Read (`/ranking`) & Opt-In Identity Toggle

```mermaid
sequenceDiagram
  autonumber
  actor Viewer as Visitor / Signed-In Player
  participant Page as app/ranking/page.tsx (RSC)
  participant Redis as Upstash Redis
  participant Cache as lookupPlayers ('use cache' minutes)
  participant Clerk as Clerk getUserList()
  participant OptIn as POST /api/ranking/me

  Viewer->>Page: GET /ranking?jogo=raro&nivel=facil
  Page-->>Viewer: Stream instant Suspense shell ("Carregando o ranking")
  Page->>Page: await connection() + auth() -> viewerId
  Page->>Redis: ZRANGE key 0 49 REV WITHSCORES
  Page->>Redis: SMISMEMBER rk:optin [...topIds, viewerId]
  opt Viewer not in top 50
    Page->>Redis: ZSCORE key viewerId + ZCOUNT key (score+eps) +inf
  end
  Page->>Cache: lookupPlayers(only opted-in userIds)
  alt Cache MISS
    Cache->>Clerk: users.getUserList({ userId: optedInIds })
    Clerk-->>Cache: Names, photos & favorite game glyphs
  end
  Cache-->>Page: Player profiles map
  Note over Page: Non-opted-in rows render anonName(userId)<br/>("Jogador 1000".."Jogador 9999") with no photo
  Page-->>Viewer: Stream completed ranking board

  opt Viewer clicks "Mostrar meu nome"
    Viewer->>OptIn: POST { optIn: true }
    OptIn->>Redis: SADD rk:optin userId (or SREM if false)
    OptIn-->>Viewer: 200 { optIn: true } -> router.refresh()
  end
```

Related: [Raro Pipeline Sequence](./09-sequence-raro-pipeline.md) · [State Machines](./10-state-machines.md) · [ADR-0005](../decisions/0005-server-verified-ranking-with-upstash-redis-lua.md) · [ADR-0006](../decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md)
