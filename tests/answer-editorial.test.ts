import { describe, expect, it } from "vitest";
import { promptRevisionId, validate, type ContentFile } from "../scripts/import";
import { sampleQuality, validateReport } from "@/server/services/reports";

function reviewedBatch(): ContentFile {
  return {
    _meta: { name: "editorial batch", live: true, approvedBy: "Editor", answerReviewVersion: 1 },
    puzzles: [{
      utcDate: "2026-12-07",
      prompts: ["Birds", "Films", "Food", "Science", "Geography"].map((category) => ({
        promptKey: category.toLowerCase(),
        category,
        prompt: `Name a ${category} example.`,
        scope: "Use the published list.",
        answers: (["common", "uncommon", "rare", "deep_cut", "top_find"] as const).map((tier, i) => ({
          entityKey: `${category}-${i}`,
          canonical: `${category} example ${i}`,
          tier,
          sources: [{ title: "Catalogue", publisher: "Editor", url: "https://example.org/catalogue" }],
          review: { rarityReason: "Calibrated against editorial playtest examples.", concerns: [] },
        })),
      })),
    }],
  };
}

describe("answer review", () => {
  it("requires eligibility evidence and a rarity rationale independently", () => {
    const batch = reviewedBatch();
    const answer = batch.puzzles[0]!.prompts[0]!.answers[0]!;
    expect(() => validate(batch)).not.toThrow();
    const sources = answer.sources;
    answer.sources = [];
    expect(() => validate(batch)).toThrow(/eligibility source/);
    answer.sources = sources;
    answer.review = undefined;
    expect(() => validate(batch)).toThrow(/rarity rationale/);
  });

  it("requires flagged concerns to be resolved and revisions the changed metadata", () => {
    const batch = reviewedBatch();
    const prompt = batch.puzzles[0]!.prompts[0]!;
    const reviewed = promptRevisionId(prompt);
    prompt.answers[0]!.review!.concerns = ["ambiguous"];
    expect(() => validate(batch)).toThrow(/resolve flagged editorial concerns/);
    prompt.answers[0]!.review!.resolution = "Require a complete name to disambiguate.";
    expect(() => validate(batch)).not.toThrow();
    expect(promptRevisionId(prompt)).not.toBe(reviewed);
  });

  it("keeps legacy batches readable and rejects competing records for one entity", () => {
    const batch = reviewedBatch();
    delete batch._meta.answerReviewVersion;
    const prompt = batch.puzzles[0]!.prompts[0]!;
    delete prompt.answers[0]!.review;
    delete prompt.answers[0]!.sources;
    expect(() => validate(batch)).not.toThrow();
    prompt.answers[1]!.entityKey = prompt.answers[0]!.entityKey;
    expect(() => validate(batch)).toThrow(/listed twice/);
  });
});

describe("editorial reports", () => {
  const input = {
    revisionId: "ffb6f0be-26bd-5ed4-8616-80082ec9eac7",
    proposedAnswer: "  My term  ",
    reason: "Here is the intended entity.",
  };

  it("keeps old payloads compatible and distinguishes rejections from wrong matches", () => {
    expect(validateReport(input)).toMatchObject({ ok: true, report: { kind: "other" } });
    expect(validateReport({ ...input, kind: "missing_answer", supportingUrl: "https://example.org" }))
      .toMatchObject({ ok: true, report: { kind: "missing_answer", proposedAnswer: "My term", supportingUrl: "https://example.org" } });
    expect(validateReport({ ...input, kind: "wrong_match" })).toMatchObject({ ok: false });
    expect(validateReport({ ...input, kind: "wrong_match", matchedAnswer: "Returned entity" }))
      .toMatchObject({ ok: true, report: { kind: "wrong_match", matchedAnswer: "Returned entity" } });
  });

  it("rejects malformed revisions, report kinds and evidence links", () => {
    for (const override of [{ revisionId: 5 }, { kind: "invalid" }, { supportingUrl: "file:///tmp/report" }]) {
      expect(validateReport({ ...input, ...override })).toMatchObject({ ok: false });
    }
  });

  it("calculates sampled error rates with independent denominators", () => {
    expect(sampleQuality({
      rejections: [{ qualifies: true }, { qualifies: false }],
      acceptedMatches: [{ correctEntity: true }, { correctEntity: false }, { correctEntity: true }],
    })).toEqual({ rejections: { reviewed: 2, errors: 1 }, acceptedMatches: { reviewed: 3, errors: 1 } });
    expect(() => sampleQuality({ rejections: [{ qualifies: null }], acceptedMatches: [] }))
      .toThrow(/boolean qualifies/);
  });
});
