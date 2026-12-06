@AGENTS.md

# Cravado

Next.js 16 game site (pt-BR) at ocravado.com.br. pnpm, Vitest (unit), Playwright (browser), Vercel, Clerk, Upstash Redis.

## Branches and releases

- `develop` is where work lands; `master` is production. Vercel deploys `master` to production and every other branch to a private preview.
- Work on a branch off `develop` (`feat/...`, `fix/...`), open a PR into `develop`. CI (`.github/workflows/ci.yml`) must pass.
- Release by opening a PR `develop` → `master`. Only `develop` or `hotfix/*` may target `master` (`release-gate.yml`).
- Never push straight to `master`. Never push, open a PR or merge unless the user explicitly asks for it in that message; finish the work locally and ask first. Helper agents get the same rule.
- Before pushing: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`. `pnpm build` runs the unit tests first.
- Never print values from `.env.local` (Clerk and Redis keys).

## Product rules

- It must work at any text size and on narrow phones (320px): use rem/em, check before reporting done.
- Don't hide AdSense ads with CSS. No fake numbers shown to real visitors (simulated counters only on dev and previews).

## Which model and effort to use

Cheap by default, Opus at xhigh only for demanding work. The full rules are in the `model-routing` skill (`.claude/skills/model-routing/SKILL.md`). The agents in `.claude/agents/` have their model and effort fixed:

- **`sonnet-worker`** (Sonnet, effort low): simple, well-defined work (lookups, small edits, renames, formatting, summaries, running and reading tests, commit messages, quick questions).
- **`opus-worker`** (Opus, effort xhigh): demanding work (designs and features across several files, hard debugging, scoring or ranking logic, security, refactors, reviews).

Open every reply to a new task with the choice, model first, then effort, then carry on: `Model: Sonnet · Effort: low · sonnet-worker`. Hand the task to that agent with the Agent tool, unless this session already runs that model at that effort.

The main session's own model and effort are the user's (`/model`, `/effort`; `opusplan` plans on Opus and builds on Sonnet). A file can't switch them.
