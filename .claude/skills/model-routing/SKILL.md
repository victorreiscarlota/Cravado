---
name: model-routing
description: Picks the model and effort for a task before it starts (Sonnet at low effort for simple, well-defined work; Opus at xhigh only for demanding work) and opens the reply with that choice. Use at the start of every task in this project.
---

# Model and effort for each task

Cheap by default. Opus at xhigh only when the task earns it.

## 1. Decide what kind of task it is

**Simple: `sonnet-worker` (Sonnet, effort `low`)**

- looking something up, reading or summarising a file
- a small, well-defined edit or rename; formatting; copy changes
- running lint, types or tests and reading the result
- drafting a commit message or a PR description
- a quick question about the code

**Demanding: `opus-worker` (Opus, effort `xhigh`)**

- a feature or design that touches several files
- hard debugging: the cause isn't known yet, or it happens in one browser only
- scoring, ranking, anything in `lib/rules`
- security, sign-in, the ranking API, Redis
- refactors and code reviews

When unsure, start simple, and move to `opus-worker` as soon as the first attempt shows the task is harder than it looked.

## 2. Say it first

The reply opens with one line: the model, then the effort, then who does the work. Then it carries on with the task.

```
Model: Sonnet · Effort: low · sonnet-worker
```

For work the main session does itself, name this session's model and the effort set with `/effort`.

## 3. Hand it over

Give the task to that agent with the Agent tool (`sonnet-worker` or `opus-worker`), with everything it needs to work alone: the files, what done looks like, and the CLAUDE.md rules that apply (no push, PR or merge unless the user asked). Pass on what it reports.

Skip the hand-off when this session already runs the right model at the right effort, for example a demanding task in a session on Opus at xhigh.

## Why it holds in every session

The agents' model and effort are fixed in `.claude/agents/*.md` (`model`, `effort`), and CLAUDE.md points here, so a new session routes the same way. A file can't change the main session's own model or effort: that's `/model` and `/effort`.
