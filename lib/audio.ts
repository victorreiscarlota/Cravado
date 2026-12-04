"use client";

// Soft, warm synthesis with a shared reverb. Everything runs through one bus:
//
//   voices ─┬─────────────── dry ─┐
//           └─ convolver ── wet ──┴─ master ─ compressor ─ analyser ─ speakers
//
// The analyser lets the wave animation follow what you actually hear, reverb tail included.

import { useSyncExternalStore } from "react";

interface Engine {
  ctx: AudioContext;
  bus: GainNode;
  master: GainNode;
  analyser: AnalyserNode;
}

let engine: Engine | null = null;

// ---------- Sound on/off ----------
// Turning sound off silences the master gain. The engine keeps running: Ritmo and Tempo
// schedule on the audio clock, which must not stop.

const SOUND_KEY = "cravado:sound";
const MASTER_GAIN = 0.9;
let muted: boolean | null = null;
const soundListeners = new Set<() => void>();

/** Whether the player turned sounds off. Remembered between visits. */
export function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(SOUND_KEY) === "off";
    } catch {
      muted = false;
    }
  }
  return muted;
}

export function setMuted(next: boolean) {
  muted = next;
  try {
    localStorage.setItem(SOUND_KEY, next ? "off" : "on");
  } catch {
    // Storage blocked: the choice still holds for this visit.
  }
  if (engine) engine.master.gain.setTargetAtTime(next ? 0 : MASTER_GAIN, engine.ctx.currentTime, 0.015);
  soundListeners.forEach((l) => l());
}

export function useMuted(): boolean {
  return useSyncExternalStore(
    (cb) => {
      soundListeners.add(cb);
      return () => {
        soundListeners.delete(cb);
      };
    },
    isMuted,
    () => false,
  );
}

function makeImpulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      // Noise with a smooth exponential-ish fade, slightly different per ear for width.
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return buffer;
}

export function audio(): Engine {
  if (!engine) {
    const Ctor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();

    const bus = ctx.createGain();
    const master = ctx.createGain();
    master.gain.value = isMuted() ? 0 : MASTER_GAIN;

    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx, 3.2, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;

    bus.connect(master);
    bus.connect(reverb).connect(wet).connect(master);
    master.connect(comp).connect(analyser).connect(ctx.destination);

    engine = { ctx, bus, master, analyser };
  }
  if (engine.ctx.state === "suspended") void engine.ctx.resume();
  return engine;
}

const samples = new Float32Array(1024);

/** Loudness of what's playing right now, roughly 0..1. Zero before any sound has played. */
export function outputLevel(): number {
  if (!engine) return 0;
  engine.analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.min(1, Math.sqrt(sum / samples.length) * 4.5);
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// ---------- Sustained tone ----------

// Fundamental plus a pair of gently detuned copies (a slow shimmer) and quiet
// harmonics, through a lowpass that keeps everything round.
const PARTIALS = [
  { mult: 1, gain: 1, detune: 0 },
  { mult: 1, gain: 0.28, detune: -5 },
  { mult: 1, gain: 0.28, detune: 5 },
  { mult: 2, gain: 0.16, detune: 0 },
  { mult: 3, gain: 0.045, detune: 0 },
];

/** A held tone that can glide between pitches. */
export class Voice {
  private oscs: { osc: OscillatorNode; mult: number }[] = [];
  private amp: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;

  get playing() {
    return this.amp !== null;
  }

  start(freq: number, { attack = 0.14, volume = 0.26 } = {}) {
    const { ctx, bus } = audio();
    this.stop(0.05);
    const t = ctx.currentTime;

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(volume, t + attack);

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(freq * 3.5, 9000);
    filter.Q.value = 0.4;

    // Vibrato: a few cents, fading in so the attack stays clean.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.6;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(3.5, t + 0.7);
    lfo.connect(depth);

    for (const p of PARTIALS) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * p.mult;
      osc.detune.value = p.detune;
      depth.connect(osc.detune);
      const g = ctx.createGain();
      g.gain.value = p.gain * 0.55;
      osc.connect(g).connect(filter);
      osc.start(t);
      this.oscs.push({ osc, mult: p.mult });
    }
    filter.connect(amp).connect(bus);
    lfo.start(t);

    this.amp = amp;
    this.filter = filter;
    this.lfo = lfo;
  }

  setFreq(freq: number, glide = 0.025) {
    if (!this.amp || !engine) return;
    const now = engine.ctx.currentTime;
    for (const { osc, mult } of this.oscs) osc.frequency.setTargetAtTime(freq * mult, now, glide);
    this.filter?.frequency.setTargetAtTime(Math.min(freq * 3.5, 9000), now, glide);
  }

  stop(release = 0.55) {
    if (!this.amp || !engine) return;
    const now = engine.ctx.currentTime;
    const g = this.amp.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(Math.max(g.value, 0.0001), now);
    g.exponentialRampToValueAtTime(0.0001, now + release);
    const end = now + release + 0.05;
    for (const { osc } of this.oscs) osc.stop(end);
    this.lfo?.stop(end);
    this.oscs = [];
    this.amp = null;
    this.filter = null;
    this.lfo = null;
  }
}

/** Plays a tone for `seconds` (plus a soft release); resolves when the sustain ends. */
export async function playTone(freq: number, seconds = 1.6, volume = 0.26): Promise<void> {
  const voice = new Voice();
  voice.start(freq, { volume });
  await wait(seconds * 1000);
  voice.stop(0.6);
}

// ---------- Mallet and tick (Ritmo) ----------

/** A marimba-like note: round body, a quick bright overtone, long reverb tail. */
export function pluck(freq: number, when?: number, volume = 0.42) {
  const { ctx, bus } = audio();
  const t = when ?? ctx.currentTime + 0.005;
  const partials = [
    { mult: 1, gain: 1, decay: 1.4 },
    { mult: 3.93, gain: 0.22, decay: 0.16 },
    { mult: 9.2, gain: 0.05, decay: 0.05 },
  ];
  for (const p of partials) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * p.mult;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume * p.gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + p.decay);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(t + p.decay + 0.05);
  }
}

/** A soft wooden tick for count-ins. */
export function tick(when?: number, accent = false, volume = 0.16) {
  const { ctx, bus } = audio();
  const t = when ?? ctx.currentTime + 0.005;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(accent ? 1500 : 1150, t);
  osc.frequency.exponentialRampToValueAtTime(accent ? 900 : 700, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + 0.1);
}

export interface ScheduledEvent {
  /** Seconds from the start of the sequence. */
  at: number;
  play: (when: number) => void;
  /** Called (via setTimeout, roughly in sync) when the event sounds. */
  onTime?: () => void;
}

/** Schedules sounds sample-accurately and their UI callbacks close to them. Returns a cancel function. */
export function sequence(events: ScheduledEvent[], onEnd?: () => void, tail = 0.4): () => void {
  const { ctx } = audio();
  const lead = 0.12;
  const start = ctx.currentTime + lead;
  const timers: ReturnType<typeof setTimeout>[] = [];
  let last = 0;
  for (const e of events) {
    e.play(start + e.at);
    if (e.onTime) timers.push(setTimeout(e.onTime, (lead + e.at) * 1000));
    last = Math.max(last, e.at);
  }
  if (onEnd) timers.push(setTimeout(onEnd, (lead + last + tail) * 1000));
  return () => timers.forEach(clearTimeout);
}

// ---------- Held tone on the audio clock (Tempo) ----------

/** A sustained tone with a crisp start and end, scheduled sample-accurately. */
export function hum(freq: number, when: number, seconds: number, volume = 0.24) {
  const { ctx, bus } = audio();
  const attack = 0.03;
  const release = 0.08;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, when);
  amp.gain.exponentialRampToValueAtTime(volume, when + attack);
  amp.gain.setValueAtTime(volume, when + seconds);
  amp.gain.exponentialRampToValueAtTime(0.0001, when + seconds + release);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = Math.min(freq * 3.5, 9000);
  filter.Q.value = 0.4;
  filter.connect(amp).connect(bus);
  for (const p of PARTIALS) {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * p.mult;
    osc.detune.value = p.detune;
    const g = ctx.createGain();
    g.gain.value = p.gain * 0.55;
    osc.connect(g).connect(filter);
    osc.start(when);
    osc.stop(when + seconds + release + 0.05);
  }
}

// ---------- Effects for the drawing and timing games (Centro, Medida, Chegada) ----------
// None of these carry the answer: no pitch follows a length, no sound plays while the ball is hidden.

/** A short glide between two pitches: a line being drawn, an arc sweeping in. */
export function swoosh(from: number, to: number, seconds = 0.25, volume = 0.1) {
  const { ctx, bus } = audio();
  const t = ctx.currentTime + 0.005;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.04, seconds / 3));
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

let noiseBuffer: AudioBuffer | null = null;

/** A looping source of white noise, shared buffer. */
function noise(ctx: AudioContext): AudioBufferSourceNode {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  return src;
}

/** A breath of filtered noise sliding down: something being wiped away. */
export function hush(seconds = 0.4, volume = 0.09) {
  const { ctx, bus } = audio();
  const t = ctx.currentTime + 0.005;
  const src = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(2600, t);
  filter.frequency.exponentialRampToValueAtTime(500, t + seconds);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + seconds * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(filter).connect(g).connect(bus);
  src.start(t);
  src.stop(t + seconds + 0.05);
}

/**
 * A ball rolling: low noise with a wobble that speeds up with the ball.
 * `hide(at)` sends it behind a wall that many seconds from now: a soft thud, then quiet.
 * `stop()` silences it at once.
 */
export function roll(unitsPerSecond: number, volume = 0.2) {
  const { ctx, bus } = audio();
  const t = ctx.currentTime + 0.005;
  const src = noise(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 380;
  filter.Q.value = 1.4;
  // The wobble: gain swings around 1 at a rate tied to the speed
  const wobble = ctx.createGain();
  wobble.gain.value = 1;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = Math.min(18, Math.max(4, unitsPerSecond / 12));
  const depth = ctx.createGain();
  depth.gain.value = 0.45;
  lfo.connect(depth).connect(wobble.gain);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(volume, t + 0.06);
  src.connect(filter).connect(wobble).connect(amp).connect(bus);
  src.start(t);
  lfo.start(t);

  const fadeOut = (when: number, seconds: number) => {
    amp.gain.cancelScheduledValues(when);
    amp.gain.setTargetAtTime(0.0001, when, seconds / 3);
    filter.frequency.setTargetAtTime(140, when, seconds / 3);
    // stop() may be called again later; the last call wins
    src.stop(when + seconds + 0.2);
    lfo.stop(when + seconds + 0.2);
  };

  let thud: OscillatorNode | null = null;

  return {
    hide(at: number) {
      const when = ctx.currentTime + at;
      fadeOut(when, 0.12);
      // A soft knock as the ball goes under
      thud = ctx.createOscillator();
      thud.type = "sine";
      thud.frequency.setValueAtTime(170, when);
      thud.frequency.exponentialRampToValueAtTime(90, when + 0.18);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.3, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.25);
      thud.connect(g).connect(bus);
      thud.start(when);
      thud.stop(when + 0.3);
    },
    stop() {
      const now = ctx.currentTime;
      fadeOut(now, 0.06);
      // Tapped before the ball went under: the knock must not play later
      thud?.stop(now);
    },
  };
}

// ---------- Water (Raro) ----------

/** A drop into water: a quick rising "bloop" (the bubble it traps ringing) with a flick of spray. */
export function plop(delay = 0, volume = 0.2) {
  const { ctx, bus } = audio();
  const t = ctx.currentTime + 0.005 + delay;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(240, t);
  osc.frequency.exponentialRampToValueAtTime(900, t + 0.08);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + 0.2);
  const spray = noise(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 2800;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(volume * 0.3, t + 0.004);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
  spray.connect(hp).connect(ng).connect(bus);
  spray.start(t);
  spray.stop(t + 0.14);
}

/** A low tone sinking with the answer: the deeper it goes, the lower it ends. */
export function sink(depth: number, seconds: number, delay = 0, volume = 0.07) {
  const { ctx, bus } = audio();
  const t = ctx.currentTime + 0.005 + delay;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(196, t);
  osc.frequency.exponentialRampToValueAtTime(196 * Math.pow(0.32, depth) + 24, t + seconds);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(volume, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(g).connect(bus);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

/** The round's verdict: a rising arpeggio when close, a soft falling pair when far. Matches tier() in format.ts. */
export function chime(score: number, delay = 0.03) {
  const { ctx } = audio();
  const t = ctx.currentTime + delay;
  const notes =
    score >= 9.5 ? [784, 988, 1175, 1568] : score >= 8.5 ? [784, 988, 1175] : score >= 6 ? [659, 784] : score >= 3 ? [587, 523] : [440, 370];
  notes.forEach((f, i) => pluck(f, t + i * 0.085, 0.26));
}
