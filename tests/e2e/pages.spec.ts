import { expect, overflow, ROUTES, settle, test } from "./fixtures";

test.describe("every page", () => {
  for (const route of ROUTES) {
    test(`${route} loads with no errors and nothing off screen`, async ({ page }) => {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await settle(page);
      await expect(page).toHaveTitle(/Cravado/);
      await expect(page.locator("main")).toBeVisible();
      expect(await overflow(page), "page wider than the screen").toBeLessThanOrEqual(0);
      // The header stays on one line
      const header = await page.locator(".header-row").boundingBox();
      expect(header!.height).toBeLessThanOrEqual(80);
    });
  }

  test("an unknown address shows the not-found page", async ({ page, errors }) => {
    const res = await page.goto("/nao-existe");
    expect(res?.status()).toBe(404);
    await expect(page.locator("main")).toContainText(/não/i);
    // The browser logs the 404 itself; that one is expected
    errors.splice(0, errors.length, ...errors.filter((e) => !/404/.test(e)));
  });

  test("the files Google and crawlers read are served", async ({ request }) => {
    for (const path of ["/robots.txt", "/sitemap.xml", "/ads.txt", "/icon.svg"]) {
      expect((await request.get(path)).status(), path).toBe(200);
    }
    expect(await (await request.get("/sitemap.xml")).text()).toContain("/ranking");
  });

  test("narrow phones at 300% text have no horizontal overflow on home, profile, and catedras", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    for (const route of ["/", "/perfil", "/perfil/invalid-id", "/catedras", "/catedra/entrar"]) {
      await page.goto(route);
      await settle(page);
      await page.evaluate(() => {
        document.documentElement.style.fontSize = "300%";
      });
      expect(await overflow(page), `${route} wider than 320px at 300% text`).toBeLessThanOrEqual(0);
    }
  });

  test("public profile route handles unknown or unavailable profiles cleanly", async ({ page }) => {
    const res = await page.goto("/perfil/user_1234567890abcdef");
    expect(res?.status()).toBe(200);
    await settle(page);
    await expect(page.locator(".profile-back")).toHaveAttribute("href", "/ranking");
    await expect(page.locator(".profile-unavailable")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("catedra routes handle unknown slugs and invalid invite codes cleanly", async ({ page }) => {
    for (const route of ["/catedra/nao-existe-aqui", "/catedra/entrar?c=INVALID"]) {
      const res = await page.goto(route);
      expect(res?.status()).toBe(200);
      await settle(page);
      await expect(page.locator(".profile-unavailable")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  });
});
