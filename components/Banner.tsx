import type { CSSProperties } from "react";
import { tintColor, type BannerId, type TintId } from "@/lib/profile";

// Profile covers, drawn from the games. One 1200×300 canvas, cropped to fit
// (slice), so the art keeps its scale from phone to desktop. Strokes don't
// scale, so lines stay crisp at every size. Every number is rounded so server
// and client agree.

const W = 1200;
const H = 300;
const r1 = (n: number) => Math.round(n * 10) / 10;
const vars = (v: Record<string, string | number>) => v as CSSProperties;

function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// ---------- Régua: the ruler that runs through the site, with one mark nailed ----------

const RULER = Array.from({ length: W / 12 + 1 }, (_, i) => ({
  x: i * 12,
  h: i % 10 === 0 ? 34 : i % 5 === 0 ? 20 : 10,
  label: i % 10 === 0 && i > 0 ? String(i / 10) : null,
}));

function Regua() {
  return (
    <>
      <g className="bn-in">
        <line x1="0" x2={W} y1="232" y2="232" className="bn-rule-strong" />
        {RULER.map((t) => (
          <line key={t.x} x1={t.x} x2={t.x} y1={232 - t.h} y2="232" className={t.h > 10 ? "bn-rule-strong" : "bn-rule"} />
        ))}
        {RULER.filter((t) => t.label).map((t) => (
          <text key={t.x} x={t.x + 6} y="186" className="bn-label">
            {t.label}
          </text>
        ))}
        <line x1="0" x2={W} y1="64" y2="64" className="bn-rule" />
        {RULER.map((t) => (
          <line key={t.x} x1={t.x + 6} x2={t.x + 6} y1="64" y2={64 + t.h * 0.5} className="bn-rule" />
        ))}
      </g>
      <g className="bn-marker-in">
        <g className="bn-marker">
          {/* On the half-step between 6 and 7, clear of both labels */}
          <line x1="780" x2="780" y1="36" y2="262" className="bn-accent-line" />
          <path d="M770 24 L790 24 L780 38 Z" className="bn-accent-fill" />
        </g>
      </g>
    </>
  );
}

// ---------- Ondas (Tom): sine waves that drift sideways ----------

const WAVES = [
  { len: 320, amp: 18, cy: 196, phase: 2.1, cls: "bn-line-faint", dur: 16 },
  { len: 240, amp: 30, cy: 128, phase: 0.4, cls: "bn-line-soft", dur: 12 },
  { len: 420, amp: 46, cy: 168, phase: 1.3, cls: "bn-line-mid", dur: 18 },
  { len: 280, amp: 58, cy: 150, phase: 0, cls: "bn-line", dur: 10 },
].map((w) => {
  const pts: string[] = [];
  for (let x = -w.len; x <= W + w.len; x += 8) {
    pts.push(`${x} ${r1(w.cy + w.amp * Math.sin((2 * Math.PI * x) / w.len + w.phase))}`);
  }
  return { ...w, d: `M${pts.join(" L")}` };
});

const FRONT = WAVES[WAVES.length - 1];

function Ondas() {
  return (
    <g className="bn-in bn-in-y">
      <path d={`${FRONT.d} L${W + FRONT.len} ${H} L${-FRONT.len} ${H} Z`} className="bn-wash bn-wave" style={vars({ "--w": FRONT.len, "--dur": `${FRONT.dur}s` })} />
      {WAVES.map((w) => (
        <path key={w.len} d={w.d} className={`${w.cls} bn-wave`} style={vars({ "--w": w.len, "--dur": `${w.dur}s` })} />
      ))}
    </g>
  );
}

// ---------- Amostras (Cor): a fanned deck of paint chips ----------

const TILTS = [-6, 4, -3, 7, -5, 2, -8, 5, -2, 6, -4, 3, -7];
const CHIPS = TILTS.map((tilt, i) => ({
  x: 24 + i * 90,
  y: 64 + (i % 2) * 18,
  tilt,
  color: `hsl(${(i * 27 + 6) % 360} ${i % 3 === 1 ? 48 : 62}% ${i % 2 ? 62 : 54}%)`,
}));

function Amostras() {
  return (
    <g className="bn-in">
      {CHIPS.map((c, i) => (
        <g key={i} className="bn-chip" style={vars({ "--r": `${c.tilt}deg`, "--i": i })}>
          <rect x={c.x} y={c.y} width="104" height="170" rx="8" className="bn-chip-card" />
          <rect x={c.x + 6} y={c.y + 6} width="92" height="118" rx="4" style={{ fill: c.color }} />
          <line x1={c.x + 12} x2={c.x + 64} y1={c.y + 142} y2={c.y + 142} className="bn-rule" />
          <line x1={c.x + 12} x2={c.x + 44} y1={c.y + 154} y2={c.y + 154} className="bn-rule" />
        </g>
      ))}
    </g>
  );
}

// ---------- Ponteiros (Ângulo): a big dial, the target and a guess ----------

function polar(cx: number, cy: number, deg: number, r: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return { x: r1(cx + r * Math.cos(a)), y: r1(cy + r * Math.sin(a)) };
}

const DIAL = { cx: 840, cy: 330, r: 290 };
const DIAL_TICKS = Array.from({ length: 72 }, (_, i) => {
  const deg = i * 5;
  const long = deg % 30 === 0;
  const a = polar(DIAL.cx, DIAL.cy, deg, DIAL.r - (long ? 30 : 14));
  const b = polar(DIAL.cx, DIAL.cy, deg, DIAL.r - 4);
  return { deg, long, a, b };
});
const TARGET = -34;
const GUESS = -18;
const WEDGE = (() => {
  const a = polar(DIAL.cx, DIAL.cy, TARGET, 230);
  const b = polar(DIAL.cx, DIAL.cy, GUESS, 230);
  return `M${DIAL.cx} ${DIAL.cy} L${a.x} ${a.y} A230 230 0 0 1 ${b.x} ${b.y} Z`;
})();
const SMALL = { cx: 300, cy: 118, r: 62 };
const SMALL_TICKS = Array.from({ length: 12 }, (_, i) => ({
  a: polar(SMALL.cx, SMALL.cy, i * 30, SMALL.r - 10),
  b: polar(SMALL.cx, SMALL.cy, i * 30, SMALL.r - 2),
}));

function Ponteiros() {
  const origin = { transformOrigin: `${DIAL.cx}px ${DIAL.cy}px` };
  return (
    <g className="bn-in">
      <circle cx={DIAL.cx} cy={DIAL.cy} r={DIAL.r} className="bn-face" />
      {DIAL_TICKS.map((t) => (
        <line key={t.deg} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} className={t.long ? "bn-rule-strong" : "bn-rule"} />
      ))}
      <path d={WEDGE} className="bn-wash-strong" />
      <line x1={DIAL.cx} y1={DIAL.cy} x2={DIAL.cx} y2={DIAL.cy - 250} className="bn-hand-ink" style={{ ...origin, transform: `rotate(${TARGET}deg)` }} />
      <line
        x1={DIAL.cx}
        y1={DIAL.cy}
        x2={DIAL.cx}
        y2={DIAL.cy - 250}
        className="bn-hand"
        style={{ ...origin, ...vars({ "--deg": `${GUESS}deg` }) }}
      />
      <circle cx={SMALL.cx} cy={SMALL.cy} r={SMALL.r} className="bn-face" />
      {SMALL_TICKS.map((t, i) => (
        <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} className="bn-rule" />
      ))}
      <line
        x1={SMALL.cx}
        y1={SMALL.cy}
        x2={SMALL.cx}
        y2={SMALL.cy - 48}
        className="bn-hand-soft"
        style={{ transformOrigin: `${SMALL.cx}px ${SMALL.cy}px`, transform: "rotate(52deg)" }}
      />
    </g>
  );
}

// ---------- Pontos (Quantos): a field of dots, denser to the right ----------

const DOTS = (() => {
  const rand = seeded(11);
  return Array.from({ length: 150 }, (_, i) => {
    const x = r1(W * Math.sqrt(rand()));
    const y = r1(24 + rand() * (H - 48));
    const r = r1(4 + rand() ** 2 * 16);
    const tone = rand();
    return { x, y, r, i, cls: tone < 0.2 ? "bn-dot" : tone < 0.6 ? "bn-dot-mid" : "bn-dot-soft" };
  });
})();

function Pontos() {
  return (
    <g className="bn-in">
      {DOTS.map((d) => (
        <circle key={d.i} cx={d.x} cy={d.y} r={d.r} className={`${d.cls} bn-pop`} style={vars({ "--i": d.i })} />
      ))}
    </g>
  );
}

// ---------- Batidas (Ritmo): a bar of beats with the playhead passing ----------

const BEAT = [150, 44, 76, 44, 112, 40, 78, 56];
const BARS = (() => {
  const rand = seeded(5);
  return Array.from({ length: 56 }, (_, i) => {
    const h = Math.round(BEAT[i % 8] + (rand() - 0.5) * 30);
    return { x: 12 + i * 21, h, i, strong: i % 4 === 0 };
  });
})();
const PLAYHEAD = 12 + 37 * 21 + 6;

function Batidas() {
  return (
    <g className="bn-in">
      {BARS.map((b) => (
        <rect
          key={b.i}
          x={b.x}
          y={248 - b.h}
          width="12"
          height={b.h}
          rx="3"
          className={`${b.strong ? "bn-fill" : "bn-fill-soft"} bn-beat`}
          style={vars({ "--i": b.i })}
        />
      ))}
      <line x1="0" x2={W} y1="252" y2="252" className="bn-rule-strong" />
      {BARS.map((b) => (
        <line key={b.i} x1={b.x + 6} x2={b.x + 6} y1="252" y2={b.strong ? 266 : 258} className="bn-rule" />
      ))}
      <g className="bn-playhead">
        <line x1={PLAYHEAD} x2={PLAYHEAD} y1="40" y2="270" className="bn-ink-line" />
        <circle cx={PLAYHEAD} cy="40" r="6" className="bn-ink-fill" />
      </g>
    </g>
  );
}

// ---------- Durações (Tempo): held tones laid out on a seconds ruler ----------

const SPANS = [
  [[60, 340], [480, 180], [760, 300]],
  [[140, 220], [420, 420], [900, 240]],
  [[20, 120], [200, 360], [640, 160], [860, 320]],
  [[100, 460], [620, 260], [940, 220]],
  [[40, 260], [360, 200], [620, 480]],
  [[180, 300], [540, 140], [740, 420]],
].flatMap((row, r) =>
  row.map(([x, w], j) => ({ x, w, y: 32 + r * 34, i: r * 4 + j, cls: (r + j) % 3 === 0 ? "bn-fill" : (r + j) % 3 === 1 ? "bn-fill-mid" : "bn-fill-soft" })),
);
const SECONDS = Array.from({ length: W / 20 + 1 }, (_, i) => ({ x: i * 20, major: i % 5 === 0, label: i % 10 === 0 && i > 0 ? `${i / 10} s` : null }));

function Duracoes() {
  return (
    <g className="bn-in">
      {SPANS.map((s) => (
        <rect key={s.i} x={s.x} y={s.y} width={s.w} height="20" rx="10" className={`${s.cls} bn-span`} style={vars({ "--i": s.i })} />
      ))}
      <line x1="0" x2={W} y1="250" y2="250" className="bn-rule-strong" />
      {SECONDS.map((t) => (
        <line key={t.x} x1={t.x} x2={t.x} y1="250" y2={t.major ? 264 : 257} className={t.major ? "bn-rule-strong" : "bn-rule"} />
      ))}
      {SECONDS.filter((t) => t.label).map((t) => (
        <text key={t.x} x={t.x + 6} y="282" className="bn-label">
          {t.label}
        </text>
      ))}
    </g>
  );
}

const ART: Record<BannerId, () => React.JSX.Element> = {
  regua: Regua,
  tom: Ondas,
  cor: Amostras,
  angulo: Ponteiros,
  quantos: Pontos,
  ritmo: Batidas,
  tempo: Duracoes,
};

/** A profile cover in the profile's colour. `thumb` draws it small, for the picker. */
export function Banner({
  id,
  tint = "auto",
  thumb = false,
  className = "",
}: {
  id: BannerId;
  tint?: TintId;
  thumb?: boolean;
  className?: string;
}) {
  const Art = ART[id];
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={`banner banner-${id} ${thumb ? "banner-thumb" : ""} ${className}`}
      style={vars({ "--g": tintColor(tint, id) })}
      aria-hidden
      focusable="false"
    >
      <rect width={W} height={H} className="bn-bg" />
      <Art />
    </svg>
  );
}
