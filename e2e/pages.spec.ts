import { test, expect } from "@playwright/test";
import { BASE } from "./helpers";

/**
 * Page-level regressions found in the round-12 screen audit: the archive
 * date screen described *today's* puzzle (and could resume today's ranked
 * attempt), the 5-link header clipped on phones, and archive rows wrapped
 * mid-token. These run on a narrow phone viewport by default.
 */
test.use({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true });

test("archive date screen describes that date, not today", async ({ page, request }) => {
  const status = await request.get(`${BASE}/api/game/rarity/status`);
  const body = (await status.json()) as {
    archive: { utcDate: string; displayNumber: number }[];
  };
  const entry = body.archive[0];
  expect(entry, "the dev database needs at least one archive date").toBeTruthy();

  await page.goto(`/rarity/archive/${entry!.utcDate}`);
  await expect(page.getByText(`Puzzle #${entry!.displayNumber}`)).toBeVisible();
  await expect(page.getByText(entry!.utcDate).first()).toBeVisible();
  // Archive runs never touch the streak.
  await expect(page.getByText(/never affects your streak/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Play this archive date" })).toBeVisible();
});

test("archive date screen does not resume today's ranked attempt", async ({ page }) => {
  // Start today's daily (armed round), then open an archive date: the dated
  // screen must show its own ready card, not today's live round.
  await page.goto("/rarity");
  await page.getByRole("button", { name: /^(Start today|Continue)/ }).click();
  await page.getByLabel("Your answer").waitFor();

  const status = await page.request.get(`${BASE}/api/game/rarity/status`);
  const { archive } = (await status.json()) as { archive: { utcDate: string }[] };
  await page.goto(`/rarity/archive/${archive[0]!.utcDate}`);

  await expect(page.getByRole("button", { name: "Play this archive date" })).toBeVisible();
  await expect(page.getByLabel("Your answer")).toHaveCount(0);
});

test("header links all fit on a 320px screen", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  const links = ["Expedition", "Daily", "Collection", "Archive", "Plus"];
  for (const name of links) {
    const box = await nav.getByRole("link", { name, exact: true }).boundingBox();
    expect(box!.x + box!.width, `${name} link is inside the viewport`).toBeLessThanOrEqual(320);
    expect(box!.width, `${name} link has a real tap target`).toBeGreaterThan(20);
  }
  // And the page never scrolls sideways.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("unknown pages keep the player in the game", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  const play = page.getByRole("link", { name: /Play today/i });
  await expect(play).toBeVisible();
  await play.click();
  await expect(page).toHaveURL(/\/rarity$/);
});

test("unknown archive dates explain the archive instead of 404ing bare", async ({ page }) => {
  await page.goto("/rarity/archive/2019-01-01");
  await expect(page.getByRole("heading", { name: /isn.t in the archive/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /Browse the archive/i })).toBeVisible();
  await page.goto("/rarity/archive/not-a-date");
  await expect(page.getByRole("heading", { name: /Unknown archive date/i })).toBeVisible();
});
