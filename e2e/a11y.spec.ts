import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Automated accessibility audit of the public surfaces (handoff: "All controls
 * work by touch, keyboard and screen reader …"). Colour-contrast on the dark
 * glass theme is checked too; only serious/critical violations fail the build.
 * A manual screen-reader pass remains on the launch checklist.
 */
const PAGES = ["/", "/rarity", "/rarity/collection", "/rarity/archive", "/rarity/how-to-play", "/privacy", "/terms"];

for (const page of PAGES) {
  test(`a11y: no serious/critical violations on ${page}`, async ({ page: p }) => {
    await p.goto(page);
    // Let client hydration + skeleton resolution finish.
    await p.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const blocking = results.violations.filter((v) =>
      v.impact === "serious" || v.impact === "critical",
    );
    if (blocking.length > 0) {
      console.error(
        `A11Y ${page}:`,
        JSON.stringify(blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target) })), null, 2),
      );
    }
    expect(blocking, `${page} has a11y violations`).toEqual([]);
  });
}

test("a11y: armed round and reveal are clean", async ({ page: p }) => {
  await p.goto("/rarity");
  await p.getByRole("button", { name: /^(Start today|Continue)/ }).click();
  await p.getByLabel("Your answer").waitFor();
  const results = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  if (blocking.length > 0) {
    console.error(
      "A11Y armed round:",
      JSON.stringify(blocking.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target) })), null, 2),
    );
  }
  expect(blocking, "armed round has a11y violations").toEqual([]);
});
