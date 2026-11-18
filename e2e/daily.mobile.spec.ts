import { test, expect } from "@playwright/test";
import { playRound, startDaily, MOBILE } from "./helpers";

test.use(MOBILE);

const COMMON = ["Emu", "Groundhog Day", "Brazil", "Californium", "Hummus"];

test("mobile happy path: full daily on a phone viewport", async ({ page }) => {
  await startDaily(page);
  for (const answer of COMMON) await playRound(page, answer);
  await expect(page.locator(".total-hero")).toHaveText("125");
  await expect(page.getByText(/Rarity #\d+/)).toBeVisible();
});

test("no horizontal overflow at 320 px, playing included", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/rarity");
  const overflowAtReady = await page.evaluate(
    () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
  );
  expect(overflowAtReady).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Start today’s game" }).click();
  await page.getByLabel("Your answer").waitFor();
  const overflowInRound = await page.evaluate(
    () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
  );
  expect(overflowInRound).toBeLessThanOrEqual(1);
  await playRound(page, "Emu");
  const overflowAtReveal = await page.evaluate(
    () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
  );
  expect(overflowAtReveal).toBeLessThanOrEqual(1);
});

test("reduced motion: play loop completes without animation dependencies", async ({ page, browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  await startDaily(p);
  await playRound(p, "Emu");
  await expect(p.getByText("Round 2 of 5")).toBeVisible();
  await ctx.close();
});

test("touch targets are at least 44 px", async ({ page }) => {
  await startDaily(page);
  for (const name of ["Lock answer", "Pass"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
});

test("deep-cut find reveals the Collected chip", async ({ page }) => {
  await startDaily(page);
  await page.getByLabel("Your answer").fill("Weka");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.getByText("Collected")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Next/ })).toBeVisible();
});

test("perfect run: five top finds score 500 and celebrate", async ({ page }) => {
  test.setTimeout(90_000);
  await startDaily(page);
  // Demo daily's top finds (content/rarity/demo-live.json).
  for (const answer of ["Kākāpō", "Happy Death Day", "Uruguay", "Hafnium", "Chana masala"]) {
    await playRound(page, answer);
  }
  await expect(page.locator(".total-hero")).toHaveText("500");
  await expect(page.getByText(/Perfect run/)).toBeVisible();
});
