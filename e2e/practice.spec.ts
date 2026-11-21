import { test, expect } from "@playwright/test";
import { MOBILE } from "./helpers";

test.use({ ...MOBILE, viewport: { width: 320, height: 700 } });

test("practice works without the daily, saves a best, and offers a fresh set", async ({ page }) => {
  await page.route("**/api/game/rarity/status", (route) => route.fulfill({
    json: { ok: true, puzzle: null, streaks: { current: 0, best: 0 }, nextReset: new Date(Date.now() + 3_600_000).toISOString(), attempt: null },
  }));
  await page.goto("/rarity");
  await page.getByRole("link", { name: "Try practice" }).click();
  await page.getByRole("button", { name: "Start practice" }).click();
  const answer = page.getByLabel("Your answer");

  await answer.fill("Pluto");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.getByRole("alert")).toContainText("Try another spelling");
  await answer.fill("Uranus");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.getByRole("heading", { name: "Uranus" })).toBeVisible();
  await page.getByRole("button", { name: "Next prompt" }).click();
  await page.getByRole("button", { name: "Pass" }).click();
  await expect(page.getByRole("heading", { name: "Round passed" })).toBeVisible();
  await page.getByRole("button", { name: "Next prompt" }).click();
  await answer.fill("Year of the Ram");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await page.getByRole("button", { name: "View practice results" }).click();
  await expect(page.getByRole("heading", { name: "Training Dig Complete" })).toBeFocused();
  await expect(page.locator(".practice-total")).toHaveText("200 / 300");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);

  await page.getByRole("button", { name: "Next set" }).click();
  await expect(page.getByRole("heading", { name: /Great Lakes/ })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Your best.*200\/300/)).toBeVisible();
  await page.getByLabel("Choose a set").selectOption({ label: "Bat Cave" });
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByRole("heading", { name: /defensive positions in baseball/ })).toBeVisible();
});
