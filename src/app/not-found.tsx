import Link from "next/link";

/** Styled 404 — a neutral, keep-playing page (never leaks anything). */
export default function NotFound() {
  return (
    <div className="card" role="status">
      <h1>Page not found</h1>
      <p className="muted">The page you followed doesn&rsquo;t exist.</p>
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <Link className="btn primary" href="/rarity" role="button">Today&rsquo;s Rarity</Link>
        <Link className="btn" href="/rarity/archive" role="button">Archive</Link>
        <Link className="btn" href="/" role="button">Home</Link>
      </p>
    </div>
  );
}
