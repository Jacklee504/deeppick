"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

/**
 * Post-checkout verification. The success URL carries the Stripe session id;
 * we ask our own /api/plus/verify to credit it (idempotent — reloads are
 * safe) and confirm the result.
 */
export default function PlusSuccess() {
  const [state, setState] = useState<"verifying" | "ok" | "pending" | "error">("verifying");
  const [message, setMessage] = useState("Checking your purchase…");
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    const sessionId = new URLSearchParams(window.location.search).get("session_id");
    if (!sessionId) {
      setState("error");
      setMessage("No checkout session found. If you just paid, wait a moment and reload.");
      return;
    }
    void (async () => {
      try {
        const res = await fetch("/api/plus/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        const json = (await res.json()) as { ok?: boolean; plus?: boolean; message?: string };
        if (json.ok && json.plus) {
          setState("ok");
          return;
        }
        setState(json.ok ? "pending" : "error");
        setMessage(json.message ?? "Verification failed. If you just paid, wait a moment and reload.");
      } catch {
        setState("error");
        setMessage("Couldn't connect. If you just paid, your purchase is safe — try again.");
      }
    })();
  }, []);

  return (
    <div className="card" role="status" style={{ textAlign: "center" }}>
      <div className="mascot-row" aria-hidden="true">
        <PixelSprite sprite={state === "ok" ? SPRITES.trophy : state === "error" ? SPRITES.missDust : SPRITES.chest} size={44} className="mascot" />
      </div>
      <h1>
        {state === "ok" ? "Welcome to Deep Pick+" : state === "error" ? "Hmm — not confirmed yet" : "Verifying…"}
      </h1>
      <p>{message}</p>
      {state === "ok" && (
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <Link className="btn primary" href="/rarity/archive" role="button" style={{ textDecoration: "none" }}>
            Practice the archive
          </Link>
          <Link className="btn" href="/rarity/stats" role="button" style={{ textDecoration: "none" }}>
            Open your stats
          </Link>
        </p>
      )}
      {state !== "ok" && (
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button className="primary" onClick={() => window.location.reload()}>Reload</button>
          <Link className="btn" href="/rarity" role="button" style={{ textDecoration: "none" }}>Back to the game</Link>
        </p>
      )}
    </div>
  );
}
