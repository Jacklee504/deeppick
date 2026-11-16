import { test } from "@playwright/test";
import { startDaily } from "./helpers";

/** Screenshot tour of the pixel-art states (not part of the suite — run explicitly). */
test("capture art states", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/rarity");
  await page.waitForTimeout(800);
  await page.screenshot({ path: "shots/ready.png" });
  await startDaily(page);
  await page.screenshot({ path: "shots/armed.png" });

  const play = async (answer: string | null, shot: string) => {
    const input = page.getByLabel("Your answer");
    if (answer) await input.fill(answer);
    await (answer
      ? page.getByRole("button", { name: "Lock answer" }).click()
      : page.getByRole("button", { name: "Pass" }).click());
    await page.getByRole("button", { name: /^(Next|View results)/ }).waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: `shots/${shot}.png` });
    await page.getByRole("button", { name: /^(Next|View results)/ }).click();
    if (shot !== "reveal-topfind") await page.getByLabel("Your answer").waitFor();
  };

  await play("Emu", "reveal-common"); // round 1: common
  await play("Happy Death Day", "reveal-topfind"); // round 2: top find
  await play("England", "reveal-uncommon"); // round 3: uncommon
  await play(null, "reveal-pass"); // round 4: pass
  // Round 5 (deep cut) ends the attempt: the control is "View results" (E2).
  const input = page.getByLabel("Your answer");
  await input.waitFor();
  await input.fill("Panelle");
  await page.getByRole("button", { name: "Lock answer" }).click();
  await page.getByRole("button", { name: "View results" }).waitFor();
  await page.waitForTimeout(250);
  await page.screenshot({ path: "shots/reveal-deepcut.png" });
  await page.getByRole("button", { name: "View results" }).click();
  await page.locator(".total-hero").waitFor();
  await page.waitForTimeout(900); // let the count-up + burst settle
  await page.screenshot({ path: "shots/recap.png" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: "shots/recap.png" });
});
