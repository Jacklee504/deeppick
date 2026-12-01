import { test, expect } from "@playwright/test";
import { playRound, startDaily, BASE, DESKTOP } from "./helpers";

test.use(DESKTOP);

const COMMON = ["Emu", "Groundhog Day", "Brazil", "Californium", "Hummus"];
const LAYERS = ["Cave Mouth", "Moss Grotto", "Crystal Fault", "Ember Bridge", "The Vault"];

test("desktop happy path: play, recap, collection, share", async ({ page }) => {
  await startDaily(page);
  // Deep cut in round 1 to earn a collection card.
  await playRound(page, "Weka");
  for (let i = 1; i < 5; i++) await playRound(page, COMMON[i]!);

  // Recap
  await expect(page.locator(".total-hero")).toHaveText("185");
  await expect(page.getByText("Your rarest find")).toBeVisible();
  await page.getByText("Review answers").click();
  // All five rounds correct → review shows "You: <answer>" rows.
  await expect(page.getByText(/You:/).first()).toContainText("Weka");

  await page.getByRole("link", { name: "Open your weekly dig journal" }).click();
  await expect(page.getByRole("heading", { name: "Weekly dig journal" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /Weka/ })).toBeVisible();

  // Collection card for the deep cut
  await page.goto("/rarity/collection");
  await expect(page.locator(".coll-card").filter({ hasText: "Weka" })).toBeVisible();

  // Share: spoiler-free link (the game page shows the completed recap directly)
  await page.goto("/rarity");
  await page.getByRole("button", { name: "Share result" }).click();
  await expect(page.getByText("Share link created.")).toBeVisible();
});
/** E4 (own ranked total in the archive index) is covered server-side in
 *  tests/integration.test.ts — today's daily cannot appear in the archive
 *  index during a browser run, and archive replays are unranked by design. */

test("anonymous status is uncached and exposes the yesterday-continue field", async ({ request }) => {
  const res = await request.get("/api/game/rarity/status");
  expect(res.headers()["set-cookie"]).toBeUndefined();
  expect(res.headers()["cache-control"]).toBe("no-store");
  const body = (await res.json()) as { ok?: boolean; yesterdayContinue?: unknown };
  expect(body.ok).toBe(true);
  // Null outside 00:00–00:30 UTC with no open unfinished attempt; the field
  // must always be present so the client can rely on it.
  expect("yesterdayContinue" in body).toBe(true);
  expect(body.yesterdayContinue === null || typeof body.yesterdayContinue === "object").toBe(true);
});

test("keyboard play and visible focus", async ({ page }) => {
  await startDaily(page);
  const input = page.getByLabel("Your answer");
  await input.press("Tab");
  await input.focus();
  await input.press("Enter"); // keyboard-first: Enter locks the empty input (rejected inline, not fatal)
  await input.fill("Emu");
  await input.press("Enter");
  await expect(page.locator(".reveal-name")).toHaveText("Emu");
  // Keyboard focus on the next control shows the focus ring.
  await page.keyboard.press("Tab");
  const outline = await page.getByRole("button", { name: /^(Next|View results)/ }).evaluate(
    (el) => getComputedStyle(el).outlineWidth,
  );
  await page.getByRole("button", { name: /^(Next|View results)/ }).click();
  expect(outline).not.toBe("0px");
});

test("near miss requires an explicit Confirm within the deadline (no auto-commit)", async ({ page }) => {
  await startDaily(page);
  const input = page.getByLabel("Your answer");
  await input.fill("Ostrih"); // one edit from Ostrich
  await page.getByRole("button", { name: "Lock answer" }).click();
  // Suggestion appears with Confirm focused (E50: the focused control decides).
  await expect(page.getByText("Did you mean")).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm" })).toBeFocused();
  // Confirm scores the accepted answer.
  await page.getByRole("button", { name: "Confirm" }).click();
  await expect(page.locator(".reveal-name")).toHaveText("Ostrich");
});

test("near miss Edit returns to the input without scoring", async ({ page }) => {
  await startDaily(page);
  const input = page.getByLabel("Your answer");
  await input.fill("Ostrih");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.getByText("Did you mean")).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByLabel("Your answer")).toBeFocused();
  await expect(page.getByLabel("Your answer")).toHaveValue("Ostrih");
  // Lock the corrected spelling directly.
  await input.fill("Ostrich");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.locator(".reveal-name")).toHaveText("Ostrich");
});

test("pass resolves for zero and the round advances", async ({ page }) => {
  await startDaily(page);
  await page.getByRole("button", { name: "Pass", exact: true }).click();
  await expect(page.getByText("No accepted answer locked")).toBeVisible();
  await page.getByRole("button", { name: /^Next/ }).click();
  // Round 2 is armed; passing again keeps the flow alive.
  await page.getByRole("button", { name: "Pass", exact: true }).click();
  await expect(page.getByText("No accepted answer locked")).toBeVisible();
});

test("reload restores the committed reveal", async ({ page }) => {
  await startDaily(page);
  const input = page.getByLabel("Your answer");
  await input.fill("Emu");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await expect(page.locator(".reveal-name")).toHaveText("Emu");
  await page.reload();
  await expect(page.locator(".reveal-name")).toHaveText("Emu");
  await page.getByRole("button", { name: /^Next/ }).click();
  await expect(page.getByText("Round 2 of 5")).toBeVisible();
});

test("unranked archive replay works end to end", async ({ page }) => {
  await page.goto("/rarity/archive");
  await expect(page.locator(".arch-row").filter({ hasText: "2026-11-13" })).toBeVisible();
  // Themed day shows its tag.
  await expect(page.locator(".arch-row").filter({ hasText: "on the move" })).toBeVisible();
  await page.locator(".arch-row").filter({ hasText: "2026-11-14" }).click();
  await page.getByRole("button", { name: "Play this archive date" }).click();
  await page.getByLabel("Your answer").waitFor();
  // Full unranked replay through the recap (completion path for archive mode).
  await playRound(page, "Tour de France");
  await playRound(page, "Titanic");
  await playRound(page, "Volkswagen");
  await playRound(page, "Bullitt");
  await playRound(page, "A380");
  // Recap opens with the unranked marker and total out of 500.
  await expect(page.getByText("Archive (unranked)")).toBeVisible();
  await expect(page.getByText("out of 500")).toBeVisible();
});
