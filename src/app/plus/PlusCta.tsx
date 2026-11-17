"use client";

import { useState } from "react";

/** Starts Stripe Checkout and sends the browser to the hosted payment page. */
export default function PlusCta() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plus/checkout", { method: "POST" });
      const json = (await res.json()) as { ok?: boolean; url?: string; message?: string };
      if (json.ok && json.url) {
        window.location.assign(json.url);
        return;
      }
      setError(json.message ?? "Couldn't start checkout. Try again.");
    } catch {
      setError("Couldn't connect. Try again.");
    }
    setBusy(false);
  };
  return (
    <>
      <button className="primary" onClick={() => void start()} disabled={busy} style={{ width: "100%", fontSize: "1rem" }}>
        {busy ? "Opening checkout…" : "Get Deep Pick+ — pay once"}
      </button>
      {error && (
        <p role="alert" className="muted small" style={{ marginTop: 8 }}>
          {error}
        </p>
      )}
    </>
  );
}
