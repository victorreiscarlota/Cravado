# Architectural Decision Records (MADR 4.0)

This directory contains the Architectural Decision Records (ADRs) for **Cravado** (`ocravado.com.br`), maintained in **[MADR 4.0](https://adr.github.io/madr/)** format.

For the full system overview, runtime topology, Redis key catalog, and architecture diagrams, see [`docs/architecture.md`](../architecture.md).

## Decision Log

| ADR | Title | Status | Date | Area |
| --- | --- | --- | --- | --- |
| [ADR-0001](./0001-use-madr-for-architectural-decisions.md) | Use MADR 4.0 for Architectural Decision Records | `accepted` | 2026-12-07 | Documentation |
| [ADR-0002](./0002-nextjs-app-router-and-cache-components.md) | Next.js 16 App Router with Cache Components and Request Proxy | `accepted` | 2026-12-07 | Platform & Runtime |
| [ADR-0003](./0003-deterministic-date-seeded-daily-challenges.md) | Deterministic Date-Seeded Daily Challenges Without a Challenge Database | `accepted` | 2026-12-07 | Core Gameplay |
| [ADR-0004](./0004-client-first-storage-and-optional-clerk-cloud-sync.md) | Client-First `localStorage` Persistence with Optional Clerk Metadata Cloud Sync | `accepted` | 2026-12-07 | State & Accounts |
| [ADR-0005](./0005-server-verified-ranking-with-upstash-redis-lua.md) | Server-Verified Ranking with Atomic Upstash Redis Lua Scripts | `accepted` | 2026-12-07 | Ranking & Integrity |
| [ADR-0006](./0006-anonymous-by-default-ranking-with-opt-in-identity.md) | Anonymous-by-Default Ranking with Opt-In Profile Identity | `accepted` | 2026-12-07 | Privacy & UX |
| [ADR-0007](./0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md) | Raro Non-Repeating Schedule, Wikidata Daily Pinning, and Blended Rarity | `accepted` | 2026-12-07 | Raro Pipeline |
| [ADR-0008](./0008-zero-asset-procedural-audio-and-svg-game-rendering.md) | Zero-Asset Procedural Web Audio and Interactive SVG/Canvas Rendering | `accepted` | 2026-12-07 | Game Rendering & Audio |
| [ADR-0009](./0009-progressive-enhancement-and-zero-secrets-ci.md) | Progressive Enhancement and Zero-Secrets Local/CI Execution | `accepted` | 2026-12-07 | Operability & DX |
| [ADR-0010](./0010-responsive-rem-accessibility-and-view-transitions.md) | Narrow-Screen (`320px`) / Large-Text (`300%`) Responsiveness and Native View Transitions | `accepted` | 2026-12-07 | UI & Accessibility |
| [ADR-0011](./0011-privacy-preserving-analytics-and-adsense-placement.md) | Privacy-Preserving Daily Player Counter (HyperLogLog) and Policy-Safe AdSense Placement | `accepted` | 2026-12-07 | Analytics & Monetization |
| [ADR-0012](./0012-two-branch-release-gate-and-testing-pyramid.md) | Two-Branch Release Gate (`develop` → `master`) and Three-Tier Testing Pyramid | `accepted` | 2026-12-07 | Delivery & QA |

## How to Record a New Decision

1. Copy [`adr-template.md`](./adr-template.md) to `docs/decisions/NNNN-short-kebab-title.md` using the next four-digit sequential number.
2. Fill out the YAML frontmatter (`status`, `date`, `decision-makers`) and every MADR section (`Context and Problem Statement`, `Decision Drivers`, `Considered Options`, `Decision Outcome` with `Consequences` and `Confirmation`, and `Pros and Cons of the Options`).
3. If an ADR replaces an older one, mark the old ADR's frontmatter `status: "superseded by ADR-NNNN"` and link both ways.
4. Add a row to the Decision Log table above and to [`docs/architecture.md`](../architecture.md#10-architectural-decision-records-madr-40).

## ADR Lifecycle

```mermaid
stateDiagram-v2
  [*] --> proposed
  proposed --> accepted
  proposed --> rejected
  accepted --> deprecated
  accepted --> superseded: superseded by ADR-NNNN
```
