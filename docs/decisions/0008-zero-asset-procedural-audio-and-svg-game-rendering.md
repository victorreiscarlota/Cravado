---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Zero-Asset Procedural Web Audio and Interactive SVG/Canvas Rendering

## Context and Problem Statement

Cravado's ten mini-games span pitch perception (`tom`), color memory (`cor`), angle dials (`angulo`), dot estimation (`quantos`), rhythm tapping (`ritmo`), duration holding (`tempo`), arc centers (`centro`), length drawing (`medida`), occluded ball arrival (`chegada`), and an ocean sounding chart (`raro`). Games like `tom` require arbitrary continuous frequency synthesis (`110–1100 Hz`), `ritmo` and `tempo` require millisecond-accurate scheduling, and `chegada` requires smooth 60–120 fps motion synchronized with speed-dependent sound.

How should we render game visuals and synthesize audio feedback while keeping page weights minimal, timing exact, and visuals sharp across all DPIs and 18 color themes?

## Decision Drivers

* **Exact perceptual fidelity**: Continuous arbitrary pitches (cents), exact millisecond audio scheduling (`AudioContext.currentTime`), and smooth animation timing.
* **Theme coherence**: Every visual surface, dial, wave, and card preview must automatically adapt to all 18 light/dark/high-contrast CSS themes without maintaining 18 sets of bitmap assets.
* **Near-zero media payload**: Avoid shipping MP3/WAV sound banks or PNG sprite sheets that delay first interaction on mobile networks.
* **Full input accessibility**: Support touch pointer capture, mouse drag, and keyboard controls (`Arrow` keys, `Space`, `Enter`) consistently across games.

## Considered Options

* **Procedural Web Audio API synthesis (`lib/audio.ts`) + theme-aware inline SVG & targeted `<canvas>` / imperative `rAF` DOM transforms**
* **Pre-recorded audio files (MP3/OGG via Howler.js) + game engine canvas (PixiJS / Phaser)**
* **Pure HTML/CSS animations with no Web Audio synthesis**

## Decision Outcome

Chosen option: **Procedural Web Audio API synthesis (`lib/audio.ts`) + theme-aware inline SVG & targeted `<canvas>` / imperative `rAF` DOM transforms**, because it delivers exact continuous frequency/timing control, zero audio/image asset downloads, native CSS custom property theming, crisp vector scaling at any zoom/text size, and minimal runtime footprint.

### Consequences

* Good, because `lib/audio.ts` synthesizes all sounds procedurally using a single lazily-unlocked `AudioContext` (5-partial additive `Voice` with lowpass + vibrato + procedural impulse-response reverb, marimba `pluck()`, `tick()`, `sequence()`, `hum()`, `swoosh()`, `hush()`, speed-modulated filtered noise `roll()`, `plop()`, `sink()`, and score-mapped `chime()`).
* Good, because SVG elements (`Dial`, `Field`, `Plane`, `Span`, `Sounding`, `GamePreview`, `GameGlyph`) inherit CSS custom properties (`--g`, `--ink`, `--card`, `--line`) directly, automatically adapting to all 18 themes with zero asset duplication.
* Good, because performance-critical loops (`games/chegada.tsx` ball motion and `games/tom.tsx` / `games/tempo.tsx` `<Waves />` `<canvas>`) update via `requestAnimationFrame` imperatively without triggering React re-renders per frame.
* Good, because mute preference persists in `localStorage` (`cravado:sound`) and tactile feedback uses `navigator.vibrate()` (`lib/haptics.ts`) where supported.
* Bad, because Safari/iOS Web Audio requires unlocking `AudioContext` inside a user gesture and custom synthesis code must carefully manage gain ramps to prevent audio clicks.

### Confirmation

* `playwright.config.ts` passes `--autoplay-policy=no-user-gesture-required` and `tests/e2e/games.spec.ts` plays interactive rounds across games in real Chrome (phone & desktop) asserting zero console/page errors.
* Audio games (`tom`, `ritmo`, `tempo`) surface a mute/headphone notice in `components/GameShell.tsx` (`AUDIO_GAMES`).
* Every SVG control exposes ARIA roles/keyboard controls (e.g., `role="slider"` on `Dial`, keyboard arrows on `Plane` and `Tom`, `Space`/`Enter` on `Ritmo`, `Tempo`, `Chegada`).

## Pros and Cons of the Options

### Procedural Web Audio + theme-aware SVG & targeted `<canvas>`

* Good, because continuous pitch (`tom`) and speed-coupled rolling noise (`chegada`) are trivial to synthesize accurately and impossible to do cleanly with discrete audio clips.
* Good, because zero external game-engine runtime dependencies keeps JS bundles tiny and builds fast.
* Bad, because complex visual effects require hand-crafted SVG/Canvas geometry.

### Pre-recorded audio files + PixiJS / Phaser

* Good, because game engines provide built-in physics and sprite tooling.
* Bad, because heavy engine bundles hurt Core Web Vitals, canvas-rendered text breaks browser text scaling/accessibility/CSS theming, and pre-recorded audio cannot smoothly represent arbitrary cent frequencies.

### Pure HTML/CSS without Web Audio

* Good, because minimal browser API surface.
* Bad, because `tom`, `ritmo`, and `tempo` fundamentally depend on precise audio playback.

## More Information

* [`lib/audio.ts`](../../lib/audio.ts)
* [`lib/haptics.ts`](../../lib/haptics.ts)
* [`games/`](../../games/) (`tom.tsx`, `cor.tsx`, `angulo.tsx`, `quantos.tsx`, `ritmo.tsx`, `tempo.tsx`, `centro.tsx`, `medida.tsx`, `chegada.tsx`, `raro.tsx`, `raroScene.tsx`)
* [`components/GamePreview.tsx`](../../components/GamePreview.tsx), [`components/GameGlyph.tsx`](../../components/GameGlyph.tsx)
* Related: [ADR-0010](./0010-responsive-rem-accessibility-and-view-transitions.md)
