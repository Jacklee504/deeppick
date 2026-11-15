/** Category → accent hue for the per-round visual identity. */
const CATEGORY_HUES: Record<string, number> = {
  nature: 145,
  entertainment: 280,
  film: 280,
  music: 300,
  sport: 25,
  history: 40,
  geography: 200,
  science: 190,
  technology: 220,
  "food and drink": 10,
  language: 320,
  "everyday knowledge": 55,
};

export function categoryHue(category: string): number {
  const key = category.trim().toLowerCase();
  if (CATEGORY_HUES[key] !== undefined) return CATEGORY_HUES[key]!;
  // Deterministic hue for unknown categories.
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export const TIER_ACCENTS: Record<string, string> = {
  Common: "linear-gradient(135deg, #4a5568, #2d3748)",
  Uncommon: "linear-gradient(135deg, #2b6cb0, #1a365d)",
  Rare: "linear-gradient(135deg, #6b46c1, #44337a)",
  "Deep cut": "linear-gradient(135deg, #b7791f, #744210)",
  "Top find": "linear-gradient(135deg, #d69e2e, #9c4221)",
};
