import Link from "next/link";
import { cookies } from "next/headers";
import { getShare } from "@/server/services/share";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { spoilerFreeText } from "@/server/services/share";

export const dynamic = "force-dynamic";

/** Spoiler-free metadata: title and description contain only the game, puzzle
 *  number and date — never prompts, answers or solution facts. Not indexed:
 *  possession of the link is the access grant. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await getShare(token, undefined);
  if (!share) return { title: "Shared result", robots: { index: false, follow: false } };
  return {
    title: `${share.gameSlug} #${share.displayNumber} — result`,
    description: `A spoiler-free ${share.gameSlug} result (${share.date}). No answers are revealed.`,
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
      <div className="card" role="status">
        <h1>Result unavailable</h1>
        <p className="muted">This result link is not available.</p>
        <p><Link href="/">Deep Pick</Link></p>
      </div>
    );
  }
  const text = spoilerFreeText({
    gameSlug: share.gameSlug,
    displayNumber: share.displayNumber,
    date: share.date,
    total: share.total,
    maxTotal: share.maxTotal,
    marks: share.marks,
    themeTag: share.themeTag,
  });
  return (
    <div className="card">
      <h1>{share.gameSlug} #{share.displayNumber}</h1>
      <p className="muted small">
        {share.date} · {share.mode === "archive" ? "Archive run" : "Daily run"}
      </p>
      <p className="muted">No answers are revealed on this page.</p>
      <h2>{share.total} / {share.maxTotal}</h2>
      <pre className="small" style={{ whiteSpace: "pre-wrap" }}>{text}</pre>
      {share.comparison?.enabled && !share.comparison.viewerCompleted && (
        <p className="muted small">Finish this puzzle yourself to see the round-by-round comparison.</p>
      )}
      {share.comparison?.viewerCompleted && share.comparison.rounds && (
        <div>
          <h2>Comparison</h2>
          <table>
            <thead><tr><th scope="col">Round</th><th scope="col">Their run</th><th scope="col">Yours</th></tr></thead>
            <tbody>
              {share.comparison.rounds.map((r) => (
                <tr key={r.ordinal}>
                  <td>{r.ordinal}</td>
                  <td>{r.ownerOutcomeLabel}</td>
                  <td>{r.viewerOutcomeLabel ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p><Link className="btn" href={`/${share.gameSlug}`} role="button">Play {share.gameSlug}</Link></p>
    </div>
  );
}
