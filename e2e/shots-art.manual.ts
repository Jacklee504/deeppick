/**
 * Manual screenshot tour of every screen and reveal state (not part of the
 * suite). Needs the dev server on :3030 and the embedded DB.
 *
 *   SHOTS_DIR=/some/dir TAG=after npx tsx e2e/shots-art.manual.ts
 *
 * Writes `${TAG}-{m|d}-NN-name.png` for a 375px phone and a 1280px desktop.
 * Each device uses a fresh browser context, so a fresh guest identity.
 */
import { chromium, type Page, type BrowserContextOptions } from "@playwright/test";
import crypto from "node:crypto";
import pg from "pg";

const BASE = process.env.DK_BASE ?? "http://localhost:3030";
const OUT = process.env.SHOTS_DIR ?? "shots";
const TAG = process.env.TAG ?? "tour";
const DB = process.env.TOUR_DB ?? "postgres://deeppick:deeppick@127.0.0.1:5433/deeppick";
const ONLY = process.env.ONLY; // "m" or "d" to run one device
const errors: string[] = [];

async function grantPlus(page: Page) {
  const cookie = (await page.context().cookies()).find((c) => c.name.includes("guest"));
  if (!cookie) return;
  const hash = crypto.createHash("sha256").update(cookie.value).digest("hex");
  const c = new pg.Client(DB);
  await c.connect();
  const g = await c.query<{ id: string }>("SELECT id FROM guests WHERE token_hash = $1", [hash]);
  if (g.rows[0]) {
    await c.query(
      `INSERT INTO entitlements (guest_id, product, active, source, expires_at)
       VALUES ($1, 'plus', true, 'manual', NULL)
       ON CONFLICT (guest_id, product) DO UPDATE SET active = true`,
      [g.rows[0].id],
    );
  }
  await c.end();
}

const nextBtn = (page: Page) => page.getByRole("button", { name: /^(Next|View results)/ });

async function lock(page: Page, answer: string | null) {
  const input = page.getByLabel("Your answer");
  await input.waitFor();
  if (answer) {
    await input.fill(answer);
    await page.getByRole("button", { name: /^Lock/ }).click();
  } else {
    await page.getByRole("button", { name: "Pass" }).click();
  }
}

async function tour(dev: "m" | "d", opts: BrowserContextOptions) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...opts, baseURL: BASE });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12_000);
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${dev}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${dev}: PAGEERROR ${e.message}`));
  const shot = async (name: string, full = false, delay = 0) => {
    if (delay) await page.waitForTimeout(delay);
    await page.screenshot({ path: `${OUT}/${TAG}-${dev}-${name}.png`, fullPage: full });
  };

  for (const [path, name] of [
    ["/", "01-home"],
    ["/rarity", "02-ready"],
    ["/rarity/archive", "20-archive"],
    ["/rarity/collection", "21-collection-empty"],
    ["/rarity/stats", "22-stats-gated"],
    ["/plus", "23-plus"],
    ["/rarity/how-to-play", "24-howto"],
    ["/privacy", "25-privacy"],
    ["/no-such-page", "26-404"],
  ] as const) {
    await page.goto(path);
    await shot(name, true, 700);
  }
  // Error state: the status API is unreachable.
  await page.route("**/api/game/rarity/status", (r) => r.abort());
  await page.goto("/rarity");
  await shot("27-error", false, 900);
  await page.unroute("**/api/game/rarity/status");

  await page.goto("/rarity");
  await page.locator("main button.primary").first().click();
  await page.getByLabel("Your answer").waitFor();
  await shot("03-armed", false, 500);
  if (dev === "m") {
    // Rare, Top find, Uncommon, Pass, Deep cut.
    await page.getByLabel("Your answer").fill("Kiw");
    await shot("04-typing", false, 150);
    await lock(page, "Kiwi");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("05-reveal-rare-early", false, 150);
    await shot("05-reveal-rare", false, 1600);
    await nextBtn(page).click();
    await lock(page, "Happy Death Day");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("06-reveal-top-early", false, 350);
    await shot("06-reveal-top", false, 2000);
    await nextBtn(page).click();
    await lock(page, "England");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("07-reveal-uncommon", false, 1600);
    await nextBtn(page).click();
    await lock(page, null);
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("08-reveal-pass", false, 1200);
    await nextBtn(page).click();
    await lock(page, "Panelle");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("09-reveal-deep", false, 1800);
  } else {
    // Common, typo confirm, unrecognised then Top find, Rare, Common.
    await lock(page, "Emu");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("05-reveal-common", false, 1600);
    await nextBtn(page).click();
    await page.getByLabel("Your answer").fill("Groundhg Day");
    await page.getByRole("button", { name: /^Lock/ }).click();
    await page.getByRole("button", { name: /^Confirm/ }).waitFor();
    await shot("06-suggestion", false, 300);
    await page.getByRole("button", { name: /^Confirm/ }).click();
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await nextBtn(page).click();
    await page.getByLabel("Your answer").fill("Narnia");
    await page.getByRole("button", { name: /^Lock/ }).click();
    await shot("07-unrecognised", false, 600);
    await lock(page, "Uruguay");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await shot("08-reveal-top", false, 2000);
    await nextBtn(page).click();
    await lock(page, "Polonium");
    await nextBtn(page).waitFor({ timeout: 15_000 });
    await nextBtn(page).click();
    await lock(page, "Hummus");
    await nextBtn(page).waitFor({ timeout: 15_000 });
  }
  await nextBtn(page).click();
  await page.locator(".total-hero").waitFor();
  await shot("10-recap-early", false, 350);
  await shot("10-recap", false, 2600);
  await shot("11-recap-full", true);
  // Headless Chromium has no share sheet: the copy fallback path shows.
  await page.evaluate(() => { (navigator as unknown as { share?: unknown }).share = undefined; });
  const share = page.getByRole("button", { name: /^Share/ }).first();
  if (await share.count()) {
    await share.click();
    await shot("12-share", true, 700);
  }
  await page.goto("/rarity");
  await shot("13-ready-done", true, 900);
  await page.goto("/");
  await shot("14-home-done", true, 900);
  await page.goto("/rarity/collection");
  await shot("28-collection", true, 800);
  await grantPlus(page);
  await page.goto("/rarity/stats");
  await shot("29-stats", true, 800);
  await page.goto("/plus");
  await shot("30-plus-member", true, 800);
  await page.goto("/rarity/archive");
  await shot("31-archive-plus", true, 800);
  await page.goto("/rarity/archive/2026-11-17");
  await shot("32-archive-date", true, 900);
  await browser.close();
}

(async () => {
  if (ONLY !== "d") {
    await tour("m", { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  }
  if (ONLY !== "m") await tour("d", { viewport: { width: 1280, height: 860 } });
  console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "no console errors");
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
