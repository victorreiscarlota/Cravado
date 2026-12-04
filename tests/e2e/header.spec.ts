import { expect, GAMES, settle, test } from "./fixtures";

test.describe("header", () => {
  test("the games are reachable: as a row of names on wide screens, a menu otherwise", async ({ page }) => {
    await page.goto("/medida");
    await settle(page);
    const toggle = page.locator(".nav-toggle");
    if (await toggle.isVisible()) {
      await toggle.click();
      const menu = page.locator("#nav-menu");
      await expect(menu.locator("a")).toHaveCount(GAMES.length);
      const box = (await menu.boundingBox())!;
      const width = page.viewportSize()!.width;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
      await menu.locator('a[data-game="chegada"]').click();
      await expect(page).toHaveURL(/\/chegada$/);
      await expect(menu).toBeHidden();
    } else {
      const row = page.locator(".nav-row");
      await expect(row.locator(".row-link")).toHaveCount(GAMES.length);
      // The ruler's marker rests under the game being played, in its colour
      await expect(page.locator(".nav-marker")).toHaveAttribute("data-game", "medida");
      await row.locator('.row-link[data-game="tom"]').hover();
      await expect(page.locator(".nav-marker")).toHaveAttribute("data-game", "tom");
      await row.locator('.row-link[data-game="chegada"]').click();
      await expect(page).toHaveURL(/\/chegada$/);
    }
  });

  test("the theme menu stays on screen, applies a theme and remembers it", async ({ page }) => {
    await page.goto("/");
    await settle(page);
    await page.locator(".theme-button").click();
    const menu = page.locator(".theme-menu");
    await expect(menu.locator(".theme-option")).toHaveCount(18);
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width + 0.5);
    await menu.locator(".theme-option", { hasText: "Oceano" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "oceano");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "oceano");
  });

  test("the sound button turns sound off and remembers it", async ({ page }) => {
    await page.goto("/tom");
    await settle(page);
    const button = page.locator(".sound-toggle");
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator(".intro-note")).toContainText("desligados");
    await page.reload();
    await expect(page.locator(".sound-toggle")).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Ligar sons" }).click();
    await expect(page.locator(".sound-toggle")).toHaveAttribute("aria-pressed", "true");
  });

  test("the intro plays on the first page of a visit only", async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto("/");
    expect(await page.locator(".preloader").evaluate((el) => getComputedStyle(el).display)).not.toBe("none");
    await page.goto("/sobre");
    expect(await page.locator(".preloader").evaluate((el) => getComputedStyle(el).display)).toBe("none");
    await ctx.close();
  });
});
