/**
 * Rarity answer lookup pipeline (handoff §Answer matching steps 1–4).
 * The server is the only judge of validity; the browser never decides.
 */
import { normalize, damerauDistance, exceedsCap } from "./text";

export type LookupKey = {
  key: string; // normalized lookup key
  entityId: string;
  display: string; // intended typography (canonical label)
};

export type LookupIndex = {
  byKey: Map<string, string>; // key -> entityId (unique per revision, importer-enforced)
  keys: LookupKey[];
  entityIdToCanonical: Map<string, string>;
};

export function buildIndex(
  answers: { entityId: string; canonicalName: string; aliases: string[] }[],
): LookupIndex {
  const byKey = new Map<string, string>();
  const keys: LookupKey[] = [];
  const entityIdToCanonical = new Map<string, string>();
  for (const a of answers) {
    entityIdToCanonical.set(a.entityId, a.canonicalName);
    const entries = [a.canonicalName, ...a.aliases];
    for (const label of entries) {
      const key = normalize(label);
      if (!key) continue;
      const existing = byKey.get(key);
      if (existing && existing !== a.entityId) {
        throw new Error(
          `Content validation: normalized key "${key}" maps to multiple entities ` +
            `(${existing}, ${a.entityId}). Split the prompt or require a more specific answer.`,
        );
      }
      byKey.set(key, a.entityId);
      keys.push({ key, entityId: a.entityId, display: label });
    }
  }
  return { byKey, keys, entityIdToCanonical };
}

export type LookupResult =
  | { type: "exact"; entityId: string }
  | { type: "suggest"; entityId: string; label: string }
  | { type: "ambiguous" } // multiple single-edit candidates: generic spelling message, no reveal
  | { type: "none" };

export type LookupOutcome =
  | { type: "exact"; entityId: string }
  | { type: "suggest"; entityId: string; label: string }
  | { type: "generic" } // "check the spelling" message; counts as an unrecognised entry
  | { type: "none" };

/** Steps 2–3. `key` must already be normalised and structurally valid. */
export function lookup(index: LookupIndex, rawInput: string): LookupOutcome {
  if (exceedsCap(rawInput)) return { type: "generic" };
  const key = normalize(rawInput);
  if (!key) return { type: "generic" };

  // Exact match against canonical labels and explicit aliases.
  const exact = index.byKey.get(key);
  if (exact) return { type: "exact", entityId: exact };

  // Single-edit confirmation for keys of >= 5 normalised characters.
  if ([...key].length >= 5) {
    const candidates = new Set<string>();
    for (const k of index.keys) {
      if (k.key === key) continue;
      if (damerauDistance(key, k.key) <= 1) candidates.add(k.entityId);
    }
    if (candidates.size === 1) {
      const entityId = [...candidates][0]!;
      return { type: "suggest", entityId, label: index.entityIdToCanonical.get(entityId) ?? "" };
    }
    if (candidates.size > 1) {
      // Ambiguous near-match: ask the player to check spelling without revealing alternatives.
      return { type: "generic" };
    }
  }
  return { type: "generic" };
}
