import type { Metadata } from "next";
import { cookies } from "next/headers";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { billingConfigured, hasPlus } from "@/server/services/entitlements";
import PlusCta from "./PlusCta";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

export const metadata: Metadata = { title: "Deep Pick+" };
export const dynamic = "force-dynamic";

const FREE = [
  "Today's Rarity — the ranked daily, every day",
  "One unranked replay of any archive date",
  "Your answer collection, unlocked one find at a time",
  "Share your results",
];

const PLUS = [
  "Unlimited archive practice — replay any date, any number of times",
  "Stats dashboard: streaks, best days, tier balance, trends",
  "Everything in Free, unchanged — the daily stays free forever",
];

/** Fail-closed: without Stripe env keys this page shows the unconfigured
 *  state and no payment can be initiated. */
export default async function PlusPage() {
  const configured = billingConfigured();
  // Fail-closed: an unreadable/missing guest identity is simply "not a member".
  const jar = await cookies();
  const gid = await guestIdFromCookie(jar);
  const member = gid ? await hasPlus(gid) : false;
  return (
    <div>
      <div className="hero" style={{ paddingBottom: 0 }}>
        <span className="puzzle-chip">
          <strong>Deep Pick</strong>
          <span aria-hidden="true">·</span>
          <span>membership</span>
        </span>
        <h1 className="grad-text">
          <PixelSprite sprite={SPRITES.crown} size={28} className="bob" aria-hidden /> Deep Pick+
        </h1>
        <p style={{ maxWidth: "36em" }}>
          The daily game is free, forever. Deep Pick+ is for players who want
          more — unlimited practice in the archive and a real stats dashboard.
        </p>
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
        <section className="card" aria-labelledby="free-tier">
          <h2 id="free-tier" style={{ marginTop: 0 }}>Free</h2>
          <p className="muted small" style={{ marginTop: -6 }}>Free — everything you need to play daily</p>
          <ul style={{ paddingLeft: 20, margin: "10px 0" }}>
            {FREE.map((f) => (
              <li key={f} style={{ margin: "8px 0" }}>{f}</li>
            ))}
          </ul>
          <a className="btn primary" href="/rarity" style={{ display: "inline-block", textDecoration: "none" }}>
            Play today&rsquo;s Rarity
          </a>
        </section>

        <section className="card" aria-labelledby="plus-tier" style={{ borderColor: "hsl(var(--accent-h) 90% 60% / 0.7)" }}>
          <h2 id="plus-tier" style={{ marginTop: 0 }}>
            Deep Pick+
            <span className="badge tier" style={{ marginLeft: 8, verticalAlign: "middle" }}>best value</span>
          </h2>
          <p className="muted small" style={{ marginTop: -6 }}>
            {configured ? "Lifetime membership — pay once, keep it forever." : "Lifetime membership, pay once."}
          </p>
          <ul style={{ paddingLeft: 20, margin: "10px 0" }}>
            {PLUS.map((f) => (
              <li key={f} style={{ margin: "8px 0" }}>{f}</li>
            ))}
          </ul>
          {member ? (
            <div role="status" style={{ marginTop: 4 }}>
              <span className="streak-pill" style={{ display: "inline-flex" }}>
                ✓ You&rsquo;re a member
              </span>
              <p className="muted small" style={{ margin: "10px 0 8px" }}>
                Everything on this page is already unlocked on this browser.
              </p>
              <p style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: 0 }}>
                <a className="btn primary" href="/rarity/stats" style={{ textDecoration: "none" }}>Your stats</a>
                <a className="btn" href="/rarity/archive" style={{ textDecoration: "none" }}>Practice the archive</a>
              </p>
            </div>
          ) : configured ? (
            <PlusCta />
          ) : (
            <div role="status" style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <PixelSprite sprite={SPRITES.chest} size={28} aria-hidden />
              <p style={{ margin: 0 }} className="muted">
                Billing opens at launch. Check back soon!
              </p>
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>The fine print</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>Deep Pick+ never gates today&rsquo;s ranked daily, your streak, or your collection.</li>
          <li>Payments are processed by Stripe. We never see your card details.</li>
          <li>Membership is tied to your in-browser guest identity — clearing cookies releases it. Contact us if that happens; we can restore it.</li>
        </ul>
      </section>
    </div>
  );
}
