import { expect, GAMES, overflow, settle, test } from "./fixtures";
import { CATEGORIES, type CategoryId } from "@/lib/rules/raro";
import { nextRound, playCentro, playChegada, playMedida, playRaro, raroSet, readPoints } from "./play";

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
    // Answers are read once the round's set has loaded: the button says when
    await expect(page.getByRole("button", { name: "Responder", exact: true })).toBeEnabled();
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

  test("raro: suggestions as you type, chosen with the keyboard or a tap, on a narrow phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/raro");
    await page.getByRole("radio", { name: "Fácil" }).click();
    await page.getByRole("button", { name: "Treinar", exact: true }).click();
    const input = page.getByRole("combobox");
    const list = page.getByRole("listbox", { name: "Sugestões" });

    /** The suggestions' names, once they hold still (they catch up with the typing a moment later). */
    const settled = async () => {
      let names = "";
      await expect
        .poll(async () => {
          const now = (await list.locator(".raro-option-name").allTextContents()).join("|");
          const still = now === names;
          names = now;
          return still;
        }, { intervals: [250] })
        .toBe(true);
      return names.split("|");
    };

    /** Types the start of one of the round's answers and waits for suggestions. */
    const typeStart = async () => {
      const prompt = (await page.locator(".raro-prompt").textContent())!.trim();
      const id = (Object.keys(CATEGORIES) as CategoryId[]).find((c) => CATEGORIES[c].prompt === prompt)!;
      const { entries } = await raroSet(page.request, id);
      await expect(page.locator(".raro-note")).not.toContainText("Carregando");
      await input.pressSequentially(entries[Math.floor(entries.length / 3)].name.slice(0, 3), { delay: 30 });
      await expect(list).toBeVisible();
      await settled();
      const options = list.getByRole("option");
      expect(await options.count()).toBeGreaterThan(0);
      expect(await options.count()).toBeLessThanOrEqual(6);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      const box = (await list.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      return options;
    };

    // Arrows and Enter: the highlighted suggestion is the answer
    let options = await typeStart();
    await input.press("ArrowDown");
    await expect(input).toHaveAttribute("aria-activedescendant", /option-0$/);
    await expect(options.first()).toHaveAttribute("aria-selected", "true");
    const chosen = (await options.first().locator(".raro-option-name").textContent())!;
    await input.press("Enter");
    await expect(page.locator(".round-result")).toBeVisible();
    await expect(page.locator(".rr-rows dd").first()).toHaveText(chosen);
    await nextRound(page, false);

    // Escape closes the list and keeps the text; a tap answers with what was tapped
    options = await typeStart();
    await input.press("Escape");
    await expect(list).toHaveCount(0);
    await expect(input).not.toHaveValue("");
    await input.press("End");
    await input.press("Backspace");
    await expect(list).toBeVisible();
    const tapped = (await settled()).at(-1)!;
    await options.filter({ has: page.locator(".raro-option-name", { hasText: tapped }) }).last().click();
    await expect(page.locator(".round-result")).toBeVisible();
    await expect(page.locator(".rr-rows dd").first()).toHaveText(tapped);
  });
});
