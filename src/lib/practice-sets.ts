import { FIRST_DIG_V1 } from "@/lib/dig-content-v1";
import { EXTRA_PRACTICE_PACKS, type PracticePack } from "@/lib/practice-packs";

// These permanent practice sets have their own answers, independent of daily content.
export const PRACTICE_SETS: PracticePack[] = [FIRST_DIG_V1, ...EXTRA_PRACTICE_PACKS];
