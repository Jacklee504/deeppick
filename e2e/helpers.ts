import type { Page, BrowserContextOptions } from "@playwright/test";

export const BASE = "http://localhost:3030";

/** One round: fill the answer, lock it, wait for the reveal, advance.
 *  Round five's explicit control is "View results" (E2). */
export async function playRound(page: Page, answer: string): Promise<void> {
  const input = page.getByLabel("Your answer");
  await input.fill(answer);
  await page.getByRole("button", { name: "Lock answer" }).click();
  // Reveal replaces the input; wait for the next-round control.
  await page.getByRole("button", { name: /^(Next|View results)/ }).waitFor();
  await page.getByRole("button", { name: /^(Next|View results)/ }).click();
}

export async function startDaily(page: Page): Promise<void> {
  await page.goto("/rarity");
  await page.getByRole("button", { name: /^(Start today|Continue)/ }).click();
  await page.getByLabel("Your answer").waitFor();
}

export const DESKTOP: BrowserContextOptions = { viewport: { width: 1280, height: 800 } };
export const MOBILE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
};
