/**
 * Pixel-art sprite data – shared by client and server components.
 * Plain data only (no "use client"): importing values from a "use client"
 * module into a server component yields client-reference proxies, so the
 * sprite matrices live here. Palette chars: "." or " " = transparent.
 *
 * Art rules (keep new sprites consistent):
 * - One shared ink outline (`C.ink`, char K) on every object sprite, so
 *   silhouettes read on the dark backdrop at 12-30 px.
 * - Light from the top-left: L = highlight, G = body, D = shade, W = glint.
 * - Gems share one cut; each rarity tier only swaps the L/G/D palette
 *   (see `TIER_GEM` in PixelArt), so the ladder reads as one family.
 * - Effects (flame, spark) have no outline; they glow instead.
 * Multi-frame animations are separate sprites (e.g. `flame` + `flame2`)
 * that `AnimSprite` cycles with hard CSS steps.
 */

export type SpriteDef = { rows: string[]; map: Record<string, string> };

export const C = {
  ink: "#17111f",
  steel: "#a9bccf",
  steelLight: "#eef4fb",
  steelDark: "#5f7389",
  eye: "#17111f",
  wood: "#d39555",
  woodDark: "#8a5428",
  leather: "#5b3a6e",
  gold: "#fbbf24",
  goldLight: "#fff3c4",
  goldMid: "#d97706",
  goldDark: "#92400e",
  gemCyan: "#67e8f9",
  gemCyanLight: "#d5fbff",
  gemCyanDark: "#0e7490",
  gemGreen: "#34d399",
  gemGreenLight: "#c6f9df",
  gemGreenDark: "#047857",
  gemBlue: "#60a5fa",
  gemBlueLight: "#d6e8ff",
  gemBlueDark: "#1d4ed8",
  gemPurple: "#c084fc",
  gemPurpleLight: "#f3e8ff",
  gemPurpleDark: "#7e22ce",
  ruby: "#f43f5e",
  white: "#ffffff",
  spark: "#fff6d5",
  dust: "#9aa7ba",
  dustLight: "#d5dde8",
  dustDark: "#5d6b7d",
  stoneLight: "#c3ccd8",
  stone: "#8a96a8",
  stoneDark: "#566175",
  chestWood: "#b4682c",
  chestLight: "#dc8f4a",
  chestDark: "#6e3b17",
  flameOuter: "#f97316",
  flameRed: "#e23d2d",
  flameInner: "#fde047",
  flameCore: "#fff7cc",
};

/* Shared gem cut: K ink, W glint, L light, G body, D shade. */
const GEM_ROWS = [
  "...KKKKKK...",
  "..KWLLGGGK..",
  ".KLWLLGGGDK.",
  "KLLLLGGGGDDK",
  "KGGGGGGGDDDK",
  ".KGLGGGGDDK.",
  "..KGLGGDDK..",
  "...KGGDDK...",
  "....KGDK....",
  ".....KK.....",
];

/* Boulder used by the dig reveal: intact, then cracked on impact. */
const ROCK_ROWS = [
  "....KKKKKKKK....",
  "..KKLLLLGGGGKK..",
  ".KLLLGGGGGGGGDK.",
  "KLLGGGGGGGGGGDDK",
  "KLGGGGGDGGGGGGDK",
  "KGGGGGGGGGGGDGDK",
  "KGGDGGGGGGGGGGDK",
  "KGGGGGGGGDGGGDDK",
  "KDGGGGGGGGGGGDDK",
  ".KDDGGGGGGGGDDK.",
  "..KKDDDDDDDDKK..",
  "....KKKKKKKK....",
];
const ROCK_CRACKED_ROWS = [
  "....KKKKKKKK....",
  "..KKLLLLGKGGKK..",
  ".KLLLGGGGKGGGDK.",
  "KLLGGGGGKKGGGDDK",
  "KLGGGGGGGKGGGGDK",
  "KGGGGGGGKKGGDGDK",
  "KGGDGGGKGGKGGGDK",
  "KGGGGGKGGGGKGDDK",
  "KDGGGKGGGGGGKDDK",
  ".KDDKGGGGGGGGKK.",
  "..KKDDDDDDDDKK..",
  "....KKKKKKKK....",
];
const STONE_MAP = { K: C.ink, L: C.stoneLight, G: C.stone, D: C.stoneDark };

export const SPRITES = {
  helmet: {
    rows: [
      "............", "....KKKK....", "...KLLGGK...", "..KLLGGGGK..",
      "..KLGGGGGK..", ".KLLGGGDDDK.", "KKGGGGDDDDKK", "KLLLGWGGDDDK",
      ".KKKKKKKKKK.", "...KSSSK....", "....KKK.....", "............",
    ],
    map: { K: "#281b29", L: C.goldLight, G: "#e8a84f", D: "#a66439", W: "#fff7c9", S: "#647d86" },
  },
  surveyMarker: {
    rows: [
      "............", "....KK......", "...KLGK.....", "..KLGGGK....",
      ".KLGWGGGK...", "KLGGKWGGGK..", ".KGGGGGGK...", "..KDDDCK....",
      "...KHHK.....", "...KHHK.....", "...KHHK.....", "....KK......",
    ],
    map: { K: C.ink, L: "#ffe5a5", G: "#da9a56", W: "#5b3f30", D: "#85542e", C: "#91c7c2", H: C.wood },
  },
  /** "Pick" – the Deep Pick mascot: a friendly pickaxe with a face. The
   *  head is an inked arc with drooping hooks (never a plain "T"), two
   *  eyes that blink (E), a leather collar binding and a shaded handle. */
  pick: {
    rows: [
      "......KKKKKKKK......",
      "...KKKSSSSSSSSKKK...",
      ".KKSSSSSESSESSSSSKK.",
      "KSSSMMMMEMMEMMMMSSSK",
      "KSMMDDDDDMMDDDDDMMSK",
      "KMMDKKKKKHhKKKKKDMMK",
      "KMDK....KHhK....KDMK",
      "KMDK....KHhK....KDMK",
      "KDK.....KHhK.....KDK",
      ".KK.....KHhK.....KK.",
      "..K.....KHhK.....K..",
      "........KHhK........",
      ".......KBBBBK.......",
      "........KHhK........",
      "........KHhK........",
      "........KHhK........",
      "........KHhK........",
      "........KHhK........",
      "........KHhK........",
      ".......KHHhhK.......",
      ".......KKKKKK.......",
    ],
    map: {
      K: C.ink, S: C.steelLight, M: C.steel, D: C.steelDark, E: C.eye,
      H: C.wood, h: C.woodDark, B: C.leather,
    },
  },
  /** Faceted gem (cyan by default; tiers swap L/G/D). */
  gem: {
    rows: GEM_ROWS,
    map: { K: C.ink, W: C.white, L: C.gemCyanLight, G: C.gemCyan, D: C.gemCyanDark },
  },
  /** Common tier: a plain pebble – honest, a little dull, still a find. */
  pebble: {
    rows: [
      "...KKKKK....",
      "..KLLLGGK...",
      ".KLLGGGGGKK.",
      "KLLGGGGGGGDK",
      "KLGGGGDGGGDK",
      "KGGGGGGGGDDK",
      ".KGGGDDDDDK.",
      "..KKKKKKKK..",
    ],
    map: STONE_MAP,
  },
  /** The boulder the mascot strikes during a reveal. */
  rock: { rows: ROCK_ROWS, map: STONE_MAP },
  rockCracked: { rows: ROCK_CRACKED_ROWS, map: STONE_MAP },
  /** Small rock chunk thrown when the boulder breaks. */
  shard: {
    rows: [".KK.", "KLGK", "KGDK", ".KK."],
    map: STONE_MAP,
  },
  /** Gold star with a glint and shaded lower points. */
  star: {
    rows: [
      "....Y....",
      "...YYY...",
      "...YWY...",
      "YYYYWYYYY",
      ".YYYYYYD.",
      "..YYYYD..",
      "..YYDYD..",
      ".YD...YD.",
      ".D.....D.",
    ],
    map: { Y: C.gold, W: C.goldLight, D: C.goldMid },
  },
  /** Twinkle, two frames: long cross, then a tight diamond. */
  spark: {
    rows: ["..s..", "..s..", "ssWss", "..s..", "..s.."],
    map: { s: C.spark, W: C.white },
  },
  spark2: {
    rows: [".....", "..s..", ".sWs.", "..s..", "....."],
    map: { s: C.spark, W: C.white },
  },
  /** Dust puff (misses, passes, rock debris). */
  dust: {
    rows: [
      "...KKK..KK..",
      "..KLLLKKLLK.",
      ".KLLGGLLGGLK",
      "KLGGGGGGGGDK",
      "KLGGGGGGGDDK",
      ".KGGGDDDDDK.",
      "..KKKKKKKK..",
    ],
    map: { K: C.ink, L: C.dustLight, G: C.dust, D: C.dustDark },
  },
  /** Darker puff for an empty dig. */
  missDust: {
    rows: [
      "...KKK..KK..",
      "..KLLLKKLLK.",
      ".KLLGGLLGGLK",
      "KLGGGGGGGGDK",
      "KLGGGGGGGDDK",
      ".KGGGDDDDDK.",
      "..KKKKKKKK..",
    ],
    map: { K: C.ink, L: C.dust, G: C.dustDark, D: "#3f4a5a" },
  },
  /** Treasure chest (collection), closed: banded lid, gold lock plate. */
  chest: {
    rows: [
      "..KKKKKKKKKK..",
      ".KHHYHHHHYHHK.",
      "KHHHYHHHHYHHHK",
      "KhhhYhhhhYhhhK",
      "KKKKKKYYKKKKKK",
      "KHHYHHYYHHYHHK",
      "KHHYHHKKHHYHHK",
      "KhhYhhhhhhYhhK",
      "KhhYhhhhhhYhhK",
      "KKKKKKKKKKKKKK",
    ],
    map: { K: C.ink, H: C.chestLight, h: C.chestWood, Y: C.gold },
  },
  /** Brass relic compass with a two-tone needle and glass glint. */
  relicCompass: {
    rows: [
      "......KKK......",
      "......KLK......",
      "....KKKDKKK....",
      "...KLLLLYDDK...",
      "..KLLKKKKKDDK..",
      ".KLLKXXXTXXKDK.",
      ".KLKXXWTTXXBKDK",
      "KLKXXXTTXXXBKDK",
      "KLKXXTTCXXXBKDK",
      "KYKXXCCXXXXBKDK",
      ".KYKXCXXXXBKDK.",
      ".KYYKBBBBBKDK..",
      "..KYYKKKKDDK...",
      "...KKYYYYKK....",
      ".....KKKK......",
    ],
    map: {
      K: C.ink, L: C.goldLight, Y: C.gold, D: C.goldDark,
      X: "#204353", B: "#142834", T: "#fb8174", C: "#65e4d8", W: "#d8f8e9",
    },
  },
  relicVial: {
    rows: [
      "...KKKKKKK...", "...KLLGDDK...", "...KKKKKKK...", "....KLLDK....",
      "...KLLGGDK...", "..KLLGGGGDK..", ".KLLWGGGGGDK.", ".KLGWLGGGGDK.",
      ".KLGGNLLGGDK.", ".KLGGGNGGGDK.", ".KGGNGGGDDDK.", "..KDDDDDDDK..",
      "...KKKKKKK...",
    ],
    map: { K: C.ink, L: C.gemGreenLight, G: C.gemGreen, D: C.gemGreenDark, W: C.steelLight, N: C.gold },
  },
  relicCup: {
    rows: [
      "KKKKKKKKKKKKK", "KLKLLGGGDKGDK", "KLKLLGGGDKGDK", "KDKLLGGGDKDDK",
      ".KKLLGGGDKKK.", "..KLLWGDDK...", "...KLGDDK....", "....KLDK.....",
      ".....KGK.....", ".....KGK.....", "...KKLGDKK...", "..KLLGGDDDK..",
      "..KKKKKKKKK..",
    ],
    map: { K: C.ink, L: C.goldLight, G: C.gold, D: C.goldDark, W: C.steelLight },
  },
  relicMap: {
    rows: [
      ".KKKKKKKKKK..", "KLLLGGLLLGDK.", "KLGGGLLGGLDK.", ".KGGLLGGLGDK.",
      ".KLGGBBBGGDK.", ".KLGGGLGBGDK.", ".KLGTGTGBGDK.", ".KLGGTGGBGDK.",
      ".KLGTGTBBGDK.", ".KLGGGGGLGDK.", ".KGLLLGLLGDK.", "..KDDDDDDDDDK",
      "...KKKKKKKKK.",
    ],
    map: { K: C.ink, L: C.goldLight, G: "#e0b675", D: C.woodDark, B: C.gemBlueDark, T: C.ruby },
  },
  relicCassette: {
    rows: [
      ".............", ".............", ".KKKKKKKKKKK.", "KDDDDDDDDDDDK",
      "KLLLGGGGGLGDK", "KLKWKKKKWKGDK", "KLKWKKKKWKGDK", "KLGGGGGGGGGDK",
      "KDDKKKKKKKDDK", "KDKGGGGGGGKDK", "KKKKKKKKKKKKK", ".............",
      ".............",
    ],
    map: { K: C.ink, L: C.gemPurpleLight, G: C.gemPurple, D: C.gemPurpleDark, W: C.steelLight },
  },
  relicAmmonite: {
    rows: [
      "....KKKKK....", "...KLLGGDK...", "..KLLGGDGDK..", ".KLGGDDGDDDK.",
      ".KLGDKDDGDDK.", "KLGDKLGDKDDDK", "KLGDKLKDKGGDK", "KLGDKKKKDGDDK",
      "KLGDGGGDGDDDK", ".KLGDDDGDGDK.", ".KLLGGGGGDK..", "..KDDDDDDK...",
      "...KKKKKK....",
    ],
    map: { K: C.ink, L: "#ffcdaf", G: "#d78867", D: "#8f4e46" },
  },
  /** Chest, open: lid tipped back, treasure glinting inside. */
  chestOpen: {
    rows: [
      ".KKKKKKKKKKKK.",
      "KhhhhhhhhhhhhK",
      "KhHHHHHHHHHHhK",
      "KKKKKKKKKKKKKK",
      "KWYYPYWYYPYYWK",
      "KYbYYYgYYbYYYK",
      "KKKKKKYYKKKKKK",
      "KHHYHHYYHHYHHK",
      "KHHYHHKKHHYHHK",
      "KhhYhhhhhhYhhK",
      "KhhYhhhhhhYhhK",
      "KKKKKKKKKKKKKK",
    ],
    map: {
      K: C.ink, H: C.chestLight, h: C.chestDark, Y: C.gold, W: C.goldLight,
      P: C.gemPurple, b: C.gemBlue, g: C.gemGreen,
    },
  },
  /** Trophy (best streak, records). */
  trophy: {
    rows: [
      "..KKKKKKKKKK..",
      "KKKLWGGGGGDKKK",
      "KYKLLGGGGGDKYK",
      "KYKLGGGGGGDKYK",
      ".KKLGGGGGGDKK.",
      "...KLGGGGDK...",
      "....KLGGDK....",
      ".....KGDK.....",
      ".....KGDK.....",
      "....KKKKKK....",
      "...KLGGGGDK...",
      "...KKKKKKKK...",
    ],
    map: { K: C.ink, L: C.goldLight, W: C.white, G: C.gold, D: C.goldMid, Y: C.goldMid },
  },
  /** Crown (Top find, perfect run). */
  crown: {
    rows: [
      "KK....KK....KK",
      "KLK..KLLK..KLK",
      "KLLK.KLGK.KLGK",
      "KLGGKLGGGKLGGK",
      "KLGGGGGGGGGGDK",
      "KLGRGGBGGRGGDK",
      "KLGGGGGGGGGGDK",
      "KDDDDDDDDDDDDK",
      "KKKKKKKKKKKKKK",
    ],
    map: { K: C.ink, L: C.goldLight, G: C.gold, D: C.goldMid, R: C.ruby, B: C.gemBlue },
  },
  /** Flame (streaks), two frames that lean left then right. */
  flame: {
    rows: [
      "....R.....",
      "....RR....",
      "...RRO....",
      "..RROOR...",
      ".RROOOOR..",
      ".ROOYYOOR.",
      "RROYYYYORR",
      "ROOYWWYOOR",
      "ROOYWWYOOR",
      ".ROOYYOOR.",
      "..RROORR..",
      "...RRRR...",
    ],
    map: { R: C.flameRed, O: C.flameOuter, Y: C.flameInner, W: C.flameCore },
  },
  flame2: {
    rows: [
      ".....R....",
      "....RR....",
      "....ORR...",
      "...ROORR..",
      "..ROOOORR.",
      ".ROOYYOOR.",
      "RROYYYYORR",
      "ROOYWWYOOR",
      "ROOYWWYOOR",
      ".ROOYYOOR.",
      "..RROORR..",
      "...RRRR...",
    ],
    map: { R: C.flameRed, O: C.flameOuter, Y: C.flameInner, W: C.flameCore },
  },
  /** Clock face (feature pill: round timer). */
  clock: {
    rows: [
      "...KKKKK...",
      "..KHHHHHK..",
      ".KHHHDHHHK.",
      "KHHHHDHHHHK",
      "KHHHHDHHHHK",
      "KHHHHDDDHHK",
      "KHHHHHHHHHK",
      "KHHHHHHHHHK",
      ".KHHHHHHHK.",
      "..KHHHHHK..",
      "...KKKKK...",
    ],
    map: { K: C.ink, H: C.steelLight, D: C.eye },
  },
  /** Padlock (no spoilers, Plus-gated features). */
  lock: {
    rows: [
      "...KKK...",
      "..KSSSK..",
      ".KSK.KSK.",
      ".KSK.KSK.",
      "KKKKKKKKK",
      "KLYYYYYDK",
      "KYYYKYYDK",
      "KYYYKYYDK",
      "KYYYYYYDK",
      "KDDDDDDDK",
      "KKKKKKKKK",
    ],
    map: { K: C.ink, S: C.steel, L: C.goldLight, Y: C.gold, D: C.goldMid },
  },
  /** Pencil (feature pill: type your answer). */
  pencil: {
    rows: [
      "..KKKKK..",
      "..KRRRK..",
      "..KRRRK..",
      ".KSSSSSK.",
      ".KYYYYDK.",
      ".KYYYYDK.",
      ".KYYYYDK.",
      ".KYYYYDK.",
      "..KWWWK..",
      "...KWK...",
      "....K....",
    ],
    map: { K: C.ink, R: "#f472b6", S: C.steel, Y: C.gold, D: C.goldMid, W: C.wood },
  },
  /** Survey lantern for the untimed practice dig. */
  lantern: {
    rows: [
      "......KKKK......",
      ".....KSSSSK.....",
      ".....KS..SK.....",
      "....KKKKKKKK....",
      "...KSSSSSDDDK...",
      "..KKKKKKKKKKKK..",
      "..KSYWWWWYYDKK..",
      "..KSYWLLLYYDKK..",
      "..KSYLLLLYYDKK..",
      "..KSYLLLYYDDKK..",
      "..KSYYYYYDDDKK..",
      "..KKKKKKKKKKKK..",
      "...KSSSSDDDDK...",
      "...KKKKKKKKKK...",
    ],
    map: { K: C.ink, S: C.steel, D: C.goldDark, Y: C.goldMid, W: C.goldLight, L: C.gold },
  },
  /** 1x1 pixel block (particles). */
  block: {
    rows: ["X"],
    map: { X: "#ffffff" },
  },
} satisfies Record<string, SpriteDef>;

export type SpriteName = keyof typeof SPRITES;
