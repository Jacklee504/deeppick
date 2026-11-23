"use client";

import { useState } from "react";
import { DAILY_EXPEDITION_BESTS_KEY, EXPEDITION_BEST_KEY, WEEKLY_EXPEDITION_BESTS_KEY } from "@/lib/expedition";
import { HUNT_JOURNAL_PREFIX } from "@/lib/relic-hunt";

/** Guest-initiated data reset (QUESTIONS.md E.33, provisional). */
export default function DeleteDataButton() {
  const [confirming, setConfirming] = useState(false);
  const [msg, setMsg] = useState("");

  const reset = async () => {
    setMsg("Deleting…");
    try {
      const res = await fetch("/api/guest/reset", { method: "POST" });
      const data = await res.json();
      if (data.ok) {
        // Keep preferences and clear locally stored play data.
        try {
          window.localStorage.removeItem(EXPEDITION_BEST_KEY);
          window.localStorage.removeItem(WEEKLY_EXPEDITION_BESTS_KEY);
          window.localStorage.removeItem(DAILY_EXPEDITION_BESTS_KEY);
          for (const key of Object.keys(window.localStorage)) {
            if (key.startsWith("dk_draft:") || key.startsWith("dk:practice-best:") || key.startsWith(HUNT_JOURNAL_PREFIX)) {
              window.localStorage.removeItem(key);
            }
          }
        } catch { /* storage unavailable */ }
        setMsg("Deleted. Your next visit starts fresh.");
        setConfirming(false);
      } else {
        setMsg(data.message ?? "Could not delete right now — try again.");
      }
    } catch {
      setMsg("Could not reach the server — try again.");
    }
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {!confirming ? (
          <button className="secondary" onClick={() => setConfirming(true)}>Delete my data</button>
        ) : (
          <>
            <button className="primary" onClick={reset}>Yes, delete everything</button>
            <button className="secondary" onClick={() => setConfirming(false)}>Keep my data</button>
          </>
        )}
      </div>
      <p className="announce" aria-live="assertive" style={{ marginTop: 10 }}>{msg}</p>
    </div>
  );
}
