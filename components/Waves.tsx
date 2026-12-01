"use client";

import { useEffect, useRef } from "react";
import { outputLevel } from "@/lib/audio";

const MIN_HZ = 110;
const MAX_HZ = 1100;
const NEUTRAL_CYCLES = 2.6;

/** How many wave cycles to draw across the canvas for a pitch: higher notes, tighter waves. */
export function cyclesFor(freq: number) {
  const p = Math.log(freq / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ);
  return 1.3 + Math.min(1, Math.max(0, p)) * 7.2;
}

const LAYERS = [
  { amp: 0.5, offset: 1.9, width: 1.5, alpha: 0.22 },
  { amp: 0.74, offset: 0.95, width: 2, alpha: 0.42 },
  { amp: 1, offset: 0, width: 3, alpha: 1 },
];

/**
 * Layered, tapered sine waves that breathe with the audio output.
 * Pass `freq` to make the wavelength follow a pitch; leave it null to keep it neutral
 * (so the shape never gives away the answer).
 */
export function Waves({ freq = null, idle = 0.07, className = "" }: { freq?: number | null; idle?: number; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const freqRef = useRef(freq);

  useEffect(() => {
    freqRef.current = freq;
  }, [freq]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let color = "#2f5be0";
    let colorCheck = 0;
    let phase = 0;
    let amp = idle;
    let cycles = freqRef.current ? cyclesFor(freqRef.current) : NEUTRAL_CYCLES;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (colorCheck-- <= 0) {
        color = getComputedStyle(canvas).getPropertyValue("--g").trim() || color;
        colorCheck = 20;
      }

      const target = idle + outputLevel() * 0.95;
      amp += (target - amp) * (target > amp ? 0.28 : 0.07);
      const goal = freqRef.current ? cyclesFor(freqRef.current) : NEUTRAL_CYCLES;
      cycles += (goal - cycles) * 0.14;
      if (!still) phase += dt * (1.2 + cycles * 0.5) * (0.6 + amp * 1.6);

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const mid = h / 2;
      const maxA = h * 0.42;
      const steps = Math.max(90, Math.floor(w / 2.5));

      for (const layer of LAYERS) {
        g.beginPath();
        for (let i = 0; i <= steps; i++) {
          const x = i / steps;
          const envelope = Math.pow(Math.sin(Math.PI * x), 1.7);
          const y =
            mid +
            Math.sin(x * cycles * Math.PI * 2 - phase * (1 + layer.offset * 0.18) + layer.offset) *
              maxA *
              amp *
              layer.amp *
              envelope;
          if (i === 0) g.moveTo(x * w, y);
          else g.lineTo(x * w, y);
        }
        g.globalAlpha = layer.alpha;
        g.strokeStyle = color;
        g.lineWidth = layer.width;
        g.lineCap = "round";
        g.lineJoin = "round";
        g.stroke();

        if (layer.alpha === 1) {
          // A faint fill under the main wave gives it body.
          g.lineTo(w, mid);
          g.lineTo(0, mid);
          g.closePath();
          g.globalAlpha = 0.07;
          g.fillStyle = color;
          g.fill();
        }
      }
      g.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [idle]);

  return <canvas ref={canvasRef} className={`waves ${className}`} aria-hidden />;
}

/** Static SVG path of a tapered sine wave, for result screens. */
export function wavePath(cycles: number, width = 600, height = 120, phase = 0) {
  const mid = height / 2;
  const a = height * 0.4;
  let d = "";
  for (let x = 0; x <= width; x += 3) {
    const t = x / width;
    const y = mid + Math.sin(t * cycles * Math.PI * 2 + phase) * a * Math.pow(Math.sin(Math.PI * t), 1.7);
    d += `${x === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  return d;
}
