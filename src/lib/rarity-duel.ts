import { TIER_POINTS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import type { PracticePack } from "@/lib/practice-packs";
import { matchDigAnswer, type DigFind, type DigPrompt } from "@/lib/relic-hunt";

export const DUEL_ROUNDS = 6;
export type DuelPlayer = 0 | 1;
export type DuelPick = { find: DigFind; doubled: boolean } | null;

export function otherDuelPlayer(player: DuelPlayer): DuelPlayer {
  return player === 0 ? 1 : 0;
}

export function firstDuelPlayer(round: number, opener: DuelPlayer): DuelPlayer {
  return round % 2 === 0 ? opener : otherDuelPlayer(opener);
}

export function makeDuelCourse(packs: readonly PracticePack[], previous: readonly DigPrompt[] = [], random = Math.random): DigPrompt[] {
  const unique = new Map(packs.flatMap(({ prompts }) => prompts.map((prompt) => [normalize(prompt.question), prompt] as const)));
  const prior = new Set(previous.map(({ question }) => normalize(question)));
  const pool = [...unique.values()];
  for (let index = pool.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [pool[index], pool[swap]] = [pool[swap]!, pool[index]!];
  }
  const fresh = pool.filter(({ question }) => !prior.has(normalize(question)));
  const eligible = fresh.length < DUEL_ROUNDS ? [...fresh, ...pool.filter(({ question }) => prior.has(normalize(question)))] : fresh;
  const seenCategories = new Set<string>();
  return Array.from({ length: Math.min(DUEL_ROUNDS, eligible.length) }, () => {
    const unseen = eligible.findIndex(({ category }) => !seenCategories.has(category));
    const [prompt] = eligible.splice(Math.max(unseen, 0), 1);
    seenCategories.add(prompt!.category);
    return prompt!;
  });
}

export function resolveDuelGuess(prompt: DigPrompt, guess: string, firstPick: DuelPick) {
  const find = matchDigAnswer(prompt, guess);
  if (!find) return { status: "unrecognized" } as const;
  if (find.name === firstPick?.find.name) return { status: "claimed" } as const;
  return { status: "accepted", find } as const;
}

export function duelRoundScore(pick: DuelPick, other: DuelPick): number {
  if (!pick) return 0;
  const base = TIER_POINTS[pick.find.tier];
  if (!pick.doubled) return base;
  return base > (other ? TIER_POINTS[other.find.tier] : 0) ? base * 2 : 0;
}
