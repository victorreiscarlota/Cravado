// Records the README demo from real practice rounds of Centro, Chegada and Raro, then
// frames them in frame.html and writes docs/demo.mp4 and docs/demo.gif. See playwright.config.ts.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Browser, type BrowserContext, type Page, type Route } from "@playwright/test";
import { CATEGORIES, getList, type CategoryId } from "@/lib/rules/raro";
import { svgToScreen } from "../../tests/e2e/fixtures";
import { playChegada, readPoints } from "../../tests/e2e/play";

const WORK = path.join(__dirname, ".work");
const VIEW = { width: 390, height: 640 };

type Mark = { at: number; x?: number; y?: number };
type Shot = { at: number; file: string };
type Take = { game: string; shots: Shot[]; marks: Record<string, Mark> };

/**
 * DEMO_PROXY=1 fetches the site through Playwright instead of the browser's own network
 * (for sandboxes where Chrome cannot connect, even to localhost) and drops every other request.
 * The site's font files always go this way, so the file:// frame page may use them.
 */
async function throughPlaywright(context: BrowserContext) {
  const site = new URL(test.info().project.use.baseURL!).origin;
  const pass = async (route: Route, cors = false) => {
    const req = route.request();
    const res = await fetch(req.url(), {
      method: req.method(),
      headers: req.headers(),
      body: req.postData() ?? undefined,
      redirect: "manual",
    }).catch(() => null);
    if (!res) return route.abort();
    const headers = Object.fromEntries(res.headers);
    // fetch has already unpacked the body
    delete headers["content-encoding"];
    for (const h of ["content-length", "transfer-encoding", "connection", "keep-alive"]) delete headers[h];
    if (cors) headers["access-control-allow-origin"] = "*";
    await route.fulfill({ status: res.status, headers, body: Buffer.from(await res.arrayBuffer()) });
  };
  if (process.env.DEMO_PROXY) {
    await context.route("**/*", (r) => {
      const url = r.request().url();
      return url.startsWith(site) ? pass(r) : url.startsWith("file:") ? r.continue() : r.abort();
    });
  }
  await context.route(`${site}/_next/static/media/**`, (r) => pass(r, true));
}

/**
 * A fresh phone-sized page with sound off and test plays kept out of the counts. It films
 * itself through Chrome's screencast: one JPEG per painted frame, stamped with the time.
 */
async function recordingPage(browser: Browser, game: string) {
  const dir = path.join(WORK, "raw", game);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 2 });
  await throughPlaywright(context);
  await context.route("**/_vercel/**", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
  await context.route("**/api/players", (r) =>
    r.request().method() === "GET" ? r.fulfill({ json: { today: 0 } }) : r.fulfill({ status: 204 }),
  );
  await context.route("**/api/raro/miss", (r) => r.fulfill({ status: 204 }));
  await context.addInitScript(() => {
    sessionStorage.setItem("cravado:intro", "1");
    localStorage.setItem("cravado:sound", "off");
  });
  const page = await context.newPage();
  const shots: Shot[] = [];
  const cdp = await context.newCDPSession(page);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = path.join(dir, `${String(shots.length + 1).padStart(5, "0")}.jpg`);
    writeFileSync(file, Buffer.from(data, "base64"));
    shots.push({ at: metadata.timestamp ?? Date.now() / 1000, file });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VIEW.width * 2, maxHeight: VIEW.height * 2 });
  const marks: Record<string, Mark> = {};
  const mark = (name: string, at?: { x: number; y: number }) => (marks[name] = { at: Date.now() / 1000, ...at });
  const finish = async (): Promise<Take> => {
    await cdp.send("Page.stopScreencast").catch(() => {});
    await context.close();
    return { game, shots, marks };
  };
  return { page, mark, finish };
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function centro(browser: Browser) {
  const { page, mark, finish } = await recordingPage(browser, "centro");
  await page.goto("/centro");
  await button(page, "Treinar").click();
  const ready = button(page, "Mostrar");
  if (await ready.isVisible()) await ready.click();
  await expect(page.locator(".plane.is-interactive")).toBeVisible();
  await page.waitForTimeout(900);
  mark("start");
  await page.waitForTimeout(1200);
  const c = await page.evaluate(() => {
    const p = document.querySelector(".plane .centro-arc") as SVGPathElement;
    const L = p.getTotalLength();
    const [a, b, d] = [0.05, 0.5, 0.95].map((f) => p.getPointAtLength(L * f));
    const D = 2 * (a.x * (b.y - d.y) + b.x * (d.y - a.y) + d.x * (a.y - b.y));
    const sq = (q: DOMPoint) => q.x ** 2 + q.y ** 2;
    return {
      x: (sq(a) * (b.y - d.y) + sq(b) * (d.y - a.y) + sq(d) * (a.y - b.y)) / D,
      y: (sq(a) * (d.x - b.x) + sq(b) * (a.x - d.x) + sq(d) * (b.x - a.x)) / D,
    };
  });
  // A good mark, a hair off: a real player rarely lands it exactly
  const s = await svgToScreen(page, ".plane.is-interactive", c.x + 3, c.y - 2);
  mark("tap", s);
  await page.mouse.click(s.x, s.y);
  await page.waitForTimeout(500);
  const ok = button(page, "Confirmar");
  const box = (await ok.boundingBox())!;
  mark("confirm", { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await ok.click();
  await readPoints(page);
  mark("scored");
  await page.waitForTimeout(1500);
  mark("end");
  return finish();
}

async function chegada(browser: Browser) {
  const { page, mark, finish } = await recordingPage(browser, "chegada");
  await page.goto("/chegada");
  await button(page, "Treinar").click();
  await expect(button(page, "Soltar a bola")).toBeVisible();
  await page.waitForTimeout(600);
  mark("start");
  // The pad shows once the ball is out: read where it is while the round plays
  const played = playChegada(page, 0);
  const pad = (await page.locator(".tap-pad").boundingBox())!;
  await played;
  mark("tap", { x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 });
  await readPoints(page);
  mark("scored");
  await page.waitForTimeout(1500);
  mark("end");
  return finish();
}

async function raro(browser: Browser) {
  const { page, mark, finish } = await recordingPage(browser, "raro");
  await page.goto("/raro");
  await button(page, "Treinar").click();
  const input = page.locator(".raro-input");
  await expect(input).toBeVisible();
  await page.waitForTimeout(600);
  mark("start");
  const prompt = (await page.locator(".raro-prompt").textContent())!.trim();
  const id = (Object.keys(CATEGORIES) as CategoryId[]).find((c) => CATEGORIES[c].prompt === prompt)!;
  const { entries } = getList(id);
  // Not the rarest of all (that would look rehearsed), but one few people give
  const entry = entries[Math.round(0.8 * (entries.length - 1))];
  const ib = (await input.boundingBox())!;
  mark("tap", { x: ib.x + ib.width / 2, y: ib.y + ib.height / 2 });
  await input.click();
  await input.pressSequentially(entry.name, { delay: 70 });
  await page.waitForTimeout(300);
  const ok = button(page, "Responder");
  const box = (await ok.boundingBox())!;
  mark("confirm", { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await ok.click();
  await readPoints(page);
  mark("scored");
  await page.waitForTimeout(2500);
  mark("end");
  return finish();
}

const SCENES = {
  centro: { name: "Centro", color: "#6a4bc4", caption: "Toque onde está o centro" },
  chegada: { name: "Chegada", color: "#5e7a10", caption: "Toque quando a bola chegar" },
  raro: { name: "Raro", color: "#b93955", caption: "Responda o que pouca gente lembraria" },
} as const;
const FPS = 25;

const ffmpeg = (...args: string[]) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);

test("record the demo", async ({ browser }) => {
  mkdirSync(WORK, { recursive: true });
  const takesFile = path.join(WORK, "takes.json");
  // DEMO_REUSE=1 frames the last recording again (to tweak frame.html without replaying)
  const takes: Take[] =
    process.env.DEMO_REUSE && existsSync(takesFile)
      ? JSON.parse(readFileSync(takesFile, "utf8"))
      : [await centro(browser), await chegada(browser), await raro(browser)];
  writeFileSync(takesFile, JSON.stringify(takes, null, 2));

  // Cut each take from just before the first move to a moment after the score, as frames
  const { GAMES } = await import("@/lib/games");
  let at = 0;
  const scenes = takes.map((take) => {
    const { start, end } = take.marks;
    // Early enough for the first hint to show up before its tap
    const from = Math.min(start.at, take.marks.tap.at - 0.95) - 0.1;
    const dur = end.at - from;
    const rel = (p: string) => path.relative(__dirname, p).replaceAll("\\", "/");
    const shots = take.shots.map((x) => ({ at: x.at - from, src: rel(x.file) }));
    const hints = (["tap", "confirm"] as const)
      .filter((m) => take.marks[m])
      .map((m) => ({ at: take.marks[m].at - from, x: take.marks[m].x!, y: take.marks[m].y!, hold: m === "tap" ? 0.3 : 0.15 }));
    const scene = {
      ...SCENES[take.game as keyof typeof SCENES],
      short: GAMES.find((g) => g.slug === take.game)!.short,
      start: at,
      dur,
      shots,
      hints,
    };
    at += dur;
    return scene;
  });

  // Frame every moment in frame.html and screenshot it
  const comp = path.join(WORK, "comp");
  rmSync(comp, { recursive: true, force: true });
  mkdirSync(comp, { recursive: true });
  const context = await browser.newContext({ viewport: { width: 720, height: 800 } });
  await throughPlaywright(context);
  const page = await context.newPage();
  // The site's own fonts (Archivo, JetBrains Mono), for the wordmark and the captions
  await page.goto("/sobre");
  const fonts = await page.evaluate(() => {
    const css: string[] = [];
    for (const sheet of document.styleSheets) {
      for (const rule of sheet.cssRules) {
        if (rule instanceof CSSFontFaceRule) {
          css.push(rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, u) => `url("${new URL(u, sheet.href ?? location.href).href}")`));
        }
      }
    }
    const root = getComputedStyle(document.documentElement);
    return { css: css.join(" "), sans: root.getPropertyValue("--font-sans"), mono: root.getPropertyValue("--font-mono") };
  });
  await page.goto(pathToFileURL(path.join(__dirname, "frame.html")).href);
  await page.evaluate((t) => (window as unknown as { setup: (t: unknown) => Promise<unknown> }).setup(t), {
    fonts,
    fps: FPS,
    scale: 340 / VIEW.width,
    scenes,
  });
  const frames = Math.round(at * FPS);
  for (let i = 0; i < frames; i++) {
    await page.evaluate((t) => (window as unknown as { render: (t: number) => Promise<void> }).render(t), i / FPS);
    await page.screenshot({ path: path.join(comp, `${String(i + 1).padStart(4, "0")}.png`) });
  }
  await context.close();

  const docs = path.join(__dirname, "..");
  const input = ["-framerate", String(FPS), "-i", path.join(comp, "%04d.png")];
  ffmpeg(...input, "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(docs, "demo.mp4"));
  ffmpeg(
    ...input,
    "-vf",
    "fps=12.5,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
    "-loop",
    "0",
    path.join(docs, "demo.gif"),
  );
});
