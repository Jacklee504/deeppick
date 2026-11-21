"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { HeroArt } from "@/components/PixelArt";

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
      setMessage("This link has no checkout to confirm. If you just paid, give it a moment and reload.");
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
      <HeroArt
        size={54}
        tone={state === "ok" ? "gold" : state === "error" ? "dim" : "cyan"}
        className="hero-art-card"
      />
      <span className="puzzle-chip">
        <strong>Deep Pick+</strong>
        <span aria-hidden="true">·</span>
        <span>{state === "ok" ? "member" : "checkout"}</span>
      </span>
      <h1>
        {state === "ok" ? "Welcome to Deep Pick+" : state === "error" ? "Not confirmed yet" : "Verifying…"}
      </h1>
      <p className="muted">{message}</p>
      {state === "ok" && (
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <Link className="btn primary" href="/rarity/archive" style={{ textDecoration: "none" }}>
            Practice the archive
          </Link>
          <Link className="btn" href="/rarity/stats" style={{ textDecoration: "none" }}>
            Open your stats
          </Link>
        </p>
      )}
      {state !== "ok" && (
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <button className="primary" onClick={() => window.location.reload()}>Reload</button>
          <Link className="btn" href="/plus" style={{ textDecoration: "none" }}>Deep Pick+</Link>
          <Link className="btn" href="/rarity" style={{ textDecoration: "none" }}>Back to the game</Link>
        </p>
      )}
    </div>
  );
}
