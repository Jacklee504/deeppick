import { EXTRA_PRACTICE_PACKS, type PracticePack } from "@/lib/practice-packs";

// These permanent practice sets have their own answers, independent of daily content.
export const PRACTICE_SETS: PracticePack[] = [{ id: "first-dig", title: "First Dig", prompts: [
  {
    category: "Space",
    question: "Name one of the eight planets in our solar system.",
    source: ["NASA Science", "https://science.nasa.gov/solar-system/planets/"],
    answers: [
      { name: "Earth", tier: "common" },
      { name: "Mars", tier: "common" },
      { name: "Jupiter", tier: "uncommon" },
      { name: "Saturn", tier: "uncommon" },
      { name: "Venus", tier: "rare" },
      { name: "Neptune", tier: "rare" },
      { name: "Mercury", tier: "deep_cut" },
      { name: "Uranus", tier: "top_find" },
    ],
  },
  {
    category: "Games",
    question: "Name one of the six types of piece in standard chess.",
    source: ["FIDE Laws of Chess", "https://handbook.fide.com/chapter/E012023"],
    answers: [
      { name: "King", tier: "common" },
      { name: "Queen", tier: "common" },
      { name: "Pawn", tier: "uncommon" },
      { name: "Knight", tier: "rare", aliases: ["horse"] },
      { name: "Bishop", tier: "deep_cut" },
      { name: "Rook", tier: "top_find", aliases: ["castle"] },
    ],
  },
  {
    category: "Culture",
    question: "Name a sign of the Chinese zodiac.",
    source: ["Smithsonian Institution", "https://www.si.edu/events/lunar-new-year"],
    answers: [
      { name: "Dragon", tier: "common" },
      { name: "Tiger", tier: "common" },
      { name: "Rat", tier: "uncommon" },
      { name: "Snake", tier: "uncommon", aliases: ["serpent"] },
      { name: "Horse", tier: "uncommon" },
      { name: "Rabbit", tier: "rare", aliases: ["hare"] },
      { name: "Monkey", tier: "rare" },
      { name: "Dog", tier: "rare" },
      { name: "Ox", tier: "deep_cut" },
      { name: "Pig", tier: "deep_cut", aliases: ["boar"] },
      { name: "Rooster", tier: "deep_cut", aliases: ["cock", "chicken"] },
      { name: "Goat", tier: "top_find", aliases: ["sheep", "ram"] },
    ],
  },
] }, ...EXTRA_PRACTICE_PACKS];
