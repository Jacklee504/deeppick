import type { Metadata } from "next";
import Link from "next/link";
import { getPublishedPuzzle } from "@/server/services/puzzles";
import { getClock, utcDate } from "@/domain/clock";
import RarityGame from "@/components/RarityGame";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rarity archive" };

export default async function ArchiveDate({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return (
      <div className="card" role="status">
        <h1>Unknown archive date</h1>
        <p className="muted">That date isn&rsquo;t part of the archive.</p>
        <p><Link className="btn primary" href="/rarity/archive">Browse the archive</Link></p>
      </div>
    );
  }
  const puzzle = date < utcDate(getClock()()) ? await getPublishedPuzzle("rarity", date) : null;
  if (!puzzle) {
    return (
      <div className="card" role="status">
        <h1>That date isn&rsquo;t in the archive</h1>
        <p className="muted">There’s no archive puzzle for {date}.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Link className="btn primary" href="/rarity/archive">Browse the archive</Link>
          <Link className="btn" href="/rarity">Daily Dig</Link>
        </p>
      </div>
    );
  }
  return (
    <RarityGame
      date={date}
      archiveMode
      meta={{
        displayNumber: puzzle.displayNumber,
        themeTag: puzzle.themeTag,
        themeSubtitle: puzzle.themeSubtitle,
      }}
    />
  );
}
