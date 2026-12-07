# UML Composite Structure Diagram — Internal Runtime Wiring of `GameShell`

Shows the internal parts, ports, callback bindings, imperative animation refs, and external interfaces inside the `GameShell` runtime container when hosting a game (illustrated with `TomGame` and `RaroGame`).

```mermaid
flowchart LR
  subgraph Shell["<<component>> GameShell~T, A~ (components/GameShell.tsx)"]
    direction TB
    PortSlug(["<<port>> slug & impl: GameImpl"])
    StateMgr["Run & Finished State\n(run, finished, stageRef)"]
    ClockPort["useToday() Clock Hook"]
    StorePort["useStore() LocalStorage Port"]
    Chrome["Shell UI Parts\n(DifficultySwitch, StepRuler,\nResultScale, CountUp, ShareButton,\nCountdown, AdSlot 'result')"]

    subgraph ActiveRound["<<part>> impl.Round (Active Game Instance)"]
      direction TB
      TomPart["Example A: TomGame\n- Voice (5-partial Web Audio synth)\n- Waves canvas (rAF + outputLevel)\n- Hold-pad pointer + Arrow keys"]
      RaroPart["Example B: RaroGame\n- useRaroSet() cache Map\n- useDeferredValue + suggest()\n- Sounding SVG (rAF lead weight)\n- reportHit() / reportMiss()"]
    end

    PortSlug --> StateMgr
    ClockPort -->|"today: YYYY-MM-DD"| StateMgr
    StorePort <-->|"read daily / saveDailyRounds()"| StateMgr
    StateMgr -->|"props: target, difficulty, day, isLast"| ActiveRound
    ActiveRound -->|"callback: onSubmit(score, answer)"| StateMgr
    ActiveRound -->|"callback: onNext()"| StateMgr
    StateMgr --> Chrome
  end

  subgraph BrowserPorts["Browser Platform Interfaces"]
    WebAudio["Web Audio API\n(AudioContext, Oscillator,\nConvolver, Analyser)"]
    LS["window.localStorage\n(cravado:v2, cravado:anon)"]
    NavShare["Web Share / Clipboard API"]
    Vibrate["navigator.vibrate()"]
  end

  subgraph ServerPorts["HTTP API Interfaces"]
    PlayersEP["POST /api/players"]
    RaroSetEP["GET /api/raro/set"]
    RaroHitMissEP["POST /api/raro/hit & /miss"]
    RankingSync["Headless RankingSync\n-> POST /api/ranking/submit"]
    CloudSync["Headless ClerkCloudSync\n-> Clerk unsafeMetadata"]
  end

  TomPart -->|"playTone / Voice"| WebAudio
  TomPart -->|"haptic feedback"| Vibrate
  RaroPart -->|"plop / sink / chime"| WebAudio
  RaroPart -->|"prefetch & loadSet"| RaroSetEP
  RaroPart -->|"keepalive telemetry"| RaroHitMissEP

  StorePort <--> LS
  Chrome -->|"markPlayed()"| PlayersEP
  Chrome -->|"shareResult()"| NavShare
  LS -.->|"reactive useStore()"| RankingSync & CloudSync
```

## Internal Connector Contracts

- **Narrow host-to-game interface (`RoundProps<T, A>`)**: Every game receives `{ target, difficulty, day, isLast, onSubmit, onNext }` and never touches `localStorage`, Clerk, or `/api/ranking/submit` directly.
- **Imperative side-channels**: High-frequency animation loops (`Waves` canvas, `Chegada` ball transform, `Sounding` lead weight) bind directly to DOM/SVG refs and `AudioContext` without passing through React state.
- **Decoupled sync bus**: `GameShell` writes finished runs to `localStorage`; `RankingSync` and `ClerkCloudSync` subscribe independently via `useStore()`, ensuring network latency never blocks gameplay.

Related: [Frontend Components](./03-c4-components-frontend.md) · [State Machines](./10-state-machines.md)
