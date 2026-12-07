# CI/CD & Two-Branch Release Pipeline Diagram

Shows the end-to-end developer workflow, GitHub Actions CI testing pyramid, Dependabot automation, release gate enforcement, and Vercel production deployment.

```mermaid
flowchart LR
  subgraph Dev["Development"]
    Branch["Feature / Fix / Chore Branch\n(feat/*, fix/*, chore/*, docs/*)"]
    Dependabot["Dependabot Grouped PRs\n(npm minor-and-patch, GitHub Actions)\ntargeting develop"]
  end

  subgraph PRDev["Pull Request -> develop"]
    subgraph CI["GitHub Actions CI (ci.yml — Zero Secrets)"]
      JobCheck["Job 1: check\n1. pnpm install --frozen-lockfile\n2. pnpm lint (ESLint)\n3. next typegen + tsc --noEmit\n4. Vitest coverage (85% lines/fn/stmt, 75% branch)"]
      JobE2E["Job 2: e2e (needs check)\n1. pnpm build (runs vitest + next build)\n2. Install Chrome + next start :3100\n3. Playwright phone (iPhone 14) + desktop (1280x900)\n4. Upload traces on failure"]
      JobCheck --> JobE2E
    end
    VercelPrev["Vercel Private Preview Deploy\n(simulated players, no AdSense)"]
  end

  Develop["develop branch\n(Integration branch)"]
  Notify["CI notify job\nAuto-creates GitHub Issue if push to develop fails"]

  subgraph Release["Release PR: develop -> master (or hotfix/* -> master)"]
    Gate["Release Gate (release-gate.yml)\nEnforces head_ref in {develop, hotfix/*}"]
    ReleaseCI["Full CI (check + e2e)"]
  end

  Master["master branch\n(Merge commit preserves release boundary)"]
  VercelProd["Vercel Production Deploy\n(ocravado.com.br)"]
  PostDeploy["Post-Deploy Checks\n1. Warm /api/raro/set for today's 10 qs\n2. Verify Wikidata w... versions in Redis\n3. Verify /raro, /ranking, /privacidade"]

  Branch --> PRDev
  Dependabot --> PRDev
  PRDev -->|"Squash merge when green"| Develop
  Develop -.->|"Push failure"| Notify
  Develop --> Release
  Release -->|"Merge commit when green"| Master
  Master --> VercelProd --> PostDeploy
```

## Testing Pyramid Summary

| Tier | Tool & Command | Scope | Runs In |
| --- | --- | --- | --- |
| **1. Unit & API** | Vitest (`pnpm test` / `pnpm test:coverage`) | 525+ tests across all 10 game rules, Raro schedule/matching/pinning (`FakeRedis`), daily PRNG, cloud merge, `localStorage` (`jsdom`), all API routes; `85%`/`75%` coverage gate | Local, `pnpm build`, CI `check` |
| **2. Redis Integration** | Vitest (`pnpm test:redis`) | Real Upstash Redis execution of Lua `RECORD`, idempotency, averages, thresholds, opt-in set, TTLs (isolated `2000-01-XX` / `test_rk_*` keys) | Local on demand (`.env.local`) |
| **3. Browser E2E** | Playwright Chrome (`pnpm test:e2e`) | Phone (`iPhone 14`) & Desktop (`1280x900`): all 15 routes, `320px × 300%` text overflow, crawlers, header/nav/theme, gameplay, daily UI-to-server `scoreDaily()` parity, ranking UI | Local, CI `e2e` |

Related: [Deployment Topology](./05-deployment-infrastructure.md) · [ADR-0012](../decisions/0012-two-branch-release-gate-and-testing-pyramid.md)
