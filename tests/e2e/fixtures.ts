import { test as base, expect, type Page } from "@playwright/test";

/**
 * Every test page skips the first-visit intro, and fails the test if the page throws
 * or logs an error. Checked after each test.
 */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
      page.on("console", (m) => {
        // The dev server's live-reload socket dropping is not the site's doing (never in production)
        if (m.type() === "error" && !/WebSocket connection to 'ws:\/\/(127\.0\.0\.1|localhost)/.test(m.text())) {
          errors.push(`console: ${m.text()}`);
        }
      });
      // Vercel's analytics scripts: served only on Vercel's hosting (a production build run
      // locally answers 404), and test visits shouldn't count as real ones anywhere
      await page.route("**/_vercel/**", (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "" }));
      // Test plays never count as real players, or as answers real players gave or missed
      await page.route("**/api/players", (route) =>
        route.request().method() === "GET" ? route.fulfill({ json: { today: 0 } }) : route.fulfill({ status: 204 }),
      );
      await page.route("**/api/raro/miss", (route) => route.fulfill({ status: 204 }));
      await page.route("**/api/raro/hit", (route) => route.fulfill({ status: 204 }));
      await page.addInitScript(() => sessionStorage.setItem("cravado:intro", "1"));
      await use(errors);
      expect(errors, "errors on the page").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const ROUTES = ["/", "/tom", "/cor", "/angulo", "/quantos", "/ritmo", "/tempo", "/centro", "/medida", "/chegada", "/raro", "/perfil", "/ranking", "/catedras", "/sobre", "/privacidade"];
export const GAMES = ["tom", "cor", "angulo", "quantos", "ritmo", "tempo", "centro", "medida", "chegada", "raro"] as const;

/** Waits for fonts and a moment of quiet, so measurements are of the settled page. */
export async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** How many CSS pixels the page is wider than the screen (0 is good). */
export const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

/** Where a point on an SVG's own coordinates lands on screen. */
export const svgToScreen = (page: Page, selector: string, x: number, y: number) =>
  page.evaluate(
    ([sel, x, y]) => {
      const svg = document.querySelector(sel as string) as SVGSVGElement;
      const p = new DOMPoint(x as number, y as number).matrixTransform(svg.getScreenCTM()!);
      return { x: p.x, y: p.y };
    },
    [selector, x, y] as const,
  );
