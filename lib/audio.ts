"use client";

// Soft, warm synthesis with a shared reverb. Everything runs through one bus:
//
//   voices ─┬─────────────── dry ─┐
//           └─ convolver ── wet ──┴─ master ─ compressor ─ analyser ─ speakers
//
// The analyser lets the wave animation follow what you actually hear, reverb tail included.

interface Engine {
  ctx: AudioContext;
  bus: GainNode;
  analyser: AnalyserNode;
}

let engine: Engine | null = null;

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
    master.gain.value = 0.9;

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

    engine = { ctx, bus, analyser };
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
export function tick(when?: number, accent = false) {
  const { ctx, bus } = audio();
  const t = when ?? ctx.currentTime + 0.005;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(accent ? 1500 : 1150, t);
  osc.frequency.exponentialRampToValueAtTime(accent ? 900 : 700, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.003);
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
