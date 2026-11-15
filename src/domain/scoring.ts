/** Rarity scoring: fixed editorial tiers, points, and tier ordering. */

export type Tier = "common" | "uncommon" | "rare" | "deep_cut" | "top_find";

export const TIER_POINTS: Record<Tier, number> = {
  common: 25,
  uncommon: 45,
  rare: 65,
  deep_cut: 85,
  top_find: 100,
};

export const TIER_LABELS: Record<Tier, string> = {
  common: "Common",
  uncommon: "Uncommon",
  rare: "Rare",
  deep_cut: "Deep cut",
  top_find: "Top find",
};

/** Strongest last; higher tierStrength() = stronger tier. */
export const TIER_STRENGTH: Tier[] = ["common", "uncommon", "rare", "deep_cut", "top_find"];

export function tierStrength(t: Tier): number {
  return TIER_STRENGTH.indexOf(t);
}

export const MAX_DAILY_SCORE = 500;

export type RoundOutcome = "correct" | "pass" | "timeout" | "unrecognised";

export function pointsForOutcome(outcome: RoundOutcome, tier?: Tier): number {
  if (outcome !== "correct" || !tier) return 0;
  return TIER_POINTS[tier];
}

export const UNRECOGNISED_MESSAGE =
  "Answer not recognised. Check the spelling or try another.";
