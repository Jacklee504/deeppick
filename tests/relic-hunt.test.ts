import { describe, expect, it } from "vitest";
import { PRACTICE_SETS } from "@/lib/practice-sets";
import { beatsFind, huntCollection, matchDigAnswer, mergeHuntJournals, readHuntJournal, recordHuntFind, siteProgress } from "@/lib/relic-hunt";

const site = PRACTICE_SETS[0]!;
const [space, chess, zodiac] = site.prompts;

describe("Relic Hunt", () => {
  it("matches accepted aliases without treating foreign answers as finds", () => {
    expect(matchDigAnswer(chess!, "the castle")?.name).toBe("Rook");
    expect(matchDigAnswer(zodiac!, "Year of the ram")?.name).toBe("Goat");
    expect(matchDigAnswer(space!, "Pluto")).toBeUndefined();
  });

  it("only replaces a held answer with a strictly higher tier", () => {
    const mars = matchDigAnswer(space!, "Mars")!;
    expect(beatsFind(mars, matchDigAnswer(space!, "Uranus"))).toBe(true);
    expect(beatsFind(mars, matchDigAnswer(space!, "Earth"))).toBe(false);
    expect(beatsFind(mars, matchDigAnswer(space!, "Pluto"))).toBe(false);
    expect(beatsFind(matchDigAnswer(space!, "Uranus")!, mars)).toBe(false);
  });

  it("counts each canonical answer once and requires a deep find at all three prompts", () => {
    let journal = readHuntJournal(site, null);
    journal = recordHuntFind(journal, chess!, matchDigAnswer(chess!, "castle")!);
    expect(recordHuntFind(journal, chess!, matchDigAnswer(chess!, "rook")!)).toBe(journal);
    journal = recordHuntFind(journal, chess!, matchDigAnswer(chess!, "Bishop")!);
    journal = recordHuntFind(journal, zodiac!, matchDigAnswer(zodiac!, "Ox")!);
    journal = recordHuntFind(journal, space!, matchDigAnswer(space!, "Neptune")!);
    expect(siteProgress(site, journal)).toMatchObject({ discovered: 4, depth: 2 });
    journal = recordHuntFind(journal, space!, matchDigAnswer(space!, "Mercury")!);
    expect(siteProgress(site, journal)).toMatchObject({ discovered: 5, depth: 3 });
  });

  it("merges browser saves and rejects invalid scores and outdated answer data", () => {
    const saved = readHuntJournal(site, JSON.stringify({
      best: 190,
      finds: { [space!.question]: ["Uranus", "Pluto", "Uranus"], "Old question text": ["Check"] },
    }));
    const newer = readHuntJournal(site, JSON.stringify({
      best: 180,
      finds: { [space!.question]: ["Earth"], [zodiac!.question]: ["Ox"] },
    }));
    expect(saved.finds[space!.question]).toEqual(["Uranus"]);
    expect(saved.finds["Old question text"]).toBeUndefined();
    const merged = mergeHuntJournals(saved, newer);
    expect(merged).toMatchObject({
      best: 190,
      finds: { [space!.question]: ["Uranus", "Earth"], [zodiac!.question]: ["Ox"] },
    });
    expect(readHuntJournal(site, "junk").best).toBeNull();
    expect(readHuntJournal(site, '{"best":301}').best).toBeNull();
  });

  it("uses existing finds to fill the cabinet and recommends the closest unclaimed relic", () => {
    const other = PRACTICE_SETS[1]!;
    const first = readHuntJournal(site, null);
    const otherEmpty = readHuntJournal(other, null);
    const prompt = other.prompts[0]!;
    const find = prompt.answers.find(({ tier }) => tier === "top_find")!;
    const inProgress = recordHuntFind(otherEmpty, prompt, find);
    const completed = site.prompts.reduce((journal, question) =>
      recordHuntFind(journal, question, question.answers.find(({ tier }) => tier === "top_find")!), first);

    expect(huntCollection([site, other], {}).nextRelic?.pack.id).toBe(site.id);
    expect(huntCollection([site, other], { [other.id]: inProgress }).nextRelic?.pack.id).toBe(other.id);
    expect(huntCollection([site, other], { [site.id]: completed, [other.id]: inProgress })).toMatchObject({
      relics: 1, nextRelic: { pack: other, depth: 1 },
    });
  });

  it("tracks perfect sites from recorded bests independently of relic progress", () => {
    const packs = PRACTICE_SETS.slice(0, 2);
    const journals = Object.fromEntries(packs.map((pack) => {
      const finds = Object.fromEntries(pack.prompts.map((question) =>
        [question.question, [question.answers.find(({ tier }) => tier === "top_find")!.name]],
      ));
      return [pack.id, readHuntJournal(pack, JSON.stringify({ best: 300, finds }))];
    }));
    const other = packs[1]!;
    const partial = { ...journals, [other.id]: { ...journals[other.id]!, best: 270 } };
    expect(huntCollection(packs, partial)).toMatchObject({
      relics: 2, perfect: 1, nextRelic: undefined, nextPerfect: { pack: other },
    });
    expect(huntCollection(packs, journals)).toMatchObject({
      relics: 2, perfect: 2, nextRelic: undefined, nextPerfect: undefined,
    });
  });
});
