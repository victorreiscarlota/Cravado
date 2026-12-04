import { expect, GAMES, overflow, settle, test } from "./fixtures";
import { nextRound, playCentro, playChegada, playMedida, playRaro, readPoints } from "./play";

test.describe("every game", () => {
  for (const slug of GAMES) {
    test(`${slug}: practice reaches the answer screen`, async ({ page }) => {
      await page.goto(`/${slug}`);
      await settle(page);
      await page.getByRole("button", { name: "Treinar", exact: true }).click();
      const ready = page.locator(".ready .btn");
      if (await ready.count()) await ready.first().click();
      // Whatever the game answers with: a plane, a pad, a slider, a number box, or a confirm button
      const answerUi = page.locator(
        '.plane.is-interactive, .tap-pad, .hold-pad, .count input, .raro-input, [role="slider"], .btn-game:has-text("Confirmar")',
      );
      await expect(answerUi.first()).toBeVisible({ timeout: 30_000 });
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }
});

test.describe("full practice rounds", () => {
  test("centro: an exact mark scores 10, a far one less", async ({ page }) => {
    await page.goto("/centro");
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    await playCentro(page, 0);
    expect(await readPoints(page)).toBe(10);
    await nextRound(page, false);
    await playCentro(page, 30);
    expect(await readPoints(page)).toBeLessThan(5);
  });

  test("medida: the same length scores 10, a quarter longer less", async ({ page }) => {
    await page.goto("/medida");
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    await playMedida(page, 1);
    expect(await readPoints(page)).toBe(10);
    await nextRound(page, false);
    await playMedida(page, 1.25);
    expect(await readPoints(page)).toBeLessThan(5);
  });

  test("chegada: a tap on time scores high, a late one less", async ({ page }) => {
    await page.goto("/chegada");
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    await playChegada(page, 0);
    const onTime = await readPoints(page);
    expect(onTime).toBeGreaterThanOrEqual(8);
    await nextRound(page, false);
    await playChegada(page, 400);
    expect(await readPoints(page)).toBeLessThan(onTime);
  });

  test("raro: the rarest answer scores 10, the most common 1", async ({ page }) => {
    await page.goto("/raro");
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    await playRaro(page, "rarest");
    expect(await readPoints(page)).toBe(10);
    await expect(page.locator(".sounding-lead")).toBeVisible();
    await nextRound(page, false);
    await playRaro(page, "common");
    expect(await readPoints(page)).toBe(1);
  });

  test("raro: an answer not on the list never counts; you try again or skip", async ({ page }) => {
    await page.route("**/api/raro/miss", (route) => route.fulfill({ status: 204 }));
    await page.goto("/raro");
    await page.getByRole("radio", { name: "Fácil" }).click();
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    const input = page.locator(".raro-input");
    await input.fill("Xyzzyland");
    await input.press("Enter");
    await expect(page.locator(".raro-note")).toContainText("não está na lista");
    await expect(input).toHaveValue("Xyzzyland");
    await expect(page.locator(".round-result")).toHaveCount(0);
    await playRaro(page, "rarest");
    expect(await readPoints(page)).toBe(10);
    await nextRound(page, false);
    await page.getByRole("button", { name: "Pular", exact: true }).click();
    expect(await readPoints(page)).toBe(0);
  });
});
