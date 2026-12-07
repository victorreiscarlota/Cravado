// The guard between the game screens and the ranking: play a real daily challenge through
// the interface, then score the saved answers with the server's own function. The two must
// agree exactly, or the ranking would show players different numbers than the game did.
import { ROUNDS } from "@/lib/config";
import { dateKey } from "@/lib/daily";
import { sum } from "@/lib/format";
import type { GameSlug } from "@/lib/games";
import { scoreDaily } from "@/lib/rules";
import { expect, test } from "./fixtures";
import { nextRound, playCentro, playChegada, playMedida, playRaro, raroSet, readPoints } from "./play";

type Saved = { rounds: number[]; answers?: unknown[]; done: boolean };

const plays: [GameSlug, (page: import("@playwright/test").Page, i: number) => Promise<void>][] = [
  ["centro", (page, i) => playCentro(page, [0, 4, 8, 16, 30][i])],
  ["medida", (page, i) => playMedida(page, [1, 1.03, 1.08, 0.9, 1.25][i])],
  ["chegada", (page, i) => playChegada(page, [0, 60, -120, 250, 500][i])],
  ["raro", (page, i) => playRaro(page, (["rarest", "common", 0.5, 0.8, 0.2] as const)[i])],
];

for (const [slug, play] of plays) {
  test(`${slug}: the server scores a daily exactly as the game showed it`, async ({ page }) => {
    await page.goto(`/${slug}`);
    await page.getByRole("radio", { name: "Fácil" }).click();
    await page.getByRole("button", { name: "Jogar", exact: true }).click();
    const shown: number[] = [];
    for (let i = 0; i < ROUNDS; i++) {
      await play(page, i);
      shown.push(await readPoints(page));
      await nextRound(page, i === ROUNDS - 1);
    }
    await expect(page.locator(".score-big")).toBeVisible();

    const day = dateKey();
    const saved = await page.evaluate(
      ([slug, day]) => JSON.parse(localStorage.getItem("cravado:v2")!).daily[slug].facil[day] as Saved,
      [slug, day] as const,
    );
    expect(saved.done).toBe(true);
    expect(saved.rounds).toEqual(shown);
    expect(saved.answers).toHaveLength(ROUNDS);

    // JSON round trip, as the answers travel to the server; Raro's answers for the day are
    // the ones the server pinned, read from it as the ranking would
    const server = await scoreDaily(slug, "facil", day, JSON.parse(JSON.stringify(saved.answers)), {
      raroSet: (category, d) => raroSet(page.request, category, d),
    });
    expect(server, "the server refused answers the game produced").not.toBeNull();
    expect(server!.scores).toEqual(saved.rounds);
    expect(server!.total).toBe(Math.round(sum(saved.rounds) * 10));
  });
}
