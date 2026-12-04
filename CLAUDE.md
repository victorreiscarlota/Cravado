@AGENTS.md

# Cravado

Next.js 16 game site (pt-BR) at ocravado.com.br. pnpm, Vitest (unit), Playwright (browser), Vercel, Clerk, Upstash Redis.

## Branches and releases

- `develop` is where work lands; `master` is production. Vercel deploys `master` to production and every other branch to a private preview.
- Work on a branch off `develop` (`feat/...`, `fix/...`), open a PR into `develop`. CI (`.github/workflows/ci.yml`) must pass.
- Release by opening a PR `develop` → `master`. Only `develop` or `hotfix/*` may target `master` (`release-gate.yml`).
- Never push straight to `master`. Commit or push only when asked.
- Before pushing: `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm test`. `pnpm build` runs the unit tests first.
- Never print values from `.env.local` (Clerk and Redis keys).

## Product rules

- It must work at any text size and on narrow phones (320px): use rem/em, check before reporting done.
- Don't hide AdSense ads with CSS. No fake numbers shown to real visitors (simulated counters only on dev and previews).

## Which model to use

The model of the main session is set by the user with `/model`; Claude cannot switch it mid-session. What Claude can do is choose the model of each subagent it starts (the Agent tool's `model` option). So:

- **Simple, well-defined work** (look something up, rename, small edit, formatting, summarising a file, running and reading a test, drafting a commit message, answering a quick question): do it directly if the main model is already Sonnet, otherwise delegate to a subagent with `model: "sonnet"`.
- **Complex work** (design decisions, new features touching several files, debugging that needs reasoning, security, scoring or ranking logic, refactors, reviews): use Opus. If the main session is Sonnet, say so and suggest `/model opus` for the task rather than quietly doing it at lower quality.
- When unsure, say which you picked and why in one line.
