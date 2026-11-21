import { TIER_POINTS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import type { PracticePack } from "@/lib/practice-packs";

export type DigPrompt = PracticePack["prompts"][number];
export type DigFind = DigPrompt["answers"][number];

export type HuntJournal = {
  best: number | null;
  finds: Record<string, string[]>;
};

export const HUNT_JOURNAL_PREFIX = "dk:hunt-journal:v1:";
const RELIC_MIN_POINTS = TIER_POINTS.deep_cut;

export function matchDigAnswer(prompt: DigPrompt, guess: string): DigFind | undefined {
  const key = normalize(guess);
  const shortKey = key.replace(/^(the |year of (the )?)/, "");
  return prompt.answers.find(({ name, aliases = [] }) =>
    [name, ...aliases].some((label) => {
      const normalized = normalize(label);
      return normalized === key || normalized === shortKey;
    }),
  );
}

export function beatsFind(held: DigFind, attempt: DigFind | undefined): boolean {
  return !!attempt && TIER_POINTS[attempt.tier] > TIER_POINTS[held.tier];
}

/** Filter obsolete prompt keys and labels when a pack's content changes. */
export function readHuntJournal(pack: PracticePack, raw: string | null): HuntJournal {
  let saved: Partial<HuntJournal> | undefined;
  try {
    saved = raw ? JSON.parse(raw) : undefined;
  } catch {
    // An unavailable or damaged save is treated as an empty journal.
  }
  const score = saved?.best;
  const maxScore = pack.prompts.length * TIER_POINTS.top_find;
  const best = typeof score === "number" && Number.isInteger(score) && score >= 0 && score <= maxScore ? score : null;
  const finds = Object.fromEntries(pack.prompts.map((prompt) => {
    const known = saved?.finds?.[prompt.question];
    return [
      prompt.question,
      prompt.answers.filter(({ name }) => Array.isArray(known) && known.includes(name)).map(({ name }) => name),
    ];
  }));
  return { best, finds };
}

export function mergeHuntJournals(left: HuntJournal, right: HuntJournal): HuntJournal {
  const scores = Math.max(left.best ?? -1, right.best ?? -1);
  const questions = new Set([...Object.keys(left.finds), ...Object.keys(right.finds)]);
  return {
    best: scores < 0 ? null : scores,
    finds: Object.fromEntries([...questions].map((question) => [
      question, [...new Set([...(left.finds[question] ?? []), ...(right.finds[question] ?? [])])],
    ])),
  };
}

export function recordHuntFind(journal: HuntJournal, prompt: DigPrompt, find: DigFind): HuntJournal {
  const known = journal.finds[prompt.question] ?? [];
  if (known.includes(find.name)) return journal;
  return { ...journal, finds: { ...journal.finds, [prompt.question]: [...known, find.name] } };
}

export function discoveriesAt(prompt: DigPrompt, journal: HuntJournal) {
  const known = journal.finds[prompt.question] ?? [];
  const answers = prompt.answers.filter((answer) => known.includes(answer.name));
  return { answers, deep: answers.some(({ tier }) => TIER_POINTS[tier] >= RELIC_MIN_POINTS) };
}

export function siteProgress(pack: PracticePack, journal: HuntJournal) {
  const prompts = pack.prompts.map((prompt) => discoveriesAt(prompt, journal));
  return {
    prompts,
    discovered: prompts.reduce((total, prompt) => total + prompt.answers.length, 0),
    available: pack.prompts.reduce((total, prompt) => total + prompt.answers.length, 0),
    depth: prompts.filter(({ deep }) => deep).length,
  };
}

export function huntCollection(packs: readonly PracticePack[], journals: Record<string, HuntJournal>) {
  const sites = packs.map((pack) => {
    const journal = journals[pack.id] ?? readHuntJournal(pack, null);
    const { depth } = siteProgress(pack, journal);
    const maxScore = pack.prompts.length * TIER_POINTS.top_find;
    return { pack, depth, relic: depth === pack.prompts.length, best: journal.best, maxScore };
  });
  const relics = sites.filter(({ relic }) => relic).length;
  const perfect = sites.filter(({ best, maxScore }) => best === maxScore).length;
  // Finish the closest site first. Ties follow the order on the board.
  const nextRelic = sites.filter(({ relic }) => !relic).sort((a, b) => b.depth - a.depth)[0];
  const nextPerfect = sites.filter(({ best, maxScore }) => best !== maxScore)
    .sort((a, b) => (b.best ?? 0) / b.maxScore - (a.best ?? 0) / a.maxScore)[0];
  return { sites, relics, perfect, nextRelic, nextPerfect };
}
