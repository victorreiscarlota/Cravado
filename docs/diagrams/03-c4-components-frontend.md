# C4 Level 3 — Frontend Component Diagram

Maps the internal React component tree, hooks, client libraries, and browser APIs powering Cravado's UI.

```mermaid
flowchart TD
  subgraph Layout["Root Shell (app/layout.tsx)"]
    ThemeScript["Inline THEME_SCRIPT\n(pre-paint data-theme & intro)"]
    Preloader["Preloader\n(CSS-only first-visit intro)"]
    ClerkWrap["Optional ClerkProvider\n(when AUTH_ENABLED)"]
    Header["Header\n(Wordmark, SiteNav, SoundToggle,\nThemePicker, AccountButton)"]
    Main["PageTransition\n(React ViewTransition slide)"]
    Footer["Footer\n(Links + FeedbackButton)"]
    CloudSync["ClerkCloudSync\n(800ms debounced merge)"]
    RankingSync["RankingSync\n(submits done dailies, 30s retry)"]
  end

  subgraph Home["Home Page (app/page.tsx)"]
    TodayPanel["TodayPanel\n(Puzzle #, StepRuler, PlayersToday,\nStreak, Countdown)"]
    GameBoard["GameBoard\n(Daily rotation + lastGame featured +\n10 GameCard with GamePreview)"]
    HomeAd["AdSlot (slot='home')"]
  end

  subgraph GameHost["Game Page Host (GamePage + GameShell)"]
    GamePage["GamePage\n(Title, GameGlyph, folded about,\nAdSlot 'game', 9 other games)"]
    GameShell["GameShell\n(Intro / Playing / ResultPanel,\nDifficultySwitch, StepRuler,\nResultScale, CountUp, ShareButton)"]
    TenGames["10 Game Implementations\n(games/tom..raro.tsx)"]
    RaroScene["Raro Sounding Scene\n(games/raroScene.tsx)"]
  end

  subgraph ProfileRanking["Profile & Ranking Client UI"]
    Profile["Profile & Medals\n(30-day chart, 13 achievements,\nProfileEditor, Banner, Avatar)"]
    OptIn["RankingOptIn\n(GET/POST /api/ranking/me\n+ router.refresh)"]
  end

  subgraph ClientLibs["Client Core Libraries"]
    Clock["lib/clock.ts\n(useToday, useNowSeconds)"]
    Store["lib/storage.ts\n(useStore via useSyncExternalStore)"]
    Cloud["lib/cloud.ts\n(mergeStats, profileView)"]
    Audio["lib/audio.ts & lib/haptics.ts\n(Web Audio synth + vibrate)"]
    Rules["lib/rules/* & lib/daily.ts\n(PRNG, scoring, Raro suggest)"]
    Theme["lib/theme.ts\n(startViewTransition reveal)"]
    Played["lib/played.ts\n(once/day HLL beacon)"]
    Share["lib/share.ts\n(Web Share / Clipboard)"]
  end

  ClerkWrap --> Header & Main & Footer & CloudSync & RankingSync
  Main --> Home & GameHost & ProfileRanking

  GamePage --> GameShell
  GameShell --> TenGames
  TenGames --> RaroScene

  TodayPanel --> Clock & Store
  GameBoard --> Clock & Store
  GameShell --> Clock & Store & Rules & Played & Share
  TenGames --> Audio & Rules
  Profile --> Store & Cloud & OptIn
  CloudSync --> Store & Cloud
  RankingSync --> Store
  Header --> Theme & Audio
```

## Notable Frontend Patterns

- **Hydration-safe clock (`lib/clock.ts`)**: `useToday()` and `useNowSeconds()` return `null` on server/prerender via `useSyncExternalStore`, preventing build-time date mismatches under `cacheComponents: true`.
- **Adaptive navigation (`components/SiteNav.tsx`)**: Uses `IntersectionObserver` + `ResizeObserver` on `.nav-row` items rather than hardcoded pixel breakpoints, automatically collapsing into a popover when text grows up to `300%`.
- **Zero-rerender animation loops**: `games/chegada.tsx` (rolling ball), `games/tom.tsx` / `games/tempo.tsx` (`<Waves />` canvas), and `games/raroScene.tsx` (ocean depth weight) drive `requestAnimationFrame` via refs for silky 60–120 fps responsiveness.

Related: [Backend Components](./04-c4-components-backend.md) · [Domain Class Model](./06-domain-class-model.md) · [State Machines](./10-state-machines.md)
