import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { hasPlus } from "@/server/services/entitlements";
import { statsSummary, weeklyDigJournal } from "@/server/services/stats";
import { TIER_LABELS, type Tier } from "@/domain/scoring";
import { PixelSprite } from "@/components/PixelArt";
import { SPRITES } from "@/lib/pixel-sprites";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dig journal · Deep Pick" };

function WeeklyJournal({ entries }: { entries: Awaited<ReturnType<typeof weeklyDigJournal>> }) {
  return (
    <section className="card" aria-labelledby="journal-title">
      <h2 id="journal-title" style={{ marginTop: 0 }}>Weekly dig journal</h2>
      <p className="muted small">
        Completed ranked Daily Digs from the last seven UTC days, with each day&rsquo;s deepest find.
      </p>
      {entries.length > 0 ? (
        <table className="journal-table">
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Deepest find</th>
              <th scope="col">Score</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.date}>
                <th scope="row">{entry.date}</th>
                <td className="journal-find">
                  <span className="muted">Dig #{entry.displayNumber ?? "—"}</span>
                  {entry.rarest ? (
                    <>
                      {" · "}
                      <strong>{entry.rarest.canonical}</strong>{" "}
                      <span className="muted">({entry.rarest.tierLabel})</span>
                    </>
                  ) : (
                    <> {" · "}<span className="muted">No find</span></>
                  )}
                </td>
                <td className="journal-score">{entry.score} <span>pts</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>Finish a <Link href="/rarity">Daily Dig</Link> to add a journal entry.</p>}
    </section>
  );
}

export default async function StatsPage() {
  const jar = await cookies();
  const gid = await guestIdFromCookie(jar);
  const plus = gid ? await hasPlus(gid) : false;
  const journal = gid ? await weeklyDigJournal(gid, "rarity") : [];
  if (!plus) {
    return (
      <div>
        <h1>Your dig journal</h1>
        <WeeklyJournal entries={journal} />
        <section className="card" style={{ textAlign: "center" }}>
          <div className="mascot-row" aria-hidden="true">
            <PixelSprite sprite={SPRITES.chest} size={40} className="mascot" />
          </div>
          <h2>All-time stats with Deep Pick+</h2>
          <p className="muted">
            Track your streaks, best days and tier balance over every ranked daily you&rsquo;ve played.
          </p>
          <p style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <Link className="btn primary" href="/plus" style={{ textDecoration: "none" }}>
              About Deep Pick+
            </Link>
            <Link className="btn" href="/rarity" style={{ textDecoration: "none" }}>
              Play today&rsquo;s Rarity
            </Link>
          </p>
        </section>
      </div>
    );
  }
  const s = gid ? await statsSummary(gid, "rarity") : null;
  if (!s || s.dailyCompleted === 0) {
    return (
      <div className="card" role="status" style={{ textAlign: "center" }}>
        <div className="mascot-row" aria-hidden="true">
          <PixelSprite sprite={SPRITES.pick} size={40} className="mascot" />
        </div>
        <h1>No ranked days yet</h1>
        <p className="muted">Finish today’s Daily Dig and your dashboard starts filling in.</p>
        <p>
          <Link className="btn primary" href="/rarity" style={{ textDecoration: "none" }}>
            Play today&rsquo;s Rarity
          </Link>
        </p>
      </div>
    );
  }
  const tierOrder: Tier[] = ["common", "uncommon", "rare", "deep_cut", "top_find"];
  const maxTier = Math.max(1, ...tierOrder.map((t) => s.tiers[t] ?? 0));
  return (
    <div>
      <div className="hero">
        <span className="puzzle-chip">
          <strong>Rarity</strong>
          <span aria-hidden="true">·</span>
          <span>stats</span>
        </span>
        <h1 className="grad-text">Your stats</h1>
        <p className="muted">Ranked dailies only — archive practice never counts.</p>
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
        {[
          { label: "Days played", value: s.dailyCompleted },
          { label: "Total points", value: s.totalPoints },
          { label: "Average day", value: s.average },
          { label: "Best day", value: s.bestDay ? s.bestDay.score : 0, sub: s.bestDay?.date },
          { label: "Current streak", value: s.currentStreak },
          { label: "Best streak", value: s.bestStreak },
        ].map((x) => (
          <div className="card" key={x.label} style={{ textAlign: "center", padding: "14px 10px" }}>
            <div style={{ fontSize: "1.6rem", fontFamily: '"Press Start 2P", monospace' }}>{x.value}</div>
            <div className="muted small">{x.label}</div>
            {x.sub && <div className="tiny muted">{x.sub}</div>}
          </div>
        ))}
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Tier balance</h2>
        <p className="muted small">
          {s.roundsPlayed} rounds locked, {s.correctRounds} correct
          {s.roundsPlayed > 0 && <> ({Math.round((s.correctRounds / s.roundsPlayed) * 100)}%)</>}.
        </p>
        <div style={{ display: "grid", gap: 8 }}>
          {tierOrder.map((t) => {
            const n = s.tiers[t] ?? 0;
            return (
              <div key={t} style={{ display: "grid", gridTemplateColumns: "7em 1fr 2.5em", alignItems: "center", gap: 10 }}>
                <span className="small">{TIER_LABELS[t]}</span>
                <div className="score-meter" style={{ margin: 0 }} aria-hidden="true">
                  <span style={{ width: `${(n / maxTier) * 100}%` }} />
                </div>
                <span className="small muted" style={{ textAlign: "right" }}>{n}</span>
              </div>
            );
          })}
        </div>
      </section>

      <WeeklyJournal entries={journal} />
      {s.recent.length > 0 && (
        <section className="card">
          <h2 style={{ marginTop: 0 }}>Recent scores</h2>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <tbody>
              {s.recent.map((r) => (
                <tr key={r.date}>
                  <td style={{ padding: "6px 4px" }} className="small">{r.date}</td>
                  <td className="small muted">Dig #{r.displayNumber ?? "—"}</td>
                  <td style={{ textAlign: "right", fontFamily: '"Press Start 2P", monospace', fontSize: "0.8rem" }}>{r.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
