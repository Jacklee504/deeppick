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
  Common: "linear-gradient(135deg, #64748b, #334155)",
  Uncommon: "linear-gradient(135deg, #059669, #064e3b)",
  Rare: "linear-gradient(135deg, #2563eb, #1e3a8a)",
  "Deep cut": "linear-gradient(135deg, #9333ea, #4c1d95)",
  "Top find": "linear-gradient(135deg, #f59e0b, #92400e)",
};

/**
 * The rarity ladder as depth: every tier is a layer further down. One
 * colour per tier (grey, green, blue, purple, gold) is used for badges,
 * gems, bursts, share squares and the depth gauge, so the ladder reads
 * the same everywhere. Text never relies on colour alone: the tier name
 * is always printed beside it.
 */
export type TierInfo = {
  label: string;
  points: number;
  depth: 1 | 2 | 3 | 4 | 5;
  layer: string;
  /** Badge/gauge colour (mid) and a light tint for text on dark. */
  color: string;
  light: string;
  emoji: string;
  blurb: string;
};

export const TIERS: TierInfo[] = [
  { label: "Common", points: 25, depth: 1, layer: "Topsoil", color: "#94a3b8", light: "#e2e8f0", emoji: "⬜", blurb: "The first answer most people think of." },
  { label: "Uncommon", points: 45, depth: 2, layer: "Clay", color: "#34d399", light: "#bbf7d0", emoji: "🟩", blurb: "Takes a little digging." },
  { label: "Rare", points: 65, depth: 3, layer: "Bedrock", color: "#60a5fa", light: "#dbeafe", emoji: "🟦", blurb: "Often overlooked. Enthusiasts get there." },
  { label: "Deep cut", points: 85, depth: 4, layer: "Crystal cave", color: "#c084fc", light: "#f3e8ff", emoji: "🟪", blurb: "Unusual and satisfying to remember." },
  { label: "Top find", points: 100, depth: 5, layer: "The vault", color: "#fbbf24", light: "#fff3c4", emoji: "🟨", blurb: "The answer the editors hoped someone would dig up." },
];

export const MISS_EMOJI = "⬛";

export function tierInfo(label?: string | null): TierInfo | undefined {
  return label ? TIERS.find((t) => t.label === label) : undefined;
}

/** End-of-day rank title: something worth sharing, never a spoiler. */
export function dayTitle(total: number): string {
  if (total >= 500) return "Legendary dig";
  if (total >= 400) return "Vault breaker";
  if (total >= 300) return "Gem hunter";
  if (total >= 200) return "Deep digger";
  if (total >= 100) return "Rock hound";
  if (total > 0) return "Surface scratcher";
  return "Fresh start";
}
