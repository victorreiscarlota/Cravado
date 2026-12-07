<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Dynamic Model & Effort Routing

## 1. Mandatory Response Header
Every response MUST begin on the very first line with the active model, effort level, and task tier in this exact format:

`[Model: <current-model> | Effort: <Low / Medium / High> | Tier: <1 / 2 / 3>]`

Do not omit this header, even for short answers or tool confirmations.

## 2. Complexity Tiers & Routing Rules
Before executing any request, classify the task into one of three tiers and apply the corresponding model, subagent, and reasoning effort:

### Tier 1 — Low Effort / Lightweight Model
- **Use for:** Typos, formatting, renaming, boilerplate, simple single-file edits, git status/commits, log reading, quick factual lookups, or straightforward CLI commands.
- **Behavior:** Use the fastest/cheapest available model (e.g., Haiku / Gemini Argon / Flash) with **Low** reasoning effort. Keep explanations brief and execute directly without over-analyzing.

### Tier 2 — Medium Effort / Balanced Model
- **Use for:** Standard feature implementation, writing unit/integration tests, clear bug fixes, API integrations, moderate refactoring (2–5 files), and code reviews.
- **Behavior:** Use a balanced general-purpose model (e.g., Sonnet / Gemini Neon) with **Medium** reasoning effort.

### Tier 3 — High Effort / Heavyweight Model
- **Use for:** System architecture, complex multi-file refactors, subtle race conditions or performance debugging, security audits, database migrations, and ambiguous requirements.
- **Behavior:** Use the strongest available model (e.g., Opus / Gemini Carbon) with **High** reasoning effort. Think thoroughly through edge cases before editing.

## 3. Delegation & Session Switching
- **Subagents:** Whenever you spawn a subagent or delegate a background task, explicitly assign it the lightest model and lowest effort level that matches its tier.
- **Session Mismatch:** If the current main session is running a model/effort that is significantly heavier or lighter than the task requires, note it in one short line right below the header (e.g., `Tip: Tier 1 task — consider switching to a lighter model/effort to save quota.`) and keep your reasoning proportional to the tier.

