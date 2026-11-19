/**
 * Pixel-art sprite data — shared by client and server components.
 * Plain data only (no "use client"): importing values from a "use client"
 * module into a server component yields client-reference proxies, so the
 * sprite matrices live here. Palette chars: "." or " " = transparent.
 */

export type SpriteDef = { rows: string[]; map: Record<string, string> };

/* Palette chars: "." or " " = transparent. */
export const C = {
  steel: "#b7c9dd",
  steelLight: "#e3eef9",
  steelDark: "#6d829b",
  eye: "#0e1626",
  wood: "#c98a4b",
  woodDark: "#8a5a28",
  gold: "#ffd166",
  goldMid: "#d97706",
  goldDark: "#92400e",
  gemCyan: "#67e8f9",
  gemCyanLight: "#cffafe",
  gemCyanDark: "#0891b2",
  gemPurple: "#c4b5fd",
  gemPurpleLight: "#ede9fe",
  gemPurpleDark: "#7c3aed",
  gemGreen: "#6ee7b7",
  gemGreenDark: "#059669",
  spark: "#fef3c7",
  dust: "#9aa7ba",
  dustDark: "#5d6b7d",
  chestWood: "#a16207",
  chestDark: "#5c3a1a",
  flameOuter: "#f97316",
  flameInner: "#fde047",
};

export const SPRITES = {
  /** "Pick" — the Deep Pick mascot: a friendly pickaxe. The head is a wide
   *  arc with pointed hooks so it reads as a pick, not a hammer/T; the two
   *  eyes sit in the head and the handle carries a dark collar binding. */
  pick: {
    rows: [
      "................",
      "..XXXXXXXXXXXX..",
      "..XXXEEXXEEXXX..",
      "..XXXXXMMXXXXX..",
      "..XX...HH...XX..",
      ".XX....HH....XX.",
      ".X.....HH.....X.",
      "......WWWW......",
      ".......HH.......",
      ".......WH.......",
      ".......HH.......",
      ".......WH.......",
      ".......HH.......",
      ".......HH.......",
      "......HHHH......",
      "......HHHH......",
    ],
    map: { X: C.steel, E: C.eye, M: C.steelDark, H: C.wood, W: C.woodDark },
  },
  /** Faceted gem (cyan). */
  gem: {
    rows: [
      "...GGGGGG...",
      "..GLLGGGGD..",
      ".GLLLGGGGDD.",
      "GLLLLGGGGDDD",
      "GLLLGGGGGDDD",
      ".GLLGGGGGDD.",
      "..GLLGGGDD..",
      "...GLLGDD...",
      "....GLDD....",
      ".....GG.....",
    ],
    map: { G: C.gemCyan, L: C.gemCyanLight, D: C.gemCyanDark },
  },
  /** Gold star (9×9). */
  star: {
    rows: [
      "....Y....",
      "....Y....",
      "...YYY...",
      "YYYYYYYYY",
      ".YYYYYYY.",
      "..YYYYY..",
      "..YY.YY..",
      ".YY...YY.",
      ".Y.....Y.",
    ],
    map: { Y: C.gold },
  },
  /** Plus-shaped twinkle. */
  spark: {
    rows: ["..s..", "..s..", "sssss", "..s..", "..s.."],
    map: { s: C.spark },
  },
  /** Dust puff / cloud (misses, passes). */
  dust: {
    rows: [
      "..........",
      "...OOO....",
      "..OOOOOO..",
      ".OOOOOOOO.",
      "OOOOOOOOOO",
      ".OOOOOOOO.",
      "...OOOO...",
    ],
    map: { O: C.dust },
  },
  /** Treasure chest (collection). */
  chest: {
    rows: [
      "..CCCCCCCCCC..",
      ".CCCCCCCCCCCC.",
      "CCCCCCCCCCCCCC",
      "CCCCCggCCCCCCC",
      "CCCCCggCCCCCCC",
      "CCCCCCCCCCCCCC",
      "cccccccccccccc",
      "cccccccccccccc",
    ],
    map: { C: C.chestWood, g: C.gold, c: C.chestDark },
  },
  /** Trophy (recap, streaks). */
  trophy: {
    rows: [
      "YY........YY",
      ".Y.gggggg.Y.",
      "..gggggggg..",
      "..gggggggg..",
      "...gggggg...",
      ".....gg.....",
      "....gggg....",
      "...GGGGGG...",
      "..GGGGGGGG..",
    ],
    map: { Y: C.gold, g: C.goldMid, G: C.goldDark },
  },
  /** Crown (top find / best score). */
  crown: {
    rows: [
      "Y....YY....Y",
      "Y...YYYY...Y",
      "YY..YYYY..YY",
      "YYYYYYYYYYYY",
      "YYjYYYjYYjYY",
      "GGGGGGGGGGGG",
    ],
    map: { Y: C.gold, j: "#f43f5e", G: C.goldDark },
  },
  /** Flame (streaks). */
  flame: {
    rows: [
      "....F...",
      "...FF...",
      "...FFO..",
      "..FFOO..",
      ".FFOOOO.",
      ".FOOYYO.",
      "FOOYYYYO",
      "FOOYYYO.",
      ".FOOYYO.",
      "..OOOO..",
    ],
    map: { F: "#f87171", O: C.flameOuter, Y: C.flameInner },
  },
  /** Broken puff for misses (dark dust). */
  missDust: {
    rows: [
      "..........",
      "...OOO....",
      "..OOOOOO..",
      ".OOOOOOOO.",
      "OOOOOOOOOO",
      ".OOOOOOOO.",
      "...OOOO...",
    ],
    map: { O: C.dustDark },
  },
  /** 1×1 pixel block (particles). */
  block: {
    rows: ["X"],
    map: { X: "#ffffff" },
  },
} satisfies Record<string, SpriteDef>;

export type SpriteName = keyof typeof SPRITES;
