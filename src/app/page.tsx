import Link from "next/link";
import { getGame, getPublishedPuzzle } from "@/server/services/puzzles";
import { getClock, dateEnd, utcDate } from "@/domain/clock";
import { withClient } from "@/server/db/client";
import Countdown from "@/components/Countdown";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Rarity — play today's daily",
  description: "Five general-knowledge prompts, one correct answer each. The less obvious your answer, the more it scores.",
};

export default async function Landing() {
  const now = getClock()();
  const rarity = await getGame("rarity");
  const puzzle = await getPublishedPuzzle("rarity");
  let attemptPhase: string | null = null;
  const cookieStore = await import("next/headers").then((m) => m.cookies());
  const token = cookieStore.get(process.env.GUEST_COOKIE_NAME ?? "deeppick_guest")?.value;
  if (token && puzzle) {
    attemptPhase = await withClient(async (c) => {
      const hash = (await import("node:crypto")).createHash("sha256").update(token).digest("hex");
      const g = await c.query<{ id: string }>("SELECT id FROM guests WHERE token_hash = $1", [hash]);
      if (!g.rows[0]) return null;
      const a = await c.query<{ state: string; mode: string }>(
        `SELECT a.state, a.mode FROM attempts a
         JOIN guests gg ON gg.id = a.guest_id
         WHERE gg.token_hash = $1 AND a.puzzle_id = $2
         ORDER BY (a.mode = 'daily') DESC, a.started_at DESC LIMIT 1`,
        [hash, puzzle.id],
      );
      return a.rows[0]?.state ?? null;
    });
  }
  const done = attemptPhase === "completed";

  return (
    <div>
      <div className="hero">
        <div className="mascot-row" aria-hidden="true">
          <PixelSprite sprite={SPRITES.pick} size={72} className="mascot mascot-bob" />
        </div>
        <span className="puzzle-chip">
          <strong>Daily games</strong>
          <span aria-hidden="true">·</span>
          <span>guests welcome, no sign-up</span>
        </span>
        <h1 className="grad-text" style={{ fontSize: "clamp(2.2rem, 9vw, 3.2rem)" }}>Deep Pick</h1>
        <p style={{ fontSize: "1.1rem", maxWidth: "34em" }}>
          Everyone plays the same prompts each day. One correct answer each — and{" "}
          <strong>the less obvious your answer, the more it scores</strong>.
        </p>
        <div className="feature-row">
          <span className="feature-pill">🧠 Five prompts a day</span>
          <span className="feature-pill">⏱ 25s per round</span>
          <span className="feature-pill">🔒 Spoiler-free share</span>
          <span className="feature-pill">✨ Collect rare finds</span>
        </div>
      </div>

      {rarity?.launch_date || puzzle ? (
        <section className="card" aria-label="Rarity">
          <div className="round-head">
            <div className="round-meta">
              <span className="badge tier">Rarity</span>
              {puzzle && <span className="badge cat">Puzzle #{puzzle.displayNumber}</span>}
            </div>
            <span className="muted small countdown">
              Next in <Countdown toIso={dateEnd(utcDate(now)).toISOString()} />
            </span>
          </div>
          <h2 style={{ marginTop: 10 }}>
            Five general-knowledge prompts. One correct answer each — a less obvious answer scores more.
          </h2>
          <p className="muted small">
            Resets at 00:00 UTC ({fmtLocal(dateEnd(utcDate(now)))} your time).
          </p>
          <p style={{ display: "flex", gap: 12, flexWrap: "wrap", margin: "16px 0 8px" }}>
            <Link className="btn primary" href="/rarity" role="button" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>
              {done ? "View today's result" : attemptPhase ? "Continue" : "Play today's Rarity"}
            </Link>{" "}
            <Link className="btn" href="/rarity/collection" role="button" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Collection</Link>{" "}
            <Link className="btn" href="/rarity/archive" role="button" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Archive</Link>
          </p>
          {done && (
            <p className="streak-pill" style={{ display: "inline-flex" }}>
              ✓ Completed — streak safe. Come back after the next reset.
            </p>
          )}
        </section>
      ) : (
        <section className="card" aria-label="Rarity">
          <div className="round-meta">
            <span className="badge tier">Rarity</span>
          </div>
          <h2 style={{ marginTop: 10 }}>Rarity</h2>
          <p className="muted">Launching soon. Today&rsquo;s puzzle is not published yet.</p>
        </section>
      )}

      {/* E10: only Deep Pick's state shows; an optional muted external link to
          Roughly Right appears when its live URL is configured. */}
      <p className="muted small" style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 22 }}>
        <a href="/rarity/how-to-play">How to play</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        {process.env.ROUGHLY_RIGHT_URL && (
          <a href={process.env.ROUGHLY_RIGHT_URL} rel="noopener noreferrer">
            Roughly Right ↗
          </a>
        )}
      </p>
    </div>
  );
}

function fmtLocal(d: Date): string {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
