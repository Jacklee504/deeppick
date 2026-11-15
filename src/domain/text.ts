/**
 * Deterministic answer-text normalisation, identical at import time and at
 * play time (Rarity handoff, Lookup pipeline step 1).
 *
 * Rules: trim; Unicode NFKC; consistent case folding; remove diacritics for
 * lookup; turn punctuation and hyphen separators into single spaces; collapse
 * whitespace; remove apostrophes within words; preserve letters and digits.
 */

export const INPUT_CAP_CODE_POINTS = 120;

export function normalize(input: string): string {
  let s = input.normalize("NFKC");
  // Case folding (simple, deterministic).
  s = s.toLowerCase();
  // Remove apostrophes (within words and otherwise).
  s = s.replace(/[\u0027\u2019\u02BC\u2018`\u00B4]/g, "");
  // Remove diacritics by stripping combining marks after decomposition.
  s = s.normalize("NFD").replace(/\p{M}+/gu, "");
  // Punctuation, symbols and hyphen separators become single spaces; keep letters and digits.
  s = s.replace(/[^\p{L}\p{N}]+/gu, " ");
  return s.trim();
}

/** True when the raw input is too long to be considered (code points). */
export function exceedsCap(input: string): boolean {
  return [...input].length > INPUT_CAP_CODE_POINTS;
}

/** Basic structural validity: nonempty after normalisation and within cap. */
export function isWellFormed(input: string): boolean {
  return !exceedsCap(input) && normalize(input).length > 0;
}

/**
 * Optimal string alignment distance (Damerau–Levenshtein restricted):
 * an adjacent transposition counts as one edit, matching the handoff's
 * "include an adjacent transposition as one edit" rule.
 */
export function damerauDistance(a: string, b: string): number {
  if (a === b) return 0;
  const al = [...a];
  const bl = [...b];
  const maxDist = Math.max(al.length, bl.length);
  const d: number[][] = Array.from({ length: al.length + 1 }, () =>
    new Array<number>(bl.length + 1).fill(0),
  );
  for (let i = 0; i <= al.length; i++) d[i][0] = i;
  for (let j = 0; j <= bl.length; j++) d[0][j] = j;
  for (let i = 1; i <= al.length; i++) {
    for (let j = 1; j <= bl.length; j++) {
      const cost = al[i - 1] === bl[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && al[i - 1] === bl[j - 2] && al[i - 2] === bl[j - 1]) {
        best = Math.min(best, d[i - 2][j - 2] + 1); // transposition
      }
      d[i][j] = best;
    }
  }
  void maxDist;
  return d[al.length][bl.length];
}
