"use client";

import { useState } from "react";
import Link from "next/link";
import type { CollectionItem } from "@/server/services/collection";
import { PixelSprite, SPRITES } from "@/components/PixelArt";

/** Tier label → card accent class. */
function tierClass(tier: string): string {
  switch (tier) {
    case "Top find": return "top";
    case "Deep cut": return "deep";
    default: return "";
  }
}

/** Tier label → pixel sprite shown on each collection card. */
function tierArt(tier: string): { sprite: keyof typeof SPRITES; size: number } {
  switch (tier) {
    case "Top find": return { sprite: "crown", size: 24 };
    case "Deep cut": return { sprite: "chest", size: 26 };
    default: return { sprite: "gem", size: 20 };
  }
}

export default function CollectionList({ items }: { items: CollectionItem[] }) {
  const categories = [...new Set(items.map((i) => i.category))];
  const [filter, setFilter] = useState<string>("All");
  const visible = filter === "All" ? items : items.filter((i) => i.category === filter);
  return (
    <div>
      <div role="group" aria-label="Filter by category" style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "12px 0" }}>
        {["All", ...categories].map((c) => (
          <button
            key={c}
            aria-pressed={filter === c}
            className={filter === c ? "primary" : "secondary"}
            style={{ padding: "8px 16px", fontSize: "0.85rem", minHeight: 38 }}
            onClick={() => setFilter(c)}
          >
            {c}
          </button>
        ))}
      </div>
      <p className="muted small">{visible.length} of {items.length} finds · most recent unlock first</p>
      <div className="coll-grid">
        {visible.map((i) => (
          <article key={i.entityKey} className={`coll-card ${tierClass(i.tierLabel)}`}>
            <div className="coll-head">
              <PixelSprite
                sprite={SPRITES[tierArt(i.tierLabel).sprite]}
                size={tierArt(i.tierLabel).size}
                className="coll-sprite"
              />
              <span className="coll-name">{i.canonical}</span>
              <span className="badge tier">{i.tierLabel}</span>
            </div>
            <p className="muted small" style={{ margin: "6px 0 2px" }}>
              {i.category} · found {i.findCount}× · {i.firstUnlockedAt.slice(0, 10)}
            </p>
            <p className="small muted" style={{ margin: 0 }}>{i.sourcePrompt}</p>
            {i.sourceFact && <p className="small" style={{ margin: "4px 0 0" }}>{i.sourceFact}</p>}
          </article>
        ))}
      </div>
      {visible.length === 0 && (
        <p className="card muted">Nothing in this category yet — go find something rare.</p>
      )}
      <p style={{ marginTop: 18 }}><Link href="/rarity">Back to today&rsquo;s game</Link></p>
    </div>
  );
}
