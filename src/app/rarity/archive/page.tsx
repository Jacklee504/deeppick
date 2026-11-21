import Link from "next/link";
import { cookies } from "next/headers";
import { listArchiveIndex } from "@/server/services/puzzles";
import { guestIdFromCookie } from "@/server/services/guests-server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Rarity archive" };

function statusFor(state: string | null): { text: string; cls: string } {
  switch (state) {
    case "completed": return { text: "Completed — recap", cls: "done" };
    case "active": return { text: "Continue", cls: "" };
    case "expired": return { text: "Unranked replay", cls: "" };
    default: return { text: "Play unranked", cls: "" };
  }
}

export default async function ArchiveIndex() {
  const jar = await cookies();
  const gid = await guestIdFromCookie(jar);
  const entries = await listArchiveIndex("rarity", gid ?? undefined);
  return (
    <div>
      <header className="hero">
        <span className="puzzle-chip">
          <strong>Archive</strong>
          <span aria-hidden="true">·</span>
          <span>{entries.length} released {entries.length === 1 ? "date" : "dates"}</span>
        </span>
        <h1 className="grad-text">Past Digs</h1>
        <p className="muted" style={{ maxWidth: "36em" }}>
          Revisit a past Daily Dig without affecting your rank or streak. Play each date once for free, or replay any date with Deep Pick+.
        </p>
      </header>
      {entries.length === 0 && (
        <div className="card">
          <p style={{ margin: 0 }}>No archive dates yet. <Link href="/rarity">Play today&rsquo;s Rarity</Link>.</p>
        </div>
      )}
      <div className="archive-list">
        {entries.map((e) => {
          const s = statusFor(e.guestState);
          return (
            <Link key={e.utcDate} href={`/rarity/archive/${e.utcDate}`} className="arch-row">
              <span className="arch-date">{e.utcDate}</span>
              <span className="round-meta" aria-hidden="true">
                #{e.displayNumber}
                {e.themeTag && <span className="badge cat">{e.themeTag}</span>}
              </span>
              <span className={`arch-status ${s.cls}`}>
                {s.text}
                {e.guestTotal !== null && <> · <strong>{e.guestTotal}</strong>/500</>}
                {e.guestState === "completed" && e.guestMode === "archive" && <> · unranked</>}
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
