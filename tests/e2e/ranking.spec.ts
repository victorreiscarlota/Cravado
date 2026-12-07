import { expect, overflow, settle, test } from "./fixtures";

// Without Clerk and Redis keys (CI builds without them) the ranking is switched off and its
// API answers 503: these tests are about the ranking working, so they sit out there.
test.beforeEach(async ({ request }) => {
  const res = await request.get("/api/ranking/me");
  test.skip(res.status() === 503, "the ranking is off without Clerk and Redis keys");
});

test.describe("ranking page", () => {
  test("loads, and the filters change the board", async ({ page }) => {
    await page.goto("/ranking");
    await settle(page);
    await expect(page.locator("h1")).toHaveText("Ranking");
    await expect(page.locator(".ranking-caption")).toContainText("Soma dos jogos de hoje");
    await page.locator(".seg-option", { hasText: "Geral" }).click();
    await expect(page).toHaveURL(/quando=geral/);
    await page.locator(".seg-option", { hasText: "Difícil" }).click();
    await expect(page).toHaveURL(/nivel=dificil/);
    await page.locator(".rank-game", { hasText: "Medida" }).click();
    await expect(page).toHaveURL(/jogo=medida/);
    await expect(page.locator('[aria-current="page"]', { hasText: "Medida" })).toBeVisible();
    await expect(page.locator(".ranking-caption")).toContainText("Média por desafio");
    await page.locator(".rank-game", { hasText: "Todos" }).click();
    await expect(page).not.toHaveURL(/jogo=/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("invites signed-out visitors to sign in", async ({ page }) => {
    await page.goto("/ranking");
    await expect(page.locator(".ranking-you")).toContainText("Entre para participar");
  });

  test("ignores nonsense in the address", async ({ page }) => {
    const res = await page.goto("/ranking?quando=ontem&nivel=extremo&jogo=xadrez");
    expect(res?.status()).toBe(200);
    await expect(page.locator(".ranking-caption")).toContainText("Soma dos jogos de hoje");
  });

  test("the footer links to the ranking", async ({ page }) => {
    await page.goto("/sobre");
    await page.locator('footer a[href="/ranking"]').click();
    await expect(page).toHaveURL(/\/ranking$/);
  });
});

test.describe("ranking API", () => {
  test("refuses signed-out requests", async ({ request }) => {
    const submit = await request.post("/api/ranking/submit", {
      data: { slug: "tom", difficulty: "facil", day: "2026-12-03", answers: [] },
    });
    expect(submit.status()).toBe(401);
    expect((await request.get("/api/ranking/me")).status()).toBe(401);
    expect((await request.post("/api/ranking/me", { data: { optIn: true } })).status()).toBe(401);
  });

  test("does not answer other methods", async ({ request }) => {
    expect((await request.get("/api/ranking/submit")).status()).toBe(405);
  });

  test("player search answers short queries cleanly", async ({ request }) => {
    const res = await request.get("/api/players/search?q=a");
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ players: [] });
  });
});
