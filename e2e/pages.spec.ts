import { test, expect } from "@playwright/test";
import { buildExpedition, expeditionValue } from "@/lib/expedition";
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
  const links = ["The Descent", "Daily Dig", "Find Chest", "Past Digs", "Plus"];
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

test("Expedition can bank its current haul at Camp", async ({ page }) => {
  const seed = "aaaaaa";
  const deck = buildExpedition(seed);
  const rooms = ["mouth", "grotto", "camp"] as const;
  const roomPoints: number[] = [];
  const stage = page.getByRole("region", { name: "Current expedition room" });

  await page.goto(`/rarity/expedition?seed=${seed}`);
  for (const room of rooms) {
    if (room === "grotto") {
      await stage.getByRole("button", { name: /^Moss Grotto/ }).click();
    }
    const answer = deck[room].answers.find((entry) => entry.tier === "top_find")!;
    const points = expeditionValue(room, answer);
    roomPoints.push(points);
    await expect(stage.getByRole("heading", { name: deck[room].question })).toBeVisible();
    await stage.getByLabel("Your answer").fill(answer.name);
    await stage.getByRole("button", { name: "Check answer" }).click();
    await expect(stage.getByText(`+${points} pts`, { exact: true })).toBeVisible();
    await stage.getByRole("button", { name: "Go deeper" }).click();
  }

  const haul = roomPoints.reduce((total, points) => total + points, 0);
  await stage.getByRole("button", { name: `Bank ${haul} pts and exit` }).click();
  await expect(stage.getByRole("heading", { name: "You took the lift out" })).toBeVisible();
  await expect(stage.getByText(`${haul} pts brought home`, { exact: true })).toBeVisible();

  const rows = page.getByRole("region", { name: "Expedition log" }).getByRole("listitem");
  await expect(rows).toHaveCount(rooms.length);
  for (const [index, title] of ["Cave Mouth", "Moss Grotto", "Old Camp"].entries()) {
    await expect(rows.nth(index)).toContainText(title);
    await expect(rows.nth(index).getByText(`${roomPoints[index]} pts`, { exact: true })).toBeVisible();
  }

  await expect(stage.getByText(/Replay this map to try Crystal Fault/)).toBeVisible();
  await stage.getByRole("button", { name: "Replay this map" }).click();
  await expect(stage.getByRole("heading", { name: deck.mouth.question })).toBeVisible();
  await expect(page.getByRole("img", { name: "5 of 5 torches left" })).toBeVisible();
});

test("Weekly Cave remembers a banked best on replay and reload", async ({ page }) => {
  const seed = "week120261116";
  const deck = buildExpedition(seed);
  const answer = deck.mouth.answers.find(({ tier }) => tier === "top_find")!;
  const haul = expeditionValue("mouth", answer);
  const stage = page.getByRole("region", { name: "Current expedition room" });
  const best = `Your best on this map · ${haul} pts`;

  await page.goto(`/rarity/expedition?seed=${seed}`);
  await stage.getByLabel("Your answer").fill(answer.name);
  await stage.getByRole("button", { name: "Check answer" }).click();
  await stage.getByRole("button", { name: "Go deeper" }).click();
  await stage.getByRole("button", { name: /^Moss Grotto/ }).click();
  for (const room of [deck.grotto, deck.camp]) {
    await expect(stage.getByRole("heading", { name: room.question })).toBeVisible();
    await stage.getByRole("button", { name: /^Pass/ }).click();
    await stage.getByRole("button", { name: "Go deeper" }).click();
  }
  await stage.getByRole("button", { name: `Bank ${haul} pts and exit` }).click();
  await expect(stage.getByText(`New best on this map · ${haul} pts`)).toBeVisible();
  await stage.getByRole("button", { name: "Replay this map" }).click();
  await expect(page.getByText(best)).toBeVisible();
  await page.reload();
  await expect(page.getByText(best)).toBeVisible();
  await page.goto("/rarity/expedition?seed=week120261123");
  await expect(page.getByRole("heading", { name: "Weekly Cave" })).toBeVisible();
  await expect(page.getByText(best)).toHaveCount(0);
});
