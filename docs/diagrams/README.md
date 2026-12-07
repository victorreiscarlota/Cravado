# Cravado — Architectural & UML 2.5 Diagrams Catalog

Complete suite of **20 standalone architectural diagram documents** covering the full **C4 Model**, **UML 2.5 Structural Diagrams**, **UML 2.5 Behavioral & Interaction Diagrams**, **Data/ER**, **Security**, and **CI/CD**. Every diagram is written in GitHub-native [Mermaid](https://mermaid.js.org/) so it renders live on GitHub, in IDEs, and in Markdown previews.

Pair these views with [`docs/architecture.md`](../architecture.md) and the **MADR 4.0** decision records in [`docs/decisions/`](../decisions/README.md).

## 1. C4 Architecture & Infrastructure Views

| # | Diagram | Standard View | What It Covers |
| --- | --- | --- | --- |
| 01 | [C4 System Context](./01-c4-system-context.md) | C4 Level 1 | Actors (Guest, Signed-In, Maintainer, Crawlers), Cravado system, Clerk, Upstash Redis, Wikidata, AdSense, Vercel Analytics |
| 02 | [C4 Containers](./02-c4-containers.md) | C4 Level 2 | Browser runtime, Vercel Edge/CDN, Next.js 16 Serverless Container, isomorphic rules vs `"server-only"` barrier, external stores |
| 03 | [C4 Frontend Components](./03-c4-components-frontend.md) | C4 Level 3 / UML Component | `RootLayout`, `Header`, `SiteNav`, `ThemePicker`, `GameShell`, 10 mini-games, `Profile`, `CloudSync`, `RankingSync`, Web Audio |
| 04 | [C4 Backend Components](./04-c4-components-backend.md) | C4 Level 3 / UML Component | `proxy.ts`, `/ranking` RSC (`connection()` + `"use cache"`), all 7 API routes, pure `lib/rules/*`, `"server-only"` Redis/Wikidata layer |
| 05 | [Deployment & Infrastructure](./05-deployment-infrastructure.md) | UML Deployment | Production (`master`), Preview (`develop`/PRs), Zero-Secrets CI, Local Dev, CDN headers, managed SaaS services |
| 11 | [Security & Trust Boundaries](./11-security-trust-boundaries.md) | Threat / Trust Model | Untrusted browser vs Edge/Proxy vs Trusted Server-Only zone, rate limits (userId & SHA-256 IP), zero-trust scoring, PII minimization |
| 12 | [CI/CD & Release Pipeline](./12-cicd-release-pipeline.md) | Delivery Pipeline | `feat/*` → `develop` CI (lint/typegen/tsc/Vitest coverage/Playwright) → `release-gate.yml` → `master` → Vercel Prod + post-deploy warm-up |

## 2. UML 2.5 Structural Diagrams & Data Model

| # | Diagram | UML / Data View | What It Covers |
| --- | --- | --- | --- |
| 06 | [Domain Class & Module Model](./06-domain-class-model.md) | **UML Class Diagram** (×2) | Core contracts (`Rules<T,A,C>`, `GameImpl`, `GameShell`, `RaroSet`/`RaroSource`, `RankingStore`, `LocalStore`, `CloudStats`, `AudioEngine`) + all 10 concrete `Rules` implementations |
| 07 | [Data Architecture & ER](./07-data-er-storage.md) | **ER Diagram** | `localStorage` (`cravado:v2`), Clerk `unsafeMetadata` (`cravado` + `perfil`), and full 16-pattern Upstash Redis keyspace with TTLs |
| 13 | [Package Diagram](./13-uml-package-diagram.md) | **UML Package Diagram** | Package hierarchy (`app/`, `components/`, `games/`, `lib/rules/`, `lib/raro/`, server-only `lib/`, `scripts/`, `tests/`) and acyclic dependency rules |
| 14 | [Object Diagram](./14-uml-object-diagram.md) | **UML Object Diagram** | Concrete runtime instance snapshot during a live `2026-12-07` Raro daily run (`Run`, `RaroSetData`, `RaroSet`, `RaroMatch`, Redis `Pin` vs `Meta`, `DailyEntry`, `Entry`) |
| 15 | [Composite Structure Diagram](./15-uml-composite-structure.md) | **UML Composite Structure** | Internal runtime wiring, ports, callbacks, imperative `rAF`/Web Audio refs, and HTTP/storage connectors inside `GameShell` hosting `TomGame` & `RaroGame` |

## 3. UML 2.5 Behavioral Diagrams

| # | Diagram | UML View | What It Covers |
| --- | --- | --- | --- |
| 16 | [Use Case Diagram](./16-uml-use-case-diagram.md) | **UML Use Case Diagram** | All 6 actors (Guest, Signed-In, Maintainer, Crawler, Clerk, Wikidata) and 19 use cases (`UC-01`..`UC-19`) with `<<include>>` and `<<extend>>` relationships |
| 17 | [Activity Diagrams](./17-uml-activity-diagrams.md) | **UML Activity Diagrams** (×3) | Control flows with decision diamonds & parallel forks: (1) Daily play & sync, (2) Raro answer matching & hit/miss loop, (3) Server `daySet()` pinning & `after()` Wikidata refresh |
| 10 | [State Machine Diagrams](./10-state-machines.md) | **UML State Machine Diagrams** (×3) | `GameShell` session lifecycle, Raro Wikidata version & daily pin lifecycle, and `RankingSync` retry/discard states |

## 4. All 4 UML 2.5 Interaction Diagrams

| # | Diagram | UML Interaction View | What It Covers |
| --- | --- | --- | --- |
| 08 | [Gameplay, Sync & Ranking Flows](./08-sequence-gameplay-and-sync.md) | **UML Sequence Diagrams** (×3) | Daily gameplay + `localStorage` + `ClerkCloudSync`, zero-trust `/api/ranking/submit` + Lua `RECORD`, `/ranking` SSR + `rk:optin` toggle |
| 09 | [Raro Wikidata & Feedback Pipeline](./09-sequence-raro-pipeline.md) | **UML Sequence Diagrams** (×2) | Multi-tier CDN/Map/Redis `NX` pinning + `after()` Wikidata refresh + next-day warm-up; autocomplete matching & hit/miss loops |
| 18 | [Communication Diagrams](./18-uml-communication-diagram.md) | **UML Communication Diagrams** (×2) | Hierarchical numbered message exchanges (`1:`, `1.1:`, `2:`, `3.1:`…) across object links for Daily/Ranking/CloudSync and Raro Pinning/Telemetry |
| 19 | [Interaction Overview Diagram](./19-uml-interaction-overview.md) | **UML Interaction Overview** | Macro activity flow composing all 5 sequence reference frames (`ref SD-08.1`..`SD-09.2`) into one end-to-end daily lifecycle |
| 20 | [Timing Diagrams](./20-uml-timing-diagram.md) | **UML Timing Diagrams** (×2) | Interactive ms/sec budgets (Preloader, Chegada occlusion, Raro 30s timer, CloudSync 800ms debounce, RankingSync 30s retry) and server TTL/rollover timelines (1h grace, 3d pin, 7d refresh, 45d board, 60d cloud) |
