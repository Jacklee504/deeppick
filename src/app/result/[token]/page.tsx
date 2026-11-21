import Link from "next/link";
import { cookies } from "next/headers";
import { getShare, markSquares } from "@/server/services/share";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { dayTitle, tierInfo } from "@/lib/theme";
import { HeroArt, TierArt } from "@/components/PixelArt";

export const dynamic = "force-dynamic";

/** Spoiler-free metadata: title and description contain only the game, puzzle
 *  number and date – never prompts, answers or solution facts. Not indexed:
 *  possession of the link is the access grant. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await getShare(token, undefined);
  if (!share) return { title: "Shared result", robots: { index: false, follow: false } };
  const name = share.gameSlug === "rarity" ? "Rarity" : share.gameSlug;
  return {
    title: `${name} #${share.displayNumber}: ${share.total}/${share.maxTotal}`,
    description: `${markSquares(share.marks)} A spoiler-free Deep Pick result (${share.date}). No answers are revealed. Can you dig deeper?`,
    robots: { index: false, follow: false },
  };
}

/** A link is a view link. Invalid, revoked and unknown tokens return a
 *  neutral unavailable page. */
export default async function ResultPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const jar = await cookies();
  const viewerId = await guestIdFromCookie(jar);
  const share = await getShare(token, viewerId ?? undefined);
  if (!share) {
    return (
      <div className="card" role="status" style={{ textAlign: "center" }}>
        <HeroArt size={58} tone="dim" className="hero-art-card" />
        <h1>Result unavailable</h1>
        <p className="muted">This result link isn&rsquo;t available any more.</p>
        <p><Link className="btn primary" href="/rarity">Play today&rsquo;s Rarity</Link></p>
      </div>
    );
  }
  const name = share.gameSlug === "rarity" ? "Rarity" : share.gameSlug;
  const label = (outcome: string, tier?: string) => tier ?? (outcome === "Found" ? "Found" : outcome);
  return (
    <div>
      <section className="card result-card screen-in" aria-labelledby="result-title">
        <p className="recap-kicker">
          {share.date} · {share.mode === "archive" ? "Archive run (unranked)" : "Daily run"}
          {share.themeTag ? ` · ${share.themeTag}` : ""}
        </p>
        <h1 id="result-title" style={{ marginBottom: 4 }}>Deep Pick {name} #{share.displayNumber}</h1>
        <div className="haul" role="img" aria-label={`Five rounds: ${share.marks.map((m) => label(m.outcomeLabel, m.tierLabel)).join(", ")}`}>
          {share.marks.map((m, i) => {
            const t = tierInfo(m.tierLabel);
            return (
              <span
                key={m.ordinal}
                className={`haul-slot${t ? " found" : ""}`}
                style={{ "--tier": t?.color ?? "#475569", "--i": i } as React.CSSProperties}
              >
                <TierArt tier={m.tierLabel} miss={!t} size={t ? 30 : 26} />
              </span>
            );
          })}
        </div>
        <div className="total-hero grad-text">{share.total}</div>
        <div className="total-sub">out of {share.maxTotal}</div>
        <p className="day-title">{dayTitle(share.total)}</p>
        <p className="muted small" style={{ marginTop: 14 }}>
          No answers on this page. Same five prompts for everyone today: can you dig deeper?
        </p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", margin: "16px 0 4px" }}>
          <Link className="btn primary" href={`/${share.gameSlug}`}>Play today&rsquo;s {name}</Link>
          <Link className="btn" href="/rarity/how-to-play">How it works</Link>
        </p>
      </section>
      {share.comparison?.enabled && !share.comparison.viewerCompleted && (
        <p className="card muted small">
          Finish this puzzle yourself to unlock a round-by-round comparison.
        </p>
      )}
      {share.comparison?.viewerCompleted && share.comparison.rounds && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Round by round</h2>
          <table>
            <thead><tr><th scope="col">Round</th><th scope="col">Their dig</th><th scope="col">Yours</th></tr></thead>
            <tbody>
              {share.comparison.rounds.map((r) => (
                <tr key={r.ordinal}>
                  <td>{r.ordinal}</td>
                  <td>{label(r.ownerOutcomeLabel, r.ownerTierLabel)}</td>
                  <td>{r.viewerOutcomeLabel ? label(r.viewerOutcomeLabel, r.viewerTierLabel) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
