// Renders the README animation (docs/demo/scene.html) into docs/demo.gif and docs/demo.mp4.
//
//   node docs/demo/render.mjs
//
// Opens the scene in the installed Google Chrome, pauses its animations and seeks them
// frame by frame (25 fps, exactly one loop), screenshots each frame, then hands the frames
// to ffmpeg (must be on PATH). Deterministic: the same scene gives the same files.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const FPS = 25;
const WIDTH = 640; // CSS px of the scene; frames are taken at 2x
const HEIGHT = 400;
const SCALE = 2;
const GIF_WIDTH = 640;
const MP4_LOOPS = 3; // the video plays the loop a few times, so it can be watched as one
const MP4_SURROUND = "0x161513"; // fills the rounded corners in the video (it has no transparency)

const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, "..");
const frames = mkdtempSync(path.join(tmpdir(), "cravado-scene-"));

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: SCALE });
  await page.goto(pathToFileURL(path.join(here, "scene.html")).href);
  await page.waitForFunction(() => window.sceneReady === true);
  const loopMs = await page.evaluate(() => window.LOOP_MS);
  const count = Math.round((loopMs / 1000) * FPS);

  for (let i = 0; i < count; i++) {
    const ms = (i * 1000) / FPS;
    await page.evaluate((t) => {
      for (const a of document.getAnimations()) {
        a.pause();
        a.currentTime = t;
      }
    }, ms);
    await page.screenshot({
      path: path.join(frames, `f${String(i).padStart(4, "0")}.png`),
      clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
      omitBackground: true,
    });
  }
  console.log(`${count} frames (${loopMs} ms at ${FPS} fps)`);

  // the loop must close on itself: every animation ends where it starts, and the last
  // frame (the board at rest) is the first one again
  const seamless = await page.evaluate(() =>
    document.getAnimations().every((a) => {
      const k = a.effect.getKeyframes();
      // the animated properties only (not offset, easing, composite)
      const props = (f) => JSON.stringify(Object.keys(f).filter((p) => !/offset|easing|composite/i.test(p)).map((p) => f[p]));
      return props(k[0]) === props(k[k.length - 1]);
    }),
  );
  const first = readFileSync(path.join(frames, "f0000.png"));
  const last = readFileSync(path.join(frames, `f${String(count - 1).padStart(4, "0")}.png`));
  console.log(`animations end where they start: ${seamless ? "yes" : "NO"}`);
  console.log(`last frame equals the first: ${last.equals(first) ? "yes" : "NO"}`);
} finally {
  await browser.close();
}

const input = ["-framerate", String(FPS), "-i", path.join(frames, "f%04d.png")];
const ffmpeg = (args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: "inherit" });

const mp4 = path.join(docs, "demo.mp4");
ffmpeg([
  ...input,
  "-f", "lavfi", "-i", `color=c=${MP4_SURROUND}:s=${WIDTH * SCALE}x${HEIGHT * SCALE}:r=${FPS}`,
  "-filter_complex", `[0:v]loop=loop=${MP4_LOOPS - 1}:size=32767:start=0[fg];[1:v][fg]overlay=shortest=1,format=yuv420p`,
  "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-movflags", "+faststart", "-an",
  mp4,
]);

// The GIF keeps the screen's rounded corners see-through, so it sits on a light or a dark
// page. A GIF with a transparent colour can't also skip the pixels that didn't change
// between frames (ffmpeg then writes every changed area in full, which makes it several
// times bigger), so: the corners are painted in a key colour that nothing else uses, the
// frames are encoded opaque (unchanged pixels skipped), and only the first frame is marked
// to show the key colour as transparent. The corners never change after that, so they
// stay see-through for the whole loop.
const gif = path.join(docs, "demo.gif");
const KEY = [255, 0, 255];
const keyHex = `0x${KEY.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const gifH = Math.round((GIF_WIDTH * HEIGHT) / WIDTH / 2) * 2;
ffmpeg([
  ...input,
  "-f", "lavfi", "-i", `color=c=0xf4f0e8:s=${WIDTH * SCALE}x${HEIGHT * SCALE}:r=${FPS}`,
  "-f", "lavfi", "-i", `color=c=${keyHex}:s=${GIF_WIDTH}x${gifH}:r=${FPS}`,
  "-filter_complex",
  // colour flattened on paper (no dark fringe from scaling), alpha scaled on its own and cut at 50%
  "[0:v]format=rgba,split[c][m];[m]alphaextract[al];" +
    "[1:v]format=rgba[pb];[pb][c]overlay=shortest=1:format=rgb[flat];" +
    `[flat]scale=${GIF_WIDTH}:${gifH}:flags=lanczos[fs];[al]scale=${GIF_WIDTH}:${gifH}:flags=lanczos,lut=y='if(gte(val,128),255,0)'[as];` +
    "[fs][as]alphamerge[cut];[2:v]format=rgba[kb];[kb][cut]overlay=shortest=1:format=rgb,format=rgb24,split[a][b];" +
    "[a]palettegen=max_colors=255:stats_mode=full[p];" +
    "[b][p]paletteuse=dither=none:diff_mode=rectangle",
  "-loop", "0",
  gif,
]);
keyFirstFrameTransparent(gif, KEY);

/** Marks the first frame's key colour as transparent (an in-place edit of its control block). */
function keyFirstFrameTransparent(file, key) {
  const b = readFileSync(file);
  const table = (start, packed) => ({ start, size: 3 * 2 ** ((packed & 7) + 1), on: (packed & 0x80) !== 0 });
  const nearest = ({ start, size }) => {
    let best = -1, dist = Infinity;
    for (let i = 0; i < size / 3; i++) {
      const d = [0, 1, 2].reduce((s, c) => s + (b[start + 3 * i + c] - key[c]) ** 2, 0);
      if (d < dist) [best, dist] = [i, d];
    }
    return { best, dist };
  };
  const gct = table(13, b[10]);
  let p = 13 + (gct.on ? gct.size : 0);
  let gce = -1;
  while (p < b.length) {
    if (b[p] === 0x21) {
      if (b[p + 1] === 0xf9 && gce < 0) gce = p;
      p += 2;
      while (b[p]) p += b[p] + 1;
      p++;
    } else if (b[p] === 0x2c) {
      const lct = table(p + 10, b[p + 9]);
      const { best, dist } = nearest(lct.on ? lct : gct);
      if (gce < 0 || dist > 600) throw new Error("demo.gif: no control block or no key colour in the first frame");
      b[gce + 3] |= 1; // transparent colour flag
      b[gce + 6] = best;
      writeFileSync(file, b);
      return;
    } else throw new Error(`demo.gif: unexpected block 0x${b[p].toString(16)}`);
  }
}

if (process.argv.includes("--keep")) console.log(`frames kept in ${frames}`);
else rmSync(frames, { recursive: true, force: true });
for (const f of [mp4, gif]) console.log(`${path.relative(process.cwd(), f)}: ${(statSync(f).size / 1024).toFixed(0)} KB`);
