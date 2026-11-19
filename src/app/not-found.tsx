import Link from "next/link";
import { HeroArt } from "@/components/PixelArt";

/** Styled 404 — a neutral, keep-playing page (never leaks anything). */
export default function NotFound() {
  return (
    <div className="card" role="status">
      <HeroArt size={58} tone="dim" className="hero-art-card" />
      <span className="puzzle-chip">
        <strong>404</strong>
        <span aria-hidden="true">·</span>
        <span>nothing dug up here</span>
      </span>
      <h1>Page not found</h1>
      <p className="muted">The page you followed doesn&rsquo;t exist. Today&rsquo;s puzzle still does.</p>
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link className="btn primary" href="/rarity">Play today&rsquo;s Rarity</Link>
        <Link className="btn" href="/rarity/archive">Archive</Link>
        <Link className="btn" href="/">Home</Link>
      </p>
    </div>
  );
}
