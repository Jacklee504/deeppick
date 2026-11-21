import { describe, expect, it } from "vitest";
import { normalize, damerauDistance, isWellFormed } from "@/domain/text";
import { TIER_POINTS, pointsForOutcome, tierStrength } from "@/domain/scoring";
import { buildIndex, lookup } from "@/domain/matching";
import { currentDateStreak, bestDateStreak } from "@/domain/streaks";
import { SPRITES, C } from "@/lib/pixel-sprites";

describe("answer text normalisation (lookup pipeline step 1)", () => {
  it("applies NFKC, case folding, diacritic removal, punctuation and apostrophe rules", () => {
    expect(normalize("  Héllo—Wor'ld!! ")).toBe("hello world");
    expect(normalize("Kākāpō")).toBe("kakapo");
    expect(normalize("don't stop")).toBe("dont stop");
    expect(normalize("Ⅻ")).toBe("xii"); // NFKC
    expect(normalize("  a   b  ")).toBe("a b");
    expect(normalize("A-B")).toBe("a b");
    expect(normalize("héllo wörld")).toBe("hello world");
  });

  it("preserves letters and digits", () => {
    expect(normalize("Route 66!")).toBe("route 66");
  });

  it("detects blank and over-long input as not well-formed", () => {
    expect(isWellFormed("   ")).toBe(false);
    expect(isWellFormed("x".repeat(121))).toBe(false);
    expect(isWellFormed("hummus")).toBe(true);
  });

  it("counts an adjacent transposition as one edit", () => {
    expect(damerauDistance("ab", "ba")).toBe(1);
    expect(damerauDistance("hafnium", "hafnium")).toBe(0);
    expect(damerauDistance("juliett", "juliet")).toBe(1); // deletion
    expect(damerauDistance("hummus", "humsus")).toBe(1);
    expect(damerauDistance("socca", "socce")).toBe(1);
  });
});

describe("fixed scoring scale", () => {
  it("gives tier points and zero for misses", () => {
    expect(TIER_POINTS.common).toBe(25);
    expect(TIER_POINTS.top_find).toBe(100);
    expect(pointsForOutcome("timeout")).toBe(0);
    expect(pointsForOutcome("pass")).toBe(0);
    expect(pointsForOutcome("unrecognised")).toBe(0);
    expect(pointsForOutcome("correct", "deep_cut")).toBe(85);
  });

  it("orders tiers by strength", () => {
    expect(tierStrength("top_find")).toBeGreaterThan(tierStrength("deep_cut"));
    expect(tierStrength("deep_cut")).toBeGreaterThan(tierStrength("common"));
  });
});

describe("lookup pipeline", () => {
  const index = buildIndex([
    { entityId: "e-alfa", canonicalName: "Alfa", aliases: [] },
    { entityId: "e-alga", canonicalName: "Alga", aliases: [] },
    { entityId: "e-kakapo", canonicalName: "Kākāpō", aliases: ["kakapo"] },
  ]);

  it("exact-matches canonical labels and aliases regardless of diacritics", () => {
    expect(lookup(index, "alfa")).toEqual({ type: "exact", entityId: "e-alfa" });
    expect(lookup(index, "Kākāpō")).toEqual({ type: "exact", entityId: "e-kakapo" });
    expect(lookup(index, "kakapo")).toEqual({ type: "exact", entityId: "e-kakapo" });
  });

  it("offers a single-candidate suggestion for one-edit matches of >= 5 chars", () => {
    expect(lookup(index, "alffa")).toEqual({ type: "suggest", entityId: "e-alfa", label: "Alfa" });
  });

  it("returns generic spelling feedback for ambiguous near-matches (no reveal)", () => {
    // Two allowed names one edit away: input matching both is ambiguous.
    const ambiguous = buildIndex([
      { entityId: "e-1", canonicalName: "Alfaa", aliases: [] },
      { entityId: "e-2", canonicalName: "Alfab", aliases: [] },
    ]);
    expect(lookup(ambiguous, "alfac")).toEqual({ type: "generic" });
    expect(lookup(ambiguous, "alfaa")).toEqual({ type: "exact", entityId: "e-1" });
  });

  it("does not suggest for short keys", () => {
    expect(lookup(index, "zorg").type).toBe("generic"); // unrecognised without revealing alternatives
  });

  it("rejects duplicate normalised keys across distinct entities at build time", () => {
    expect(() =>
      buildIndex([
        { entityId: "a", canonicalName: "Pinguin", aliases: [] },
        { entityId: "b", canonicalName: "Pinguın", aliases: [] }, // dotless i normalises differently, but NFKC+fold can collide
      ]),
    ).not.toThrow();
    expect(() =>
      buildIndex([
        { entityId: "a", canonicalName: "Kiwi", aliases: [] },
        { entityId: "b", canonicalName: "kiwi", aliases: [] },
      ]),
    ).toThrow(/multiple entities/);
  });
});

describe("streak arithmetic", () => {
  it("counts consecutive released dates completed, late completion credited once", () => {
    const completed = new Set(["2026-11-13", "2026-11-14", "2026-11-15"]);
    expect(currentDateStreak(completed, "2026-11-15", "2026-11-15")).toBe(3);
    // Today incomplete: streak counts up to the latest released date.
    expect(currentDateStreak(completed, "2026-11-16", "2026-11-15")).toBe(3);
    // Gap breaks the streak.
    expect(currentDateStreak(new Set(["2026-11-13", "2026-11-15"]), "2026-11-15", "2026-11-15")).toBe(1);
    expect(currentDateStreak(new Set(), "2026-11-15", "2026-11-15")).toBe(0);
  });

  it("computes best streak over the whole sequence", () => {
    expect(bestDateStreak(new Set(["2026-11-01", "2026-11-02", "2026-11-04", "2026-11-05", "2026-11-06"]))).toBe(3);
  });
});

describe("versioned HMAC candidate tokens (rotation-safe)", () => {
  const OLD = process.env.APP_SECRET;
  it("tokens verify under the signing secret and survive a key rotation via APP_SECRET_PREVIOUS", async () => {
    const { signPayload, verifyPayload } = await import("@/server/crypto");
    process.env.APP_SECRET = "secret-one";
    const token = signPayload({ guest: "g1", ordinal: 2, exp: Date.now() + 60_000 });
    expect(verifyPayload<{ guest: string }>(token, { guest: "g1" })).not.toBeNull();
    // Rotate: previous key still verifies until the token expires.
    process.env.APP_SECRET = "secret-two";
    expect(verifyPayload<{ guest: string }>(token, { guest: "g1" })).toBeNull(); // without previous key
    process.env.APP_SECRET_PREVIOUS = "secret-one";
    expect(verifyPayload<{ guest: string }>(token, { guest: "g1" })).not.toBeNull();
    // Bound fields are enforced.
    expect(verifyPayload<{ guest: string }>(token, { guest: "g2" })).toBeNull();
    process.env.APP_SECRET = OLD;
    delete process.env.APP_SECRET_PREVIOUS;
  });
  it("rejects tampered bodies and expired tokens", async () => {
    const { signPayload, verifyPayload } = await import("@/server/crypto");
    process.env.APP_SECRET = "k";
    const token = signPayload({ a: 1, exp: Date.now() + 60_000 });
    const [kid, body, mac] = token.split(".");
    const tampered = Buffer.from(JSON.stringify({ a: 2, exp: Date.now() + 60_000 })).toString("base64url");
    expect(verifyPayload(`${kid}.${tampered}.${mac}`, {})).toBeNull();
    const expired = signPayload({ a: 1, exp: Date.now() - 1 });
    expect(verifyPayload(expired, {})).toBeNull();
    expect(verifyPayload("garbage", {})).toBeNull();
    process.env.APP_SECRET = OLD;
  });
});

describe("pixel sprite data (hand-drawn art guard)", () => {
  it("every sprite is a rectangular grid with a colour for each character", () => {
    for (const [name, def] of Object.entries(SPRITES) as [string, {
      rows: string[];
      map: Record<string, string>;
    }][]) {
      const width = def.rows[0]!.length;
      expect(width, `${name} width`).toBeGreaterThan(0);
      expect(def.rows.length, `${name} height`).toBeGreaterThan(0);
      def.rows.forEach((row, y) => {
        expect(row.length, `${name} row ${y} width`).toBe(width);
        for (const ch of row) {
          if (ch === "." || ch === " ") continue;
          expect(def.map[ch], `${name} row ${y} colour for "${ch}"`).toBeTruthy();
          expect(def.map[ch]).toMatch(/^#[0-9a-f]{6}$/i);
        }
      });
    }
    // The hero pick must keep its inked arc head with drooping hooks, its
    // face and its collar so it never reads as a plain "T" again.
    const pick = SPRITES.pick.rows;
    expect(pick[0]).toMatch(/^[. ]*K+[. ]*$/); // inked outline with transparent padding
    expect(pick.slice(5, 8).every((r) => r.startsWith("K") && r.endsWith("K"))).toBe(true); // hooks
    expect(pick.join("").split("E").length - 1).toBe(4); // two 2px eyes
    expect(pick.some((r) => r.includes("BBBB"))).toBe(true); // collar binding
    expect(SPRITES.pick.map.h).toBe(C.woodDark);
    // Every gem tier shares one cut, so all tier art must stay in sync.
    expect(SPRITES.gem.rows.length).toBe(10);
    // Animation frame pairs must be the same size or the swap jitters.
    for (const [a, b] of [["flame", "flame2"], ["spark", "spark2"], ["rock", "rockCracked"]] as const) {
      expect(SPRITES[a].rows.length).toBe(SPRITES[b].rows.length);
      expect(SPRITES[a].rows[0]!.length).toBe(SPRITES[b].rows[0]!.length);
    }
  });
});
