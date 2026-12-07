# UML Object Diagram — Concrete Runtime Instance Snapshot

Snapshots actual runtime object instances and their concrete field values during a live **Raro** daily challenge on `2026-12-07` (`Puzzle #8`, `facil` mode, Round 4: `lua`).

```mermaid
classDiagram
  direction TB

  class runInstance["run : Run~RaroTarget~"] {
    id = 1733588400000
    mode = "daily"
    difficulty = "facil"
    day = "2026-12-07"
    targets = [aves, capital-europa, instrumentos, lua, dinossauro]
    scores = [7.4, 8.9, 6.2]
    answers = [{text:"Sabiá"}, {text:"Vaduz"}, {text:"Bandolim"}]
    index = 3
  }

  class setDataInstance["setData : RaroSetData"] {
    category = "lua"
    version = "b794ycm"
    entries = 150 rows (most common first)
  }

  class builtSetInstance["set : RaroSet"] {
    category = "lua"
    version = "b794ycm"
    legacy = false
    entries_length = 150
    keys_size = 412 squeezed spellings
  }

  class matchInstance["hit : RaroMatch"] {
    id = "Q3169"
    name = "Encélado"
    points = 6.8
    depth = 0.644
    index = 41
    corrected = false
  }

  class redisPinInstance["raro:pin:2026-12-07:lua : Pin"] {
    v = "b794ycm"
    hits = { Q405: 14, Q2565: 6 }
    ttl = 259200s (3 days)
  }

  class redisMetaInstance["raro:v:lua : Meta"] {
    id = "wmxdhpbga"
    source = "wikidata"
    at = 1796661180000
    fetched = true
    size = 196
  }

  class localDailyInstance["store.daily.raro.facil['2026-12-07'] : DailyEntry"] {
    rounds = [7.4, 8.9, 6.2, 6.8]
    done = false
    answers = [4 RaroAnswer objects]
    sent = false
  }

  class rankingEntryInstance["row : Entry (on /ranking)"] {
    userId = "user_2abc..."
    score = 374 (37.4 pts in tenths)
    rank = 1
    named = false
    displayName = "Jogador 4821"
  }

  runInstance --> setDataInstance : loaded via GET /api/raro/set
  setDataInstance --> builtSetInstance : buildSet() cached in WeakMap
  builtSetInstance --> matchInstance : findAnswer(set, "encelado")
  runInstance --> localDailyInstance : saveDailyRounds() after round 4
  setDataInstance ..> redisPinInstance : pinned on server for 2026-12-07
  redisPinInstance ..> redisMetaInstance : tomorrow (2026-12-08) will pin wmxdhpbga
  localDailyInstance ..> rankingEntryInstance : after round 5 -> /api/ranking/submit
```

## Snapshot Highlights

- **Version pinning in action**: Even though `raro:v:lua` has already been refreshed in the background to live Wikidata version `wmxdhpbga` (`196` entries), `raro:pin:2026-12-07:lua` remains pinned to `b794ycm` (`150` entries) so every player on `2026-12-07` and `scoreDaily()` score `"Encélado"` at the exact same `6.8` points.
- **Anonymous-by-default ranking**: When this run finishes Round 5 and syncs via `/api/ranking/submit`, the player appears on `/ranking` as `"Jogador 4821"` (`named = false`) until they enable `"Mostrar meu nome"`.

Related: [Domain Class Model](./06-domain-class-model.md) · [Data & ER Storage](./07-data-er-storage.md)
