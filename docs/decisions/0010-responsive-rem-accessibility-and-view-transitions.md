---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Narrow-Screen (`320px`) / Large-Text (`300%`) Responsiveness and Native View Transitions

## Context and Problem Statement

Cravado is a daily consumer game played heavily on phones, including narrow viewports (`320px` CSS width) and accessibility configurations where users scale browser/OS font sizes up to `200%–300%` (Android's largest text size can shrink effective width to ~`16em`). At the same time, the site aims for tactile, app-like polish: 18 light/dark/high-contrast themes with zero flash of unstyled content (FOUC), circular theme-reveal animations, directional page transitions, and adaptive navigation that collapses smoothly when links run out of space.

How should we architect CSS layout, theming, and navigation transitions so the UI feels crafted on modern browsers while remaining strictly usable with zero horizontal overflow at `320px` up to `300%` text?

## Decision Drivers

* **Strict no-overflow invariant**: Every page (`/` home, all 10 games, `/ranking`, `/perfil`, `/sobre`, `/privacidade`) must render with zero horizontal scrolling (`scrollWidth <= clientWidth`) on `320px` viewports at `100%`, `200%`, and `300%` text scaling.
* **No FOUC across 18 themes**: Saved theme and intro-seen state must apply before first paint.
* **Zero animation-library bloat**: Smooth theme and page transitions without shipping heavy JS animation runtimes (e.g., Framer Motion).
* **Cross-browser resilience**: Transitions must degrade cleanly in Safari and older browsers without breaking navigation.

## Considered Options

* **Hand-authored CSS custom properties (`app/globals.css`) using `rem`/`em` breakpoints, `minmax(0, 1fr)` / `min(Xrem, Yvw)` caps, inline pre-paint `THEME_SCRIPT`, `IntersectionObserver` adaptive nav, and native View Transitions (`<ViewTransition>` + `document.startViewTransition`)**
* **Utility CSS framework (Tailwind) + Framer Motion page transitions**
* **Fixed pixel (`px`) layouts and breakpoints**

## Decision Outcome

Chosen option: **Hand-authored CSS custom properties with `rem`/`em` breakpoints, fluid `min(Xrem, Yvw)` caps, pre-paint `THEME_SCRIPT`, and native View Transitions**, because it keeps runtime JS minimal, guarantees zero FOUC across all 18 palettes, adapts automatically as root font size scales, and keeps all 15 routes overflow-free at `320px × 300%`.

### Consequences

* Good, because media queries use `em` (`60em`, `47.5em`, `35em`, `16em`), so raising root font size naturally triggers narrower-screen layouts (e.g., 2-column grids dropping to 1 column).
* Good, because `minmax(0, 1fr)` grid tracks, `auto-fill` responsive grids (`.more-list`, `.medals`, `.today-stats`), `container-type: inline-size` on Raro's `.sounding-stage` chart, and `min(Xrem, Yvw)` font-size caps prevent long Portuguese words (`"Estatísticas"`, `"Frequentador"`, `"preciso"`, `"cravado"`) from widening the viewport at 300% text while staying visually identical at 100% and 200%.
* Good, because `THEME_SCRIPT` in `app/layout.tsx` sets `html[data-theme]`, `meta[name="theme-color"]`, and `data-intro="seen"` synchronously before first paint.
* Good, because `ThemePicker` uses `document.startViewTransition` + `flushSync` for a radial clip reveal, and `NavLink` + `PageTransition` use React's `<ViewTransition>` with directional `transitionTypes` (`"nav-forward"` / `"nav-back"`), falling back cleanly when unsupported.
* Good, because `SiteNav` uses `IntersectionObserver` on `.nav-row` items to switch to the popover menu exactly when links no longer fit—regardless of text scale—rather than guessing a hardcoded pixel width.
* Bad, because maintaining a single comprehensive `app/globals.css` requires disciplined section comments and verifying responsive rules in real browsers whenever new UI is added.

### Confirmation

* `tests/e2e/pages.spec.ts` tests zero horizontal overflow across all 15 routes on `phone` and `desktop`, plus an explicit `320px × 300%` regression test on `/` and `/perfil`.
* `tests/e2e/header.spec.ts` tests single-line header height (`<= 80px`), responsive nav switching, and theme switching.
* `CLAUDE.md` enforces as a product rule: *"It must work at any text size and on narrow phones (320px): use rem/em, check before reporting done."*

## Pros and Cons of the Options

### Hand-authored CSS tokens + `em`/`rem` responsive rules + native View Transitions

* Good, because zero extra CSS/animation dependencies, full control over exact typography/contrast across all 18 themes (including high-contrast `[data-theme="contraste"]`), and native browser compositing for transitions.
* Bad, because contributors must follow the existing CSS token and `em`/`min(..., vw)` conventions manually.

### Tailwind CSS + Framer Motion

* Good, because rapid prototyping for standard SaaS UIs.
* Bad, because Framer Motion adds significant client JS bundle weight, and complex theme tokens + SVG animations + View Transition pseudo-elements still require custom CSS.

### Fixed pixel (`px`) layouts and breakpoints

* Good, because layout math is static at 100% zoom.
* Bad, because enlarging browser text breaks `px` breakpoints and causes severe horizontal overflow on phones, violating WCAG 1.4.4 / 1.4.10 Reflow.

## More Information

* [`app/globals.css`](../../app/globals.css)
* [`lib/config.ts`](../../lib/config.ts) (`THEMES`, `THEME_SCRIPT`)
* [`lib/theme.ts`](../../lib/theme.ts)
* [`components/ThemePicker.tsx`](../../components/ThemePicker.tsx), [`components/SiteNav.tsx`](../../components/SiteNav.tsx), [`components/NavLink.tsx`](../../components/NavLink.tsx), [`components/PageTransition.tsx`](../../components/PageTransition.tsx)
* [`tests/e2e/pages.spec.ts`](../../tests/e2e/pages.spec.ts), [`tests/e2e/header.spec.ts`](../../tests/e2e/header.spec.ts)
* Related: [ADR-0008](./0008-zero-asset-procedural-audio-and-svg-game-rendering.md)
