import { expect, GAMES, overflow, settle, test } from "./fixtures";

test.describe("header", () => {
  test("the games are reachable: as a row of names on wide screens, a menu otherwise", async ({ page }) => {
    await page.goto("/medida");
    await settle(page);
    const toggle = page.locator(".nav-toggle");
    if (page.viewportSize()!.width >= 1024) {
      await expect(toggle).toBeHidden();
    }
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

  test("notification bell stays mounted in idle state, marks unread achievements, and transitions cleanly when cleared", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/");
    await settle(page);

    // Idle state: bell is visible with no unread count, and opens an empty drafting-paper drawer
    const bell = page.locator(".ach-bell");
    await expect(bell).toBeVisible();
    await expect(bell).not.toHaveAttribute("data-unread", "true");
    await expect(bell.locator(".ach-bell-count")).toHaveCount(0);
    await bell.click();
    const popover = page.locator(".ach-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toContainText("Tudo em dia");
    await bell.click();
    await expect(popover).toBeHidden();

    // Simulate finishing a perfect 50/50 hard daily run after baseline is established
    await page.evaluate(() => {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
      localStorage.setItem("cravado:ach:seen", JSON.stringify([]));
      localStorage.setItem(
        "cravado:v2",
        JSON.stringify({
          daily: { tom: { dificil: { [today]: { rounds: [10, 10, 10, 10, 10], done: true } } } },
          practice: {},
          prefs: { difficulty: "dificil", lastGame: "tom" },
        }),
      );
      window.dispatchEvent(new StorageEvent("storage", { key: "cravado:v2" }));
    });

    await expect(bell).toHaveAttribute("data-unread", "true");
    await expect(bell).toHaveAttribute("data-rarity", "lendario");
    await expect(bell.locator(".ach-bell-count")).toBeVisible();
    await expect(page.locator(".ach-toast")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);

    // Header stays on one line even with the notification icon on a 320px phone
    const header = (await page.locator(".header-row").boundingBox())!;
    expect(header.height).toBeLessThanOrEqual(80);

    await bell.click();
    await expect(popover).toBeVisible();
    const box = (await popover.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320.5);

    // Clearing notifications transitions the bell to idle instead of vanishing
    await popover.getByRole("button", { name: "Limpar" }).click();
    await expect(bell).toBeVisible();
    await expect(bell).not.toHaveAttribute("data-unread", "true");
    await expect(bell.locator(".ach-bell-count")).toHaveCount(0);
    await expect(popover).toContainText("Tudo em dia");

    // Visiting /perfil shows the compact badge strip & paginated 100 medals cleanly while bell stays idle
    await popover.getByRole("link", { name: /Ver coleção no perfil/i }).click();
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.locator(".badge-rack .badge-card").first()).toBeVisible();
    await expect(page.locator(".profile-badges .badge-chip").first()).toBeVisible();
    await page.locator(".profile-badges .badge-chip").first().hover();
    await page.locator(".badge-rack .badge-card").first().hover();
    await expect(page.locator(".medals .medal")).toHaveCount(12);
    await page.locator(".medal-browser .medal-more-btn").click();
    await expect(page.locator(".medals .medal")).toHaveCount(100);
    await page.locator(".medal-filter", { hasText: "Por jogo" }).click();
    await expect(page.locator(".medals .medal")).toHaveCount(12);
    await page.locator(".medal-browser .medal-more-btn").click();
    await expect(page.locator(".medals .medal")).toHaveCount(40);
    await page.locator(".medal-filter", { hasText: "Todas" }).click();
    await expect(page.locator(".medals .medal")).toHaveCount(12);
    await expect(bell).toBeVisible();
    await expect(bell).not.toHaveAttribute("data-unread", "true");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});
