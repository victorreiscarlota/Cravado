# UML Package Diagram — Codebase Modules & Dependency Rules

Shows Cravado's package hierarchy, layer boundaries, and allowed import directions across `app/`, `components/`, `games/`, `lib/`, `scripts/`, and `tests/`.

```mermaid
flowchart TD
  subgraph PkgApp["<<package>> app/ (Next.js 16 App Router)"]
    AppPages["app/pages\n(layout, page, tom..raro,\nranking, perfil, sobre, privacidade)"]
    AppAPI["app/api\n(players, ranking/me, ranking/submit,\nraro/set, raro/hit, raro/miss)"]
    AppMeta["app/metadata\n(robots, sitemap, opengraph-image,\nads.txt, icon.svg)"]
  end

  subgraph PkgComponents["<<package>> components/ (UI & Lifecycle Host)"]
    CompShell["GameShell & GamePage\n(Run host, Ruler, Share, AdSlot)"]
    CompChrome["Layout & Chrome\n(Header, SiteNav, ThemePicker,\nPreloader, PageTransition, NavLink)"]
    CompUser["Account, Profile & Ranking UI\n(Account, CloudSync, RankingSync,\nRankingOptIn, Profile, Medals)"]
    CompHome["HomeBoard\n(TodayPanel, GameBoard, GamePreview)"]
  end

  subgraph PkgGames["<<package>> games/ (10 Interactive Clients)"]
    GameUIs["games/{tom,cor,angulo,quantos,\nritmo,tempo,centro,medida,chegada}.tsx"]
    GameRaro["games/raro.tsx & raroScene.tsx\n(Combobox + Ocean Sounding SVG)"]
    GameUI["games/ui.tsx\n(RoundResult, TimerBar)"]
  end

  subgraph PkgLibClient["<<package>> lib/ — Client & Isomorphic Core"]
    LibRules["<<package>> lib/rules/\n(index, types, tom..raro — PURE)"]
    LibDaily["lib/daily.ts & lib/format.ts\n(PRNG, Brasília clock, closeness)"]
    LibConfig["lib/config.ts, lib/games.ts,\nlib/auth.ts, lib/site.ts"]
    LibStorage["lib/storage.ts, lib/cloud.ts,\nlib/profile.ts, lib/achievements.ts"]
    LibBrowser["lib/audio.ts, lib/haptics.ts,\nlib/theme.ts, lib/clock.ts,\nlib/played.ts, lib/share.ts"]
    LibRaroClient["lib/raro/questions.ts &\nlib/raro/schedule.ts (Client-Safe)"]
  end

  subgraph PkgLibServer["<<package>> lib/ — Server-Only ('server-only')"]
    LibRanking["lib/ranking.ts\n(Upstash Redis, Lua RECORD, readBoard)"]
    LibRaroServer["lib/raro/source.ts, wikidata.ts,\nrarity.ts, bundled.ts, misses.ts,\nsnapshot.json (385KB), curated lists"]
    LibSender["lib/sender.ts & lib/players.ts\n(SHA-256 IP hash, HLL key)"]
  end

  subgraph PkgOps["<<package>> scripts/ & tests/"]
    Scripts["scripts/\n(raro-snapshot.mjs, raro-misses.mjs)"]
    Tests["tests/\n(unit/, integration/, e2e/, support/)"]
  end

  AppPages --> CompShell & CompChrome & CompUser & CompHome & GameUIs & GameRaro
  AppPages -->|"only /ranking RSC"| LibRanking
  AppAPI --> LibRules & LibRanking & LibRaroServer & LibSender & LibDaily
  AppMeta --> LibConfig & LibGames

  CompShell --> LibDaily & LibStorage & LibBrowser & LibConfig
  CompUser --> LibStorage & LibConfig
  CompHome --> LibStorage & LibDaily & LibConfig
  CompChrome --> LibBrowser & LibConfig

  GameUIs --> CompShell & GameUI & LibRules & LibBrowser
  GameRaro --> CompShell & GameUI & LibRules & LibBrowser

  LibRules --> LibDaily & LibRaroClient & LibConfig
  LibRaroServer --> LibRanking & LibRaroClient & LibDaily
  LibStorage --> LibDaily & LibConfig

  Scripts -.->|"CLI maintenance"| LibRaroServer
  Tests -.->|"Vitest + Playwright"| AppAPI & LibRules & LibRanking & LibRaroServer & LibStorage
```

## Architectural Dependency Invariants

1. **No server imports in client packages**: `components/`, `games/`, and client `lib/` modules **never** import `lib/ranking.ts`, `lib/raro/source.ts`, or `lib/raro/snapshot.json` (enforced at build time via `import "server-only"`).
2. **Pure `lib/rules/` leaf package**: `lib/rules/*` imports only `lib/config.ts`, `lib/daily.ts`, `lib/format.ts`, and `lib/raro/{questions,schedule}.ts`—zero React, DOM, or I/O dependencies.
3. **Acyclic unidirectional flow**: `app/` → `components/` & `games/` → `lib/rules/` → `lib/daily.ts` & `lib/config.ts`.

Related: [Domain Class Model](./06-domain-class-model.md) · [C4 Frontend](./03-c4-components-frontend.md) · [C4 Backend](./04-c4-components-backend.md)
