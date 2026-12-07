# Data Architecture & Entity-Relationship Diagram

Complete data model spanning **Browser Storage**, **Clerk Account Metadata**, and **Upstash Redis Keyspace** (no SQL/relational database is used).

```mermaid
erDiagram
  BROWSER_STORAGE ||--o{ LOCAL_DAILY_RUN : "daily[slug][diff][day]"
  BROWSER_STORAGE ||--o{ LOCAL_PRACTICE : "practice[slug][diff]"
  BROWSER_STORAGE ||--|| BROWSER_PREFS : "prefs + standalone keys"

  CLERK_ACCOUNT ||--o| CLOUD_STATS : "unsafeMetadata.cravado"
  CLERK_ACCOUNT ||--o| USER_PROFILE : "unsafeMetadata.perfil"

  UPSTASH_REDIS ||--o{ RK_DAY_BOARD : "rk:day:{day}:{diff}:{board}"
  UPSTASH_REDIS ||--o{ RK_AVG_BOARD : "rk:avg:{diff}:{board}"
  UPSTASH_REDIS ||--o{ RK_USER_HASH : "rk:u:{userId}"
  UPSTASH_REDIS ||--|| RK_OPTIN_SET : "rk:optin"
  UPSTASH_REDIS ||--o{ RARO_META : "raro:v:{q}"
  UPSTASH_REDIS ||--o{ RARO_SET_VERSION : "raro:set:{q}:{id}"
  UPSTASH_REDIS ||--o{ RARO_DAY_PIN : "raro:pin:{day}:{q}"
  UPSTASH_REDIS ||--o{ RARO_HITS_ZSET : "raro:hit:{q} & :day"
  UPSTASH_REDIS ||--o{ RARO_MISSES_ZSET : "raro:miss:{q}"
  UPSTASH_REDIS ||--o{ RARO_LOCKS : "raro:lock:{q} & raro:warm:{day}"
  UPSTASH_REDIS ||--o{ PLAYERS_HLL : "pl:day:{day}"
  UPSTASH_REDIS ||--o{ RATE_LIMIT_WINDOW : "rk:rl | pl:rl | raro:rl*"

  LOCAL_DAILY_RUN {
    string day "YYYY-MM-DD (America/Sao_Paulo)"
    number_array rounds "5 round scores (0..10)"
    boolean done "true when 5 rounds completed"
    json_array answers "raw round answers for server re-score"
    boolean sent "true after /api/ranking/submit ack"
  }

  LOCAL_PRACTICE {
    int plays "completed practice runs"
    number best "highest practice total (0..50)"
  }

  BROWSER_PREFS {
    string difficulty "facil | dificil"
    string lastGame "featured card on home"
    string theme "cravado:theme (1 of 18)"
    string sound "cravado:sound (muted)"
    string anonId "cravado:anon (UUID for HLL)"
    string playedDay "cravado:played (dedupe /api/players)"
  }

  CLOUD_STATS {
    int v "schema version (1)"
    json totals "combo -> {n, sum, best, last}"
    json recent "combo -> 'dayIdx:tenths,...' (60d)"
    int bestStreak "all-time daily streak"
    boolean ace "achieved a 10.0 round"
  }

  USER_PROFILE {
    string bio "short player bio"
    string city "optional city"
    string banner "1 of 7 game-themed covers"
    string tint "accent tint"
    string avatar "photo | jogo"
    string favorite "favorite GameSlug glyph"
    string badge "featured medal id"
  }

  RK_DAY_BOARD {
    string userId "Clerk userId (ZSET member)"
    int score "tenths of a point (0..500 or daily sum)"
    int ttl "45 days (3888000s)"
  }

  RK_AVG_BOARD {
    string userId "Clerk userId (ZSET member)"
    float avgTenths "t / n once n >= 5 (game) or 10 (all)"
  }

  RK_USER_HASH {
    int diff_game_n "dailies played in combo"
    int diff_game_t "sum of tenths in combo"
    int diff_all_n "total dailies across games"
    int diff_all_t "sum of tenths across games"
  }

  RK_OPTIN_SET {
    string userId "SET member opting into real name/photo"
  }

  RARO_META {
    string id "b{hash} or w{timestamp36}"
    string source "list | wikidata"
    int at "epoch ms stored"
    boolean fetched "true if from live Wikidata"
    int size "entry count"
    int tried "optional last failed fetch ms"
  }

  RARO_SET_VERSION {
    string source "list | wikidata"
    json entries "[id, pop, name, ...aliases][]"
    int ttl "none while active; 3d once replaced"
  }

  RARO_DAY_PIN {
    string v "pinned version id"
    json hits "earlier-day answer hit counts map"
    int ttl "3 days (259200s)"
  }

  RARO_HITS_ZSET {
    string answerId "ZSET member"
    int count "times players gave this answer"
    int dayTtl "3 days on raro:hit:{q}:{day}"
  }

  RARO_MISSES_ZSET {
    string normalizedText "ZSET member (<= 60 chars)"
    int count "frequency (trimmed to top 1000)"
  }

  PLAYERS_HLL {
    string anonUuid "HyperLogLog element"
    int ttl "3 days (259200s)"
  }
```

## Storage Ownership & Consistency Guarantees

| Store | Authoritative For | Consistency Model | Size / Retention Bound |
| --- | --- | --- | --- |
| `localStorage` (`cravado:v2`) | Guest progress, in-progress daily rounds, raw answers before submit | Synchronous single-device, cross-tab via `storage` event | Bounded by browser quota |
| Clerk `unsafeMetadata` | Cross-device personal stats summary & profile customization | Eventual (800ms debounced monotonic `mergeStats()`) | ~1–2 KB (60-day rolling `recent` window) |
| Upstash Redis (`rk:*`) | Global daily & all-time rankings, opt-in identity flag | **Strong atomic** via Lua `RECORD` (`ZADD NX`) | Day boards expire in 45d; averages persistent |
| Upstash Redis (`raro:*`) | Daily-pinned Raro sets, Wikidata cache versions, hit/miss stats | **Immutable per day** via `SET NX` pin | Pins & replaced versions expire in 3d; misses capped at 1000 |
| Upstash Redis (`pl:*`) | Daily unique player counter | Probabilistic HyperLogLog (~0.81% error) | ~12 KB/day, expires in 3d |

Related: [ADR-0004](../decisions/0004-client-first-storage-and-optional-clerk-cloud-sync.md) · [ADR-0005](../decisions/0005-server-verified-ranking-with-upstash-redis-lua.md) · [ADR-0007](../decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md)
