import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { getPublishedPuzzle } from "@/server/services/puzzles";
import { getClock, dateEnd, utcDate } from "@/domain/clock";
import { withClient } from "@/server/db/client";
import { guestIdFromCookie } from "@/server/services/guests-server";
import { computeStreaks } from "@/server/services/attempts";
import Countdown, { LocalTime } from "@/components/Countdown";
import ExpeditionScene from "@/components/ExpeditionScene";
import { Flame, PixelSprite, TierLadder } from "@/components/PixelArt";
import expeditionStyles from "@/components/Expedition.module.css";
import { dailyExpeditionHref, weeklyExpeditionSeed, WEEKLY_EXPEDITION_TARGET } from "@/lib/expedition";
import { SPRITES } from "@/lib/pixel-sprites";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "The Descent",
  description: "Six rooms, five torches. Dig for rare trivia answers, choose your route and get out with your loot.",
};

function DailyLink({ unavailable = false }: { unavailable?: boolean }) {
  return (
    <Link className={expeditionStyles.mode} href={unavailable ? "/rarity/archive" : "/rarity"}>
      <PixelSprite sprite={SPRITES.clock} size={29} />
      <span>
        <strong>{unavailable ? "Past Digs" : "Ranked Daily Dig"}</strong>
        <small>{unavailable ? "Ranked Daily Dig is unavailable today. Browse past digs." : "Five timed prompts. A fresh puzzle each day."}</small>
      </span>
      <span aria-hidden="true">→</span>
    </Link>
  );
}

async function dailyPlayer(puzzleId: string) {
  const gid = await guestIdFromCookie(await cookies());
  if (!gid) return { current: 0, attemptPhase: null };
  const [streak, attemptPhase] = await Promise.all([
    computeStreaks(gid, "rarity"),
    withClient(async (client) => {
      const attempt = await client.query<{ state: string }>(
        `SELECT state FROM attempts WHERE guest_id = $1 AND puzzle_id = $2
         ORDER BY (mode = 'daily') DESC, started_at DESC LIMIT 1`,
        [gid, puzzleId],
      );
      return attempt.rows[0]?.state ?? null;
    }),
  ]);
  return { current: streak.current, attemptPhase };
}

async function DailyEntry() {
  const now = getClock()();
  const puzzle = await getPublishedPuzzle("rarity", utcDate(now)).catch(() => {
    console.error("Could not load the Rarity daily");
    return null;
  });
  if (!puzzle) return <DailyLink unavailable />;

  const { current, attemptPhase } = await dailyPlayer(puzzle.id).catch(() => {
    console.error("Could not load Rarity daily progress");
    return { current: 0, attemptPhase: null };
  });
  const reset = dateEnd(utcDate(now)).toISOString();
  const done = attemptPhase === "completed";

  return (
    <section className="card daily-entry" aria-label="Ranked Daily Dig">
      <div className="round-head">
        <div className="round-meta">
          <span className="badge tier">Daily Dig</span>
          <span className="badge cat">Puzzle #{puzzle.displayNumber}</span>
        </div>
        {current > 0 && (
          <span className="streak-pill" aria-label={`${current}-day streak`}>
            <Flame size={12} className="streak-sprite" /> {current}
          </span>
        )}
      </div>
      {done ? (
        <>
          <h2 style={{ marginTop: 12 }}>Today&rsquo;s dig is done</h2>
          <p className="muted small">
            Streak safe. A new puzzle unlocks in <strong><Countdown toIso={reset} /></strong> (00:00 UTC, <LocalTime iso={reset} /> your time).
          </p>
        </>
      ) : (
        <>
          <h2 style={{ marginTop: 12 }}>{attemptPhase ? "Your dig is in progress" : "Today’s Daily Dig is ready"}</h2>
          <p className="muted small">
            {current > 0 ? `Play today to make it a ${current + 1}-day streak.` : "About two minutes. 25 seconds a prompt."}{" "}
            Resets in <Countdown toIso={reset} compact /> (00:00 UTC, <LocalTime iso={reset} /> your time).
          </p>
        </>
      )}
      <div className="game-actions">
        <Link className="btn primary" href="/rarity">{done ? "View today's result" : attemptPhase ? "Continue" : "Play Daily Dig"}</Link>
        <Link className="btn" href="/rarity/archive">Archive</Link>
      </div>
    </section>
  );
}

export default function Landing() {
  const now = getClock()();
  const weeklySeed = weeklyExpeditionSeed(now);
  return (
    <div>
      <section className={expeditionStyles.cover} aria-labelledby="home-expedition">
        <ExpeditionScene className={expeditionStyles.coverScene} room="mouth" hero />
        <div className={expeditionStyles.coverText}>
          <p className={expeditionStyles.coverMode}>Deep Pick</p>
          <h1 id="home-expedition">The Descent</h1>
          <p>Pick an answer other players might overlook. The rarer it is, the more loot you carry into the next room.</p>
          <div className="game-actions">
            <Link className={`btn primary ${expeditionStyles.primary}`} href={dailyExpeditionHref(now)}>Play Daily Descent <span aria-hidden="true">↓</span></Link>
            <Link className="btn" href="/rarity/expedition">Explore a random cave</Link>
          </div>
        </div>
        <dl className={expeditionStyles.briefing}>
          <div><dt>5 torches</dt><dd>Wrong answers burn your light.</dd></div>
          <div><dt>Room 3 · Camp</dt><dd>Take the lift to bank your haul.</dd></div>
          <div><dt>Room 6 · Vault</dt><dd>Dig all the way down for double loot.</dd></div>
        </dl>
      </section>

      <section className={expeditionStyles.sideModes} aria-labelledby="home-more">
        <h2 id="home-more">More ways to dig</h2>
        <Link className={expeditionStyles.mode} href={`/rarity/expedition?seed=${weeklySeed}`}>
          <PixelSprite sprite={SPRITES.surveyMarker} size={32} />
          <span><strong>Weekly Cave</strong><small>Same map for everyone. Bring home {WEEKLY_EXPEDITION_TARGET} points. New cave Mondays at 00:00 UTC.</small></span>
          <span aria-hidden="true">→</span>
        </Link>
        <Suspense fallback={<DailyLink />}><DailyEntry /></Suspense>
        <Link className={expeditionStyles.mode} href="/rarity/hunt">
          <PixelSprite sprite={SPRITES.relicCompass} size={31} />
          <span><strong>Relic Hunt</strong><small>Dig at today’s featured site or explore the whole relic cabinet.</small></span>
          <span aria-hidden="true">→</span>
        </Link>
        <Link className={expeditionStyles.mode} href="/rarity/duel">
          <PixelSprite sprite={SPRITES.relicCup} size={31} />
          <span><strong>Cave Duel</strong><small>Pass the device and go head-to-head on today’s course.</small></span>
          <span aria-hidden="true">→</span>
        </Link>
      </section>

      <details className="card scoring-details">
        <summary>The rarity ladder</summary>
        <TierLadder />
        <p className="muted small" style={{ marginBottom: 0 }}>
          Daily Deep cuts and Top finds go in your <Link href="/rarity/collection">collection</Link>.
        </p>
      </details>

      {/* E10: only Deep Pick's state shows; an optional muted external link to
          Roughly Right appears when its live URL is configured. */}
      <p className="muted small" style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 22 }}>
        <a href="/rarity/how-to-play">How to play</a>
        <a href="/rarity/practice">Training Dig</a>
        <a href="/plus">Deep Pick+</a>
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
