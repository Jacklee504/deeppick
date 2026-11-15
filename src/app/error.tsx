"use client";

/** Global error boundary with an explicit Retry (handoff: "show Retry and
 *  reload authoritative state"). Reset re-renders; a hard reload re-fetches
 *  committed server state. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="card" role="status">
      <h1>Something went wrong</h1>
      <p className="muted">
        A temporary error occurred. Your progress is saved on the server — a
        retry or reload restores your last committed state.
      </p>
      <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button className="primary" onClick={reset}>Retry</button>
        <a className="btn" href="/rarity" role="button" style={{ textDecoration: "none" }}>Back to the game</a>
      </p>
      <p className="tiny muted" style={{ fontFamily: "ui-monospace, monospace" }}>{error.digest ?? "unknown"}</p>
    </div>
  );
}
