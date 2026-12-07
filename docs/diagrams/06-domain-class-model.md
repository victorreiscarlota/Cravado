# Domain Class & Module Dependency Diagram

UML class diagram of Cravado's core TypeScript interfaces, shared game-engine contracts, storage/sync models, ranking models, and Raro data pipeline types.

```mermaid
classDiagram
  direction LR

  class Rules~T, A, C~ {
    <<interface>>
    +makeTarget(rng, difficulty, index, day?) T
    +load?(target, day, context) Promise~C~
    +score(target, answer, difficulty, context?) number
    +parse(raw) A | null
  }

  class GameImpl~T, A~ {
    <<interface>>
    +makeTarget(rng, difficulty, index, day?) T
    +prefetch?(targets, day) void
    +Round: ComponentType~RoundProps~
  }

  class GameShell~T, A~ {
    +slug: GameSlug
    +impl: GameImpl~T, A~
    -run: Run~T~ | null
    -finished: Finished | null
    +startDaily()
    +startPractice()
    +handleSubmit(score, answer)
    +handleNext()
  }

  class GameMeta {
    +slug: GameSlug
    +name: string
    +short: string
    +about: string
    +colorVar: string
  }

  class ScoreContext {
    <<interface>>
    +raroSet(category, day) Promise~RaroSet~
  }

  class RulesRegistry {
    +RULES: Record~GameSlug, Rules~
    +makeDailyTargets(slug, difficulty, day) Target[]
    +scoreDaily(slug, difficulty, day, rawAnswers, ctx) Promise~ScoredDaily~
  }

  class RaroSetData {
    +category: CategoryId
    +version: string
    +entries: SetRow[]
  }

  class RaroSet {
    +category: CategoryId
    +version: string
    +legacy: boolean
    +entries: RaroEntry[]
    +keys: Map~string, number~
    +spellings: string[][]
    +forms: string[][]
    +flat: string[][]
    +hay: string[]
  }

  class RaroSource {
    <<server-only>>
    -days: Map~string, RaroSetData~
    -versions: Map~string, Version~
    +daySet(day, question, defer?) Promise~RaroSetData~
    +countHit(question, id, day) Promise~void~
    +fetchWikidata(question, timeoutMs) Promise~StoredEntry[]~
    +refresh(question, deadline) Promise~boolean~
  }

  class RankingStore {
    <<server-only>>
    +MIN_GAME_DAYS: 5
    +MIN_ALL_DAYS: 10
    +redis() Redis | null
    +recordDaily(db, userId, slug, diff, day, total) Promise~RecordResult~
    +readBoard(db, key, limit, viewer) Promise~BoardResult~
    +anonName(userId) string
    +isOptedIn(db, userId) Promise~boolean~
    +setOptIn(db, userId, optIn) Promise~void~
  }

  class LocalStore {
    +daily: Record~GameSlug, DailyByDiff~
    +practice: Record~GameSlug, PracticeByDiff~
    +prefs: UserPrefs
    +saveDailyRounds(slug, diff, day, rounds, answers, done)
    +markDailySent(slug, diff, day)
    +recordPractice(slug, diff, total)
  }

  class CloudStats {
    +v: 1
    +totals: Record~string, ComboTotals~
    +recent: Record~string, string~
    +bestStreak: number
    +ace: boolean
    +mergeStats(local, cloud) CloudStats
    +sameStats(a, b) boolean
    +profileView(local, cloud) ProfileSummary
  }

  class AudioEngine {
    -ctx: AudioContext
    +Voice: AdditiveSynth
    +playTone(freq, ms)
    +pluck(freq)
    +tick()
    +sequence(events)
    +roll(duration)
    +chime(score)
  }

  GameShell --> GameImpl : hosts
  GameShell --> LocalStore : persists runs
  GameShell --> GameMeta : reads metadata
  GameImpl ..> Rules : shares makeTarget & score
  RulesRegistry --> Rules : dispatches by slug
  RulesRegistry ..> ScoreContext : resolves RaroSet
  RaroSource --> RaroSetData : pins & returns
  RaroSetData ..> RaroSet : buildSet()
  ScoreContext --> RaroSource : server loads daySet()
  RankingStore ..> RulesRegistry : records verified total
  LocalStore ..> CloudStats : merges into Clerk metadata
  GameImpl ..> AudioEngine : synthesizes feedback
```

## Concrete Game Rules Hierarchy (All 10 Games)

```mermaid
classDiagram
  direction TB

  class Rules~T, A, C~ {
    <<interface>>
    +makeTarget(rng, difficulty, index, day?) T
    +load?(target, day, context) Promise~C~
    +score(target, answer, difficulty, context?) number
    +parse(raw) A | null
  }

  class TomRules {
    +target: freq (Hz)
    +metric: cents (grace 10c)
  }
  class CorRules {
    +target: HSL color
    +metric: CIEDE2000 deltaE (grace 1)
  }
  class AnguloRules {
    +target: deg (0..360)
    +metric: angleDiff (grace 1 deg)
  }
  class QuantosRules {
    +target: dots & count n
    +metric: ln(answer/target) (grace 0.03)
  }
  class RitmoRules {
    +target: bpm, grid, hits[]
    +metric: mean ms error (grace 15ms)
  }
  class TempoRules {
    +target: ms duration
    +metric: pct error (grace 2 pct)
  }
  class CentroRules {
    +target: arc cx, cy, r
    +metric: pct of radius (grace 1.5u)
  }
  class MedidaRules {
    +target: len, showDeg, answerDeg
    +metric: log pct error
  }
  class ChegadaRules {
    +target: visibleMs, hiddenMs, rev
    +metric: pct of hiddenMs (grace 3 pct)
  }
  class RaroRules {
    +target: CategoryId
    +load(): Promise~RaroSet~
    +suggest(set, text, limit) Suggestion[]
    +findAnswer(set, text) RaroMatch | null
  }

  Rules <|.. TomRules
  Rules <|.. CorRules
  Rules <|.. AnguloRules
  Rules <|.. QuantosRules
  Rules <|.. RitmoRules
  Rules <|.. TempoRules
  Rules <|.. CentroRules
  Rules <|.. MedidaRules
  Rules <|.. ChegadaRules
  Rules <|.. RaroRules
```

## Key Dependency Rules

1. **`lib/rules/*` has zero React, DOM, or server imports**, allowing identical execution in client game components and `/api/ranking/submit`.
2. **`RaroSource` and `RankingStore` are marked `<<server-only>>`** via `import "server-only"`, creating a compile-time barrier against bundling Redis credentials or `snapshot.json` into browser code.
3. **`GameImpl<T, A>` plugs into `GameShell<T, A>`**, so adding an 11th game requires zero changes to session persistence, daily seeding, sharing, ranking sync, or AdSense placement.

Related: [Frontend Components](./03-c4-components-frontend.md) · [Backend Components](./04-c4-components-backend.md) · [ADR-0003](../decisions/0003-deterministic-date-seeded-daily-challenges.md)
