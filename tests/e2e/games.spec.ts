import { expect, GAMES, overflow, settle, test } from "./fixtures";
import { nextRound, playCentro, playChegada, playMedida, readPoints } from "./play";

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
        '.plane.is-interactive, .tap-pad, .hold-pad, .count input, [role="slider"], .btn-game:has-text("Confirmar")',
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
});
