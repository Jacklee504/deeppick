import { describe, expect, it } from "vitest";
import { normalize } from "@/domain/text";
import { DUEL_CONTENT_PACKS } from "@/lib/practice-packs";
import { PRACTICE_SETS } from "@/lib/practice-sets";
import {
  DUEL_ROUNDS,
  duelRoundScore,
  firstDuelPlayer,
  makeDuelCourse,
  resolveDuelGuess,
  type DuelPick,
} from "@/lib/rarity-duel";
import { matchDigAnswer } from "@/lib/relic-hunt";

const packs = [...PRACTICE_SETS, ...DUEL_CONTENT_PACKS];
const [space, chess] = packs[0]!.prompts;

describe("Rarity Duel", () => {
  it("offers six distinct categories and changes every question in a rematch", () => {
    const first = makeDuelCourse(packs, [], () => 0.42);
    const rematch = makeDuelCourse(packs, first, () => 0.42);
    expect(new Set(first.map(({ category }) => category)).size).toBe(DUEL_ROUNDS);
    expect(new Set(rematch.map(({ question }) => normalize(question))).size).toBe(DUEL_ROUNDS);
    expect(rematch.some((prompt) => first.includes(prompt))).toBe(false);
  });

  it("alternates the first claim and gives each player three openings", () => {
    expect(Array.from({ length: DUEL_ROUNDS }, (_, round) => firstDuelPlayer(round, 0))).toEqual([0, 1, 0, 1, 0, 1]);
    expect(Array.from({ length: DUEL_ROUNDS }, (_, round) => firstDuelPlayer(round, 1))).toEqual([1, 0, 1, 0, 1, 0]);
  });

  it("resolves aliases to one claim and leaves other answers eligible", () => {
    const firstPick: DuelPick = { find: matchDigAnswer(chess!, "Rook")!, doubled: true };
    expect(resolveDuelGuess(chess!, "The castle", firstPick)).toEqual({ status: "claimed" });
    expect(resolveDuelGuess(chess!, "Bishop", firstPick)).toMatchObject({ status: "accepted", find: { name: "Bishop" } });
    expect(resolveDuelGuess(chess!, "Draughts", firstPick)).toEqual({ status: "unrecognized" });
  });

  it("doubles only a strictly rarer pick and leaves the opponent’s regular score intact", () => {
    const common: DuelPick = { find: matchDigAnswer(space!, "Mars")!, doubled: false };
    const equal: DuelPick = { find: matchDigAnswer(space!, "Earth")!, doubled: true };
    const rare: DuelPick = { find: matchDigAnswer(space!, "Neptune")!, doubled: true };
    expect(duelRoundScore(rare, common)).toBe(130);
    expect(duelRoundScore(common, rare)).toBe(25);
    expect(duelRoundScore(equal, common)).toBe(0);
    expect(duelRoundScore(equal, rare)).toBe(0);
    expect(duelRoundScore(rare, null)).toBe(130);
    expect(duelRoundScore(null, rare)).toBe(0);
  });

  it("gives every authored answer and alias one canonical claim", () => {
    expect(DUEL_CONTENT_PACKS.length).toBeGreaterThan(0);
    for (const { prompts } of packs) {
      for (const prompt of prompts) {
        for (const find of prompt.answers) {
          for (const label of [find.name, ...find.aliases ?? []]) {
            expect(matchDigAnswer(prompt, label)?.name, `${prompt.question} (${label})`).toBe(find.name);
          }
        }
      }
    }
  });
});
