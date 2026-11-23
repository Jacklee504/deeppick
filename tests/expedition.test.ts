import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TIER_POINTS, type Tier } from "@/domain/scoring";
import { addDays } from "@/domain/clock";
import {
  beginExpedition, buildExpedition, completedExpeditionContract, dailyExpeditionDate, dailyExpeditionSeed, expeditionContract,
  expeditionHaul, expeditionValue, EXPEDITION_MAX_SCORE, FULL_TORCH,
  playExpedition, readExpeditionBests, readWeeklyExpeditionBests, recordExpeditionBest, recordWeeklyExpeditionBest, RISK_BONUS,
  weeklyExpeditionDate, weeklyExpeditionSeed, type ExpeditionRun,
} from "@/lib/expedition";
import { EXPEDITION_CONTENT_PACKS } from "@/lib/expedition-packs";
import { matchDigAnswer } from "@/lib/relic-hunt";

const seed = "testcave";
const deck = buildExpedition(seed);
const answerFor = (run: ExpeditionRun, tier: Tier) => deck[run.room].answers.find((answer) => answer.tier === tier)!;
const topFind = (run: ExpeditionRun) => playExpedition(run, deck, { type: "guess", guess: answerFor(run, "top_find").name });
const advance = (run: ExpeditionRun) => playExpedition(topFind(run), deck, { type: "continue" });

describe("Expedition", () => {
  it("keeps the Daily Descent fixed within a UTC day and rotates at midnight", () => {
    const seed = dailyExpeditionSeed(new Date("2026-11-22T00:00:00Z"));
    expect(dailyExpeditionDate(seed)).toBe("2026-11-22");
    expect(dailyExpeditionSeed(new Date("2026-11-22T23:59:59Z"))).toBe(seed);
    const next = dailyExpeditionSeed(new Date("2026-11-23T00:00:00Z"));
    expect(dailyExpeditionDate(next)).toBe("2026-11-23");
    expect(buildExpedition(seed)).not.toEqual(buildExpedition(next));
    expect(dailyExpeditionDate("day120261131")).toBeUndefined();
  });

  it("gives everyone one weekly map until Monday at midnight UTC", () => {
    const monday = weeklyExpeditionSeed(new Date("2026-11-16T00:00:00Z"));
    expect(weeklyExpeditionDate(monday)).toBe("2026-11-16");
    expect(weeklyExpeditionSeed(new Date("2026-11-22T23:59:59Z"))).toBe(monday);
    const next = weeklyExpeditionSeed(new Date("2026-11-23T00:00:00Z"));
    expect(weeklyExpeditionDate(next)).toBe("2026-11-23");
    expect(buildExpedition(next)).not.toEqual(buildExpedition(monday));
    expect(weeklyExpeditionDate("week120260230")).toBeUndefined();
    expect(weeklyExpeditionDate("week120261122")).toBeUndefined();
  });

  it("preserves the full room, prompt and answer data for existing weekly and regular links", () => {
    const seeds = ["week120261116", "week120261123", "aaaaaa", "legacycave42"];
    const decks = seeds.map(buildExpedition);
    expect(createHash("sha256").update(JSON.stringify(decks)).digest("hex")).toBe(
      "43b477f5bcd68c1f1acd739b3828125dabeaeea00ec5bed88b6a27c0724ca6f8",
    );
  });

  it("keeps the highest banked haul for each recently played weekly map", () => {
    const first = "week120261116";
    const second = "week120261123";
    const saved = recordWeeklyExpeditionBest({ [first]: 450, [second]: 220 }, first, 290);
    expect(saved).toEqual({ [first]: 450, [second]: 220 });
    expect(recordWeeklyExpeditionBest(saved, first, 670)[first]).toBe(670);
    const entries = Array.from({ length: 27 }, (_, index) => {
      const date = addDays("2026-11-16", index * 7);
      return [weeklyExpeditionSeed(new Date(`${date}T00:00:00Z`)), index];
    });
    const parsed = readWeeklyExpeditionBests(JSON.stringify(Object.fromEntries(entries)));
    expect(Object.keys(parsed)).toHaveLength(26);
    expect(parsed[first]).toBeUndefined();
    expect(recordWeeklyExpeditionBest(parsed, first, 0)[first]).toBe(0);
    expect(Object.keys(recordWeeklyExpeditionBest(parsed, first, 0))).toHaveLength(26);
    expect(readWeeklyExpeditionBests(JSON.stringify({
      [first]: "450", [second]: EXPEDITION_MAX_SCORE + 1, week120261130: -1,
      week120261207: 4.1, week120261214: 0, "not-weekly": 400,
    }))).toEqual({ week120261214: 0 });
    expect(readWeeklyExpeditionBests("broken")).toEqual({});
  });

  it("keeps an independent personal best on each daily map", () => {
    const first = "day120261122";
    const second = "day120261123";
    const scores = readExpeditionBests(JSON.stringify({ [first]: 360, [second]: 0, week120261116: 110 }), dailyExpeditionDate);
    expect(recordExpeditionBest(scores, first, 130)).toEqual({ [first]: 360, [second]: 0 });
    expect(recordExpeditionBest(scores, second, 410)).toEqual({ [first]: 360, [second]: 410 });
  });

  it("requires the two chosen finds and a Vault escape to complete a survey contract", () => {
    const contract = expeditionContract(seed);
    expect(expeditionContract(seed)).toEqual(contract);
    const fork = advance(beginExpedition(seed));
    const upper = playExpedition(fork, deck, { type: "enter", room: contract[0] });
    const campFork = advance(advance(upper));
    expect(completedExpeditionContract(playExpedition(campFork, deck, { type: "extract" }), contract)).toBe(false);
    const lower = playExpedition(campFork, deck, { type: "enter", room: contract[1] });
    const escaped = advance(advance(advance(lower)));
    expect(completedExpeditionContract(escaped, contract)).toBe(true);
    expect(completedExpeditionContract({ ...escaped, trail: escaped.trail.filter(({ room }) => room !== contract[0]) }, contract)).toBe(false);
  });
  it("uses one distinct prompt at each stop and replays the same map from a shared seed", () => {
    expect(buildExpedition(seed)).toEqual(deck);
    expect(buildExpedition("newroute")).not.toEqual(deck);
    expect(new Set(Object.values(deck).map(({ question }) => question)).size).toBe(8);
  });

  it("gives every authored answer and alias a canonical match", () => {
    expect(EXPEDITION_CONTENT_PACKS.flatMap(({ prompts }) => prompts)).toHaveLength(10);
    for (const { prompts } of EXPEDITION_CONTENT_PACKS) {
      for (const prompt of prompts) {
        expect(prompt.answers.filter(({ tier }) => tier === "top_find").length).toBeGreaterThan(0);
        for (const find of prompt.answers) {
          for (const label of [find.name, ...(find.aliases ?? [])]) {
            expect(matchDigAnswer(prompt, label)?.name, `${prompt.question} (${label})`).toBe(find.name);
          }
        }
      }
    }
  });

  it("trades a held find for a higher tier and bonus only on a strictly better guess", () => {
    const initial = beginExpedition(seed);
    const common = answerFor(initial, "common");
    const held = playExpedition(initial, deck, { type: "guess", guess: common.name });
    const gambit = playExpedition(held, deck, { type: "risk" });
    const won = topFind(gambit);
    expect(won.trail[0]).toMatchObject({ outcome: "deeper", points: TIER_POINTS.top_find + RISK_BONUS });
    expect(won.torch).toBe(FULL_TORCH);
    const lost = playExpedition(gambit, deck, { type: "guess", guess: common.name });
    expect(lost.trail[0]).toMatchObject({ outcome: "lost", points: 0 });
    expect(lost.trail[0]?.torchesSpent).toBe(1);
    expect(lost.torch).toBe(FULL_TORCH - 1);
  });

  it("charges one torch for a distinct mistake and lets a safe passage relight one", () => {
    const initial = beginExpedition(seed);
    const missed = playExpedition(initial, deck, { type: "guess", guess: "not eligible" });
    const repeated = playExpedition(missed, deck, { type: "guess", guess: "Not Eligible" });
    expect(repeated.torch).toBe(FULL_TORCH - 1);
    expect(repeated.phase).toEqual({ kind: "answer", rejected: "repeat" });
    const fork = advance(repeated);
    expect(fork.phase.kind).toBe("route");
    expect(playExpedition(fork, deck, { type: "enter", room: "vault" })).toBe(fork);
    const grotto = playExpedition(fork, deck, { type: "enter", room: "grotto" });
    const relit = topFind(grotto);
    expect(relit.torch).toBe(FULL_TORCH);
    expect(relit.trail.at(-1)).toMatchObject({ room: "grotto", relit: 1 });
    expect(relit.trail[0]?.torchesSpent).toBe(1);
  });

  it("only permits early extraction at camp and doubles the Vault loot on a full route", () => {
    const fork = advance(beginExpedition(seed));
    expect(playExpedition(fork, deck, { type: "extract" })).toBe(fork);
    const fault = playExpedition(fork, deck, { type: "enter", room: "fault" });
    const camp = advance(fault);
    const choice = advance(camp);
    const extraction = playExpedition(choice, deck, { type: "extract" });
    expect(extraction.phase).toEqual({ kind: "finish", end: "cashed-out" });
    expect(expeditionHaul(extraction)).toBe(345);

    const bridge = playExpedition(choice, deck, { type: "enter", room: "bridge" });
    const ruins = advance(bridge);
    const vault = advance(ruins);
    expect(vault.room).toBe("vault");
    const escaped = advance(vault);
    expect(escaped.phase).toEqual({ kind: "finish", end: "escaped" });
    expect(escaped.trail).toHaveLength(6);
    expect(escaped.trail.at(-1)?.points).toBe(200);
    expect(expeditionHaul(escaped)).toBe(780);
  });

  it("makes the richer bridge cost two torches per wrong answer, ending when the last one goes out", () => {
    const mouthFork = advance(beginExpedition(seed));
    const camp = advance(playExpedition(mouthFork, deck, { type: "enter", room: "grotto" }));
    const campFork = advance(camp);
    const bridge = playExpedition(campFork, deck, { type: "enter", room: "bridge" });
    expect(expeditionValue(bridge.room, answerFor(bridge, "top_find"))).toBe(135);
    const firstLoss = playExpedition(bridge, deck, { type: "guess", guess: "wrong example one" });
    const secondLoss = playExpedition(firstLoss, deck, { type: "guess", guess: "wrong example two" });
    const collapse = playExpedition(secondLoss, deck, { type: "guess", guess: "wrong example three" });
    expect(firstLoss.torch).toBe(3);
    expect(secondLoss.torch).toBe(1);
    expect(collapse.torch).toBe(0);
    expect(collapse.trail.at(-1)?.torchesSpent).toBe(5);
    expect(expeditionHaul(collapse)).toBe(300);
    expect(collapse.phase).toEqual({ kind: "finish", end: "dark" });
    expect(beginExpedition("another").torch).toBe(FULL_TORCH);
  });
});
