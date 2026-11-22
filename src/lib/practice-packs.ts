import { DUEL_CONTENT_PACKS_V1, EXTRA_PRACTICE_PACKS_V1 } from "@/lib/dig-content-v1";
import type { Tier } from "@/domain/scoring";

export type PracticePack = {
  id: string;
  title: string;
  prompts: {
    category: string;
    question: string;
    source: [name: string, url: string];
    answers: { name: string; tier: Tier; aliases?: string[] }[];
  }[];
};

export const DUEL_CONTENT_PACKS = [...DUEL_CONTENT_PACKS_V1];
export const EXTRA_PRACTICE_PACKS = [...EXTRA_PRACTICE_PACKS_V1];
