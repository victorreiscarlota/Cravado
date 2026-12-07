---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Use MADR 4.0 for Architectural Decision Records

## Context and Problem Statement

Cravado has evolved from a collection of client-only perception mini-games into a full Next.js 16 platform featuring deterministic server-verified scoring, Upstash Redis Lua leaderboards, Clerk cloud metadata sync, a Wikidata-backed daily-pinned Raro pipeline, procedural Web Audio synthesis, 18 themes, and strict responsive/accessibility invariants. Previously, architectural rationale was scattered across `README.md`, code comments, commit messages, and pull request descriptions, making it easy to forget *why* constraints exist (such as never deleting a Raro question id, keeping `lib/rules/` isomorphic, or never hiding AdSense slots via CSS).

How should we capture, structure, and maintain architectural decisions alongside the codebase so both human contributors and AI coding agents understand the system's invariants and trade-offs?

## Decision Drivers

* Decisions must live in Git beside the code they govern so changes to code and architecture review together in pull requests.
* The format must be lightweight Markdown readable directly on GitHub, in IDEs, and in terminal/agent workflows.
* Metadata (status, date, decision-makers) should be machine-readable for indexing and tooling.
* Every record should capture not only the chosen design, but also rejected alternatives, trade-offs, and how compliance is verified.
* Documentation must support visual diagrams (Mermaid) rendered natively by GitHub.

## Considered Options

* **MADR 4.0** (Markdown Architectural Decision Records) under `docs/decisions/` paired with a high-level `docs/architecture.md`
* **Nygard's original ADR template** (Title, Status, Context, Decision, Consequences)
* **Informal documentation in `README.md` and inline code comments only**
* **External wiki / Notion documentation**

## Decision Outcome

Chosen option: **MADR 4.0 under `docs/decisions/` paired with `docs/architecture.md`**, because it adds structured Decision Drivers, Considered Options, per-option Pros/Cons, Confirmation criteria, and YAML frontmatter while remaining pure, version-controlled Markdown.

### Consequences

* Good, because every major architectural invariant has a canonical, numbered, searchable record in `docs/decisions/NNNN-*.md`.
* Good, because YAML frontmatter (`status`, `date`, `decision-makers`) enables clean lifecycle tracking (`proposed`, `accepted`, `deprecated`, `superseded by ADR-NNNN`).
* Good, because the `Confirmation` section ties architectural rules directly to automated Vitest/Playwright tests, CI gates, and code invariants.
* Bad, because significant architectural changes now carry a small documentation overhead (adding or superseding an ADR in the same PR).

### Confirmation

* `docs/decisions/adr-template.md` provides the canonical MADR 4.0 template.
* `docs/decisions/README.md` indexes all ADRs with status and area.
* `docs/architecture.md` provides the system-level narrative and Mermaid diagrams linking directly to each ADR.
* `README.md` links to both `docs/architecture.md` and `docs/decisions/README.md`.

## Pros and Cons of the Options

### MADR 4.0 under `docs/decisions/` paired with `docs/architecture.md`

Standardized Markdown ADR format maintained by the ADR community (`https://adr.github.io/madr/`).

* Good, because Decision Drivers and per-option Pros/Cons preserve the reasoning behind rejected approaches, preventing future regressions.
* Good, because the `Confirmation` section explicitly connects decisions to tests and CI checks.
* Good, because YAML frontmatter is standard and easily parsed by static tools or agents.
* Bad, because full MADR entries are slightly longer than minimal Nygard ADRs.

### Nygard's original ADR template

Minimal five-section format (Title, Status, Context, Decision, Consequences).

* Good, because it is very fast to write.
* Bad, because it lacks structured sections for Decision Drivers, Considered Options, Pros/Cons, and Confirmation checks, which often leads to under-documented trade-offs.

### Informal documentation in `README.md` and inline code comments only

Keep architecture prose in `README.md` and comments inside `lib/` and `app/`.

* Good, because there are fewer files to keep in sync.
* Bad, because `README.md` grows unwieldy, rejected alternatives are lost over time, and cross-cutting decisions (spanning client, API, Redis, and CI) have no single home.

### External wiki / Notion documentation

Store architecture diagrams and decision records outside Git.

* Good, because rich WYSIWYG editors are convenient for non-engineers.
* Bad, because docs drift from code, cannot be reviewed atomically in pull requests, and are invisible to local dev tools and coding agents.

## More Information

* MADR Specification: <https://adr.github.io/madr/>
* Template: [`docs/decisions/adr-template.md`](./adr-template.md)
* Architecture Overview: [`docs/architecture.md`](../architecture.md)
