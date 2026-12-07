// Plays rounds of the drawing and timing games through the real interface, answering
// from what is drawn on screen: exactly, or off by a chosen amount.
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { dateKey } from "@/lib/daily";
import { buildSet, CATEGORIES, type CategoryId, type RaroSet, type RaroSetData } from "@/lib/rules/raro";
import { svgToScreen } from "./fixtures";

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** The round's score as shown, once its count-up has settled (two equal reads in a row). */
export async function readPoints(page: Page): Promise<number> {
  const el = page.locator(".rr-points");
  await expect(el).toBeVisible();
  let last = "";
  await expect
    .poll(
      async () => {
        const now = (await el.textContent()) ?? "";
        const settled = now === last;
        last = now;
        return settled;
      },
      { intervals: [250], message: "the score never stopped counting" },
    )
    .toBe(true);
  return Number(last.replace(",", "."));
}

/** Leaves the round's result screen. */
export async function nextRound(page: Page, last: boolean) {
  await expect(page.locator(".round-result")).toBeVisible();
  await button(page, last ? "Ver resultado" : "Próxima rodada").click();
}

/**
 * Marks a point of the plane's own coordinates and waits for the mark to register, which is
 * when the answer button enables. The page can still be moving (a smooth scroll, fonts
 * settling), and a click measured mid-move lands somewhere else, so each try scrolls the
 * plane into view, waits until it holds still, measures the screen position right then,
 * and clicks; if the button didn't enable, it tries again.
 */
async function markPlane(page: Page, x: number, y: number) {
  const plane = page.locator(".plane.is-interactive");
  const confirm = button(page, "Confirmar");
  for (let attempt = 0; attempt < 5; attempt++) {
    await plane.scrollIntoViewIfNeeded();
    let last = "";
    await expect
      .poll(
        async () => {
          const now = JSON.stringify(await plane.boundingBox());
          const still = now === last;
          last = now;
          return still;
        },
        { intervals: [100], timeout: 5000, message: "the plane never held still" },
      )
      .toBe(true);
    const at = await svgToScreen(page, ".plane.is-interactive", x, y);
    await page.mouse.click(at.x, at.y);
    if (await expect(confirm).toBeEnabled({ timeout: 1500 }).then(() => true, () => false)) break;
  }
  // Fails here, clearly and quickly, if the mark never registered
  await expect(confirm, "the mark was never registered").toBeEnabled();
  await confirm.click();
}

/** Centro: finds the circle's centre from three points on the arc and marks it, `off` units to the right. */
export async function playCentro(page: Page, off: number) {
  const ready = button(page, "Mostrar");
  if (await ready.isVisible()) await ready.click();
  const plane = page.locator(".plane.is-interactive");
  await expect(plane).toBeVisible();
  await page.waitForTimeout(900); // the stage scrolls into view each round on phones
  const c = await page.evaluate(() => {
    const path = document.querySelector(".plane .centro-arc") as SVGPathElement;
    const L = path.getTotalLength();
    const [a, b, d] = [0.05, 0.5, 0.95].map((f) => path.getPointAtLength(L * f));
    const D = 2 * (a.x * (b.y - d.y) + b.x * (d.y - a.y) + d.x * (a.y - b.y));
    const sq = (p: DOMPoint) => p.x ** 2 + p.y ** 2;
    return {
      x: (sq(a) * (b.y - d.y) + sq(b) * (d.y - a.y) + sq(d) * (a.y - b.y)) / D,
      y: (sq(a) * (d.x - b.x) + sq(b) * (a.x - d.x) + sq(d) * (b.x - a.x)) / D,
    };
  });
  await markPlane(page, c.x + off, c.y);
}

/** Medida: reads the shown line's length, then draws one `factor` times as long. */
export async function playMedida(page: Page, factor: number) {
  await button(page, "Mostrar").click();
  await expect(page.locator(".span-target path").first()).toBeAttached();
  const len = await page.evaluate(() => (document.querySelector(".span-target path") as SVGPathElement).getTotalLength());
  const plane = page.locator(".plane.is-interactive");
  await expect(plane).toBeVisible({ timeout: 5000 });
  await page.waitForTimeout(600);
  const g = await page.evaluate(() => {
    const l = document.querySelector(".span-guide") as SVGLineElement;
    const [x1, y1, x2, y2] = [l.x1, l.y1, l.x2, l.y2].map((v) => v.baseVal.value);
    const n = Math.hypot(x2 - x1, y2 - y1);
    return { x1, y1, dx: (x2 - x1) / n, dy: (y2 - y1) / n };
  });
  const want = len * factor;
  await markPlane(page, g.x1 + g.dx * want, g.y1 + g.dy * want);
}

/** Chegada: watches the ball's speed and taps when it should arrive, `late` ms after. */
export async function playChegada(page: Page, late: number) {
  await button(page, "Soltar a bola").click();
  await expect(page.locator(".track-seam")).toBeAttached();
  await page.evaluate(async (late) => {
    const ball = document.querySelector(".track-seam")!.parentNode as SVGGElement;
    const x = () => Number(ball.getAttribute("transform")!.match(/translate\(([-\d.]+)/)![1]);
    const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
    while (x() <= 26.5) await frame();
    // Measure on frame timestamps: the same clock the game moves the ball with
    const t1 = await frame();
    const x1 = x();
    await new Promise((r) => setTimeout(r, 300));
    const t2 = await frame();
    const x2 = x();
    const speed = (x2 - x1) / (t2 - t1);
    const arrive = t2 + (290 - x2) / speed;
    await new Promise((r) => setTimeout(r, Math.max(0, arrive + late - performance.now())));
    document.querySelector(".tap-pad")!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  }, late);
}

/**
 * Raro's answers for a question, from the server the page is on: the same set the page
 * loaded (a day's set is pinned, so asking again gets the same one).
 */
export async function raroSet(request: APIRequestContext, category: CategoryId, day = dateKey()): Promise<RaroSet> {
  const res = await request.get(`/api/raro/set?d=${day}&c=${encodeURIComponent(category)}`);
  expect(res.ok(), `the answers to ${category} didn't load`).toBe(true);
  return buildSet((await res.json()) as RaroSetData);
}

/** Raro: reads the question, then types its rarest answer, its most common, or one in between. */
export async function playRaro(page: Page, pick: "rarest" | "common" | number) {
  const prompt = (await page.locator(".raro-prompt").textContent())!.trim();
  const id = (Object.keys(CATEGORIES) as CategoryId[]).find((c) => CATEGORIES[c].prompt === prompt);
  expect(id, `unknown question "${prompt}"`).toBeDefined();
  const { entries } = await raroSet(page.request, id!);
  const entry =
    pick === "rarest" ? entries.at(-1)! : pick === "common" ? entries[0] : entries[Math.round(pick * (entries.length - 1))];
  const input = page.locator(".raro-input");
  await input.fill(entry.name);
  // The answer button enables once the page has its answers too
  await expect(button(page, "Responder")).toBeEnabled();
  // Enter answers with the text as typed (no suggestion is highlighted), like the button
  await input.press("Enter");
}
