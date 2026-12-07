# Cravado — Architectural Diagrams Catalog

All standard architectural views of **Cravado** (`ocravado.com.br`), written in GitHub-native [Mermaid](https://mermaid.js.org/) so every diagram renders live on GitHub, in IDEs, and in Markdown previews without external binary exports.

Pair these views with the narrative overview in [`docs/architecture.md`](../architecture.md) and the MADR 4.0 decision records in [`docs/decisions/`](../decisions/README.md).

## Diagram Index

| # | Diagram | Standard View / Type | What It Covers |
| --- | --- | --- | --- |
| 01 | [C4 System Context](./01-c4-system-context.md) | C4 Level 1 (`flowchart`) | Actors (Guest, Signed-In, Maintainer, Crawlers), Cravado system, and Clerk / Upstash Redis / Wikidata / AdSense / Vercel Analytics |
| 02 | [C4 Containers](./02-c4-containers.md) | C4 Level 2 (`flowchart`) | Browser runtime, Vercel Edge/CDN, Next.js 16 Serverless Container, isomorphic rules vs `"server-only"` barrier, external stores |
| 03 | [C4 Frontend Components](./03-c4-components-frontend.md) | C4 Level 3 (`flowchart`) | `RootLayout`, `Header`, `SiteNav`, `ThemePicker`, `GameShell`, 10 mini-games, `Profile`, `CloudSync`, `RankingSync`, Web Audio & hooks |
| 04 | [C4 Backend Components](./04-c4-components-backend.md) | C4 Level 3 (`flowchart`) | `proxy.ts`, `/ranking` RSC (`connection()` + `"use cache"`), all 7 API routes, pure `lib/rules/*`, and `"server-only"` Redis/Wikidata layer |
| 05 | [Deployment & Infrastructure](./05-deployment-infrastructure.md) | Deployment (`flowchart`) | Production (`master`), Preview (`develop`/PRs), Zero-Secrets CI, Local Dev, DNS/CDN cache headers, and managed SaaS services |
| 06 | [Domain Class & Module Model](./06-domain-class-model.md) | UML Class (`classDiagram`) | `Rules<T, A, C>`, `GameImpl<T, A>`, `GameShell`, `RaroSet` / `RaroSource`, `RankingStore`, `LocalStore`, `CloudStats`, `AudioEngine` |
| 07 | [Data Architecture & ER](./07-data-er-storage.md) | Data Model (`erDiagram`) | `localStorage` (`cravado:v2`), Clerk `unsafeMetadata` (`cravado` + `perfil`), and full 16-pattern Upstash Redis keyspace with TTLs |
| 08 | [Gameplay, Sync & Ranking Flows](./08-sequence-gameplay-and-sync.md) | Sequence (`sequenceDiagram` ×3) | Daily gameplay + `localStorage` + `ClerkCloudSync`, zero-trust `/api/ranking/submit` + Lua `RECORD`, `/ranking` SSR + `rk:optin` toggle |
| 09 | [Raro Wikidata & Feedback Pipeline](./09-sequence-raro-pipeline.md) | Sequence (`sequenceDiagram` ×2) | Multi-tier CDN/Map/Redis `NX` pinning, `after()` Wikidata SPARQL refresh + next-day warm-up, autocomplete matching & hit/miss loops |
| 10 | [Core State Machines](./10-state-machines.md) | State (`stateDiagram-v2` ×3) | `GameShell` session lifecycle, Raro version/pin refresh lifecycle, and `RankingSync` retry/discard state machine |
| 11 | [Security & Trust Boundaries](./11-security-trust-boundaries.md) | Threat / Trust (`flowchart`) | Untrusted browser vs Edge/Proxy vs Trusted Server-Only zone, rate limits (userId & SHA-256 IP), zero-trust re-scoring, PII minimization |
| 12 | [CI/CD & Release Pipeline](./12-cicd-release-pipeline.md) | Delivery (`flowchart`) | `feat/*` → `develop` CI (lint/typegen/tsc/Vitest coverage/Playwright) → `release-gate.yml` → `master` → Vercel Prod + post-deploy warm-up |
