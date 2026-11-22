"use client";

import { useState } from "react";
import { EXPEDITION_DEPTHS } from "@/lib/expedition";

export default function ExpeditionShare({ seed, score, depth }: { seed: string; score: number; depth: number }) {
  const [status, setStatus] = useState("");
  const [link, setLink] = useState("");
  const [fallback, setFallback] = useState("");

  async function share() {
    const url = new URL("/rarity/expedition", window.location.origin);
    url.searchParams.set("seed", seed);
    url.searchParams.set("target", String(score));
    const result = `Deep Pick · The Descent · Room ${depth}/${EXPEDITION_DEPTHS.length} · ${score} pts brought home`;
    const message = `${result}\nExplore the same cave: ${url}`;
    setLink(url.href);
    try {
      await navigator.clipboard.writeText(message);
      setStatus("Challenge copied.");
      setFallback("");
    } catch {
      setFallback(message);
      setStatus("Select the challenge to copy it.");
    }
  }

  return (
    <div>
      <button className="secondary" type="button" onClick={() => void share()}>Share this cave</button>
      <div className="muted small" role="status">
        {status} {link && <a href={link}>Open challenge</a>}
      </div>
      {fallback && <textarea aria-label="Expedition challenge" rows={3} value={fallback} readOnly onFocus={(event) => event.target.select()} />}
    </div>
  );
}
