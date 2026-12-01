/**
 * Attempts engine: start/resume, resolve, advance, finalize, recap and streaks.
 * Ownership, idempotency and timing checks live here; the browser never decides
 * answer validity and every round has exactly one terminal outcome.
 */
import crypto from "node:crypto";
import { getClock, dateEnd, utcDate } from "@/domain/clock";
import { lookup, type LookupIndex } from "@/domain/matching";
import {
  UNRECOGNISED_MESSAGE,
  pointsForOutcome,
  tierStrength,
  TIER_LABELS,
  type RoundOutcome,
  type Tier,
} from "@/domain/scoring";
import { normalize, isWellFormed, exceedsCap } from "@/domain/text";
import { config } from "../env";
import { signPayload, verifyPayload } from "../crypto";
import { optionalQuery, withClient, tx } from "../db/client";
import { hasPlusTx } from "./entitlements";
import { recordEvent } from "./analytics";
import { unlockOnCompletion } from "./collection";
import {
  getPublishedPuzzle,
  loadRevision,
  pickCommonExample,
  pickDeepCutExample,
  type PuzzleRow,
} from "./puzzles";
import { currentDateStreak, bestDateStreak } from "@/domain/streaks";
import { computeRoundAggregates, countOtherFindsForRound, type RoundAggregateDTO } from "./aggregate";
import type { PoolClient } from "pg";

export type Mode = "daily" | "archive";

export type RevealDTO = {
  outcome: RoundOutcome;
  points: number;
  acceptedAnswer?: {
    canonical: string;
    tier: Tier;
    tierLabel: string;
    explanation?: string;
  };
  unrecognizedMessage?: string;
  unknownEntry?: string;
  otherFinds?: number;
};

export type RecapRoundDTO = {
  ordinal: number;
  revisionId: string;
  category: string;
  prompt: string;
  outcome: RoundOutcome;
  points: number;
  playerAnswer?: string;
  acceptedCanonical?: string;
  tierLabel?: string;
  explanation?: string;
  commonExample?: string;
  deepCutExample?: string;
  /** Observed audience pick rate (ranked daily population), thresholds applied. */
  aggregate?: RoundAggregateDTO;
};

export type RecapDTO = {
  gameSlug: string;
  date: string;
  displayNumber: number;
  themeTag: string | null;
  mode: Mode;
  total: number;
  rounds: RecapRoundDTO[];
  rarest?: { canonical: string; tierLabel: string };
  currentStreak: number;
  bestStreak: number;
  nextReset: string;
  acceptedList: { canonical: string; tierLabel: string }[]; // owner-only, behind disclosure
  correction?: { note: string; date?: string }; // E12, shown on affected recaps
};

export type AttemptStateDTO =
  | { phase: "armed"; attemptId: string; ordinal: number; mode: Mode; score: number;
      prompt: { ordinal: number; category: string; text: string; scope: string; media: Record<string, unknown> | null };
      openedAt: string; deadlineAt: string; serverNow: string;
      unrecognizedRemaining: number; suggestionsRemaining: number;
      suggestion?: { label: string; token: string } }
  | { phase: "resolved"; attemptId: string; ordinal: number; mode: Mode; score: number;
      reveal: RevealDTO; isLast: boolean }
  | { phase: "completed"; attemptId: string; recap: RecapDTO }
  | { phase: "expired"; attemptId: string; mode: Mode; date: string };

type AttemptRow = {
  id: string;
  guest_id: string;
  puzzle_id: string;
  mode: Mode;
  state: string;
  current_ordinal: number;
  score: number;
  daily_expires_at: Date | null;
};

type RoundRow = {
  attempt_id: string;
  ordinal: number;
  revision_id: string;
  opened_at: Date | null;
  deadline_at: Date | null;
  outcome: RoundOutcome | null;
  submitted_value: string | null;
  answer_id: string | null;
  points: number | null;
  resolved_at: Date | null;
  unrecognized_count: number;
  suggestion_count: number;
  last_request_id: string | null;
  outcome_payload: RevealDTO | null;
};

function toAttempt(r: Record<string, unknown>): AttemptRow {
  return {
    id: r.id as string,
    guest_id: r.guest_id as string,
    puzzle_id: r.puzzle_id as string,
    mode: r.mode as Mode,
    state: r.state as string,
    current_ordinal: r.current_ordinal as number,
    score: r.score as number,
    daily_expires_at: (r.daily_expires_at as Date | null) ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Start / resume                                                      */
/* ------------------------------------------------------------------ */

export type StartResult =
  | { ok: true; state: AttemptStateDTO; puzzle: { date: string; displayNumber: number; mode: Mode } }
  | { ok: false; status: number; code: string; message: string };

export async function startOrResume(
  guestId: string,
  gameSlug: string,
  opts: { date?: string; mode: Mode; replay?: boolean },
): Promise<StartResult> {
  const now = getClock()();
  const requestedMode = opts.mode;

  if (requestedMode === "daily" && opts.date && opts.date !== utcDate(now)) {
    // Daily attempts exist only for the current daily date.
    return { ok: false, status: 400, code: "not-current-daily", message: "Daily play is only available for today." };
  }
  const puzzle = await getPublishedPuzzle(gameSlug, opts.date);
  if (!puzzle) {
    return {
      ok: false,
      status: 404,
      code: "unavailable",
      message: "No puzzle is available for that date.",
    };
  }
  if (requestedMode === "archive" && puzzle.utcDate >= utcDate(now)) {
    return { ok: false, status: 400, code: "not-archive", message: "Archive play is only for past dates." };
  }

  return tx(async (c) => {
    // Serialize archive starts per (guest, puzzle): with the archive replay
    // policy now application-enforced (migration 0004), a concurrent double
    // start must not create two free-tier attempts.
    if (requestedMode === "archive") {
      await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${guestId}:${puzzle.id}`]);
    }
    // Ranked daily attempt for this puzzle (any date).
    const daily = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE guest_id = $1 AND puzzle_id = $2 AND mode = 'daily' FOR UPDATE`,
      [guestId, puzzle.id],
    );
    const dailyAttempt = daily.rows[0] ? toAttempt(daily.rows[0]) : null;

    if (requestedMode === "daily") {
      let attempt = dailyAttempt;
      if (!attempt) {
        const expires = new Date(dateEnd(puzzle.utcDate).getTime() + config.dailyFinishWindowMs);
        const inserted = await c.query(
          `INSERT INTO attempts (id, guest_id, puzzle_id, mode, state, current_ordinal, daily_expires_at)
           VALUES ($1, $2, $3, 'daily', 'active', 1, $4)
           ON CONFLICT (guest_id, puzzle_id) WHERE mode = 'daily' DO UPDATE SET id = attempts.id
           RETURNING id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at`,
          [crypto.randomUUID(), guestId, puzzle.id, expires],
        );
        attempt = toAttempt(inserted.rows[0]!);
        await createRounds(c, attempt.id, puzzle);
        await recordEvent(c, gameSlug, puzzle.utcDate, "start", { mode: "daily" });
      }
      if (attempt.state === "expired" || attempt.state === "incomplete") {
        return {
          ok: true as const,
          state: { phase: "expired" as const, attemptId: attempt.id, mode: "daily" as Mode, date: puzzle.utcDate },
          puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "daily" as Mode },
        };
      }
      const state = await armOrReadCurrent(c, attempt, puzzle, now);
      return { ok: true as const, state, puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "daily" as Mode } };
    }

    // Archive mode.
    if (dailyAttempt) {
      if (dailyAttempt.state === "completed") {
        // Already completed archive run opens its recap.
        const recap = await buildRecap(c, guestId, gameSlug, dailyAttempt, puzzle);
        return {
          ok: true as const,
          state: { phase: "completed" as const, attemptId: dailyAttempt.id, recap },
          puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "daily" as Mode },
        };
      }
      if (
        dailyAttempt.state === "active" &&
        dailyAttempt.daily_expires_at &&
        dailyAttempt.daily_expires_at.getTime() > now.getTime()
      ) {
        // Inside its finish window: continue the ranked attempt rather than an archive sibling.
        const state = await armOrReadCurrent(c, dailyAttempt, puzzle, now);
        return { ok: true as const, state, puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "daily" as Mode } };
      }
    }
    // Unranked archive attempt (distinct mode; never affects daily streak).
    // Free tier: exactly one attempt per (guest, puzzle) — the advisory lock
    // held for this transaction serializes concurrent starts, so "no row yet"
    // can safely insert. Plus tier: `replay` requests on a completed attempt
    // create a fresh practice attempt (unlimited).
    const existingArchive = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE guest_id = $1 AND puzzle_id = $2 AND mode = 'archive' FOR UPDATE`,
      [guestId, puzzle.id],
    );
    let archiveAttempt = existingArchive.rows[0] ? toAttempt(existingArchive.rows[0]) : null;
    const plus = await hasPlusTx(c, guestId);
    const wantsReplay = Boolean(opts.replay) && archiveAttempt?.state === "completed" && plus;
    if (!archiveAttempt || wantsReplay) {
      const inserted = await c.query(
        `INSERT INTO attempts (id, guest_id, puzzle_id, mode, state, current_ordinal)
         VALUES ($1, $2, $3, 'archive', 'active', 1)
         RETURNING id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at`,
        [crypto.randomUUID(), guestId, puzzle.id],
      );
      archiveAttempt = toAttempt(inserted.rows[0]!);
      await createRounds(c, archiveAttempt.id, puzzle);
      await recordEvent(c, gameSlug, puzzle.utcDate, "start", { mode: "archive", replay: wantsReplay || undefined });
    }
    if (archiveAttempt.state === "completed") {
      const recap = await buildRecap(c, guestId, gameSlug, archiveAttempt, puzzle);
      return {
        ok: true as const,
        state: { phase: "completed" as const, attemptId: archiveAttempt.id, recap },
        puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "archive" as Mode },
      };
    }
    const state = await armOrReadCurrent(c, archiveAttempt, puzzle, now);
    return { ok: true as const, state, puzzle: { date: puzzle.utcDate, displayNumber: puzzle.displayNumber, mode: "archive" as Mode } };
  });
}

/** Create the five ordered attempt rounds from the puzzle's prompt revisions. */
async function createRounds(c: PoolClient, attemptId: string, puzzle: PuzzleRow): Promise<void> {
  await c.query(
    `INSERT INTO attempt_rounds (attempt_id, ordinal, revision_id)
     SELECT $1, o, (prompt_ids[o])::uuid
     FROM puzzles, generate_series(1, 5) AS o WHERE puzzles.id = $2`,
    [attemptId, puzzle.id],
  );
}

/** Arm the current round on first successful open, or read its existing state. */
async function armOrReadCurrent(
  c: PoolClient,
  attempt: AttemptRow,
  puzzle: PuzzleRow,
  now: Date,
): Promise<AttemptStateDTO> {
  if (attempt.state === "completed") {
    const recap = await buildRecap(c, attempt.guest_id, puzzle.gameSlug, attempt, puzzle);
    return { phase: "completed", attemptId: attempt.id, recap };
  }
  await lazilyExpireDaily(c, attempt, now);
  if (attempt.state === "expired" || attempt.state === "incomplete") {
    return { phase: "expired", attemptId: attempt.id, mode: attempt.mode, date: puzzle.utcDate };
  }
  const ordinal = attempt.current_ordinal;
  const round = await getRoundForUpdate(c, attempt.id, ordinal);
  if (!round) throw new Error(`Missing round ${ordinal} for attempt ${attempt.id}`);
  if (!round.opened_at) {
    // First successful open of this round starts the server deadline.
    const deadline = new Date(now.getTime() + config.roundMs);
    await c.query(
      `UPDATE attempt_rounds SET opened_at = $1, deadline_at = $2 WHERE attempt_id = $3 AND ordinal = $4`,
      [now, deadline, attempt.id, ordinal],
    );
    round.deadline_at = deadline;
    round.opened_at = now;
  }
  if (round.deadline_at && round.deadline_at.getTime() <= now.getTime() && !round.outcome) {
    return resolveTimeoutRow(c, attempt, round, now);
  }
  if (round.outcome) {
    return resolvedState(c, attempt, round);
  }
  const rev = await loadRevision(round.revision_id);
  if (!rev) throw new Error("Revision missing");
  return {
    phase: "armed",
    attemptId: attempt.id,
    ordinal,
    mode: attempt.mode,
    score: attempt.score,
    prompt: {
      ordinal,
      category: rev.revision.category,
      text: rev.revision.promptText,
      scope: rev.revision.scopeNote,
      media: rev.revision.media,
    },
    openedAt: round.opened_at!.toISOString(),
    deadlineAt: round.deadline_at!.toISOString(),
    serverNow: now.toISOString(),
    unrecognizedRemaining: Math.max(0, config.maxUnrecognizedPerRound - round.unrecognized_count),
    suggestionsRemaining: Math.max(0, config.maxSuggestionsPerRound - round.suggestion_count),
  };
}

async function getRoundForUpdate(c: PoolClient, attemptId: string, ordinal: number): Promise<RoundRow | null> {
  const r = await c.query<Record<string, unknown>>(
    `SELECT attempt_id, ordinal, revision_id, opened_at, deadline_at, outcome, submitted_value, answer_id,
            points, resolved_at, unrecognized_count, suggestion_count, last_request_id, outcome_payload
     FROM attempt_rounds WHERE attempt_id = $1 AND ordinal = $2 FOR UPDATE`,
    [attemptId, ordinal],
  );
  return r.rows[0] ? toRound(r.rows[0]) : null;
}

function toRound(r: Record<string, unknown>): RoundRow {
  return {
    attempt_id: r.attempt_id as string,
    ordinal: r.ordinal as number,
    revision_id: r.revision_id as string,
    opened_at: (r.opened_at as Date | null) ?? null,
    deadline_at: (r.deadline_at as Date | null) ?? null,
    outcome: (r.outcome as RoundOutcome | null) ?? null,
    submitted_value: (r.submitted_value as string | null) ?? null,
    answer_id: (r.answer_id as string | null) ?? null,
    points: (r.points as number | null) ?? null,
    resolved_at: (r.resolved_at as Date | null) ?? null,
    unrecognized_count: r.unrecognized_count as number,
    suggestion_count: r.suggestion_count as number,
    last_request_id: (r.last_request_id as string | null) ?? null,
    outcome_payload: (r.outcome_payload as RevealDTO | null) ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Resolve                                                             */
/* ------------------------------------------------------------------ */

export type ResolveRequest = {
  attemptId: string;
  guestId: string;
  ordinal: number;
  requestId: string;
  action: "submit" | "pass" | "confirm";
  value?: string;
  candidateToken?: string;
};

export type ResolveResult =
  | { ok: true; state: AttemptStateDTO }
  | { ok: false; status: number; code: string; message: string }
  // Recoverable validation feedback: the round continues.
  | { ok: false; recoverable: true; code: string; message: string; state: AttemptStateDTO };

export async function resolveRound(req: ResolveRequest): Promise<ResolveResult> {
  const now = getClock()();
  return tx(async (c) => {
    const att = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE id = $1 FOR UPDATE`,
      [req.attemptId],
    );
    const attempt = att.rows[0] ? toAttempt(att.rows[0]) : null;
    if (!attempt || attempt.guest_id !== req.guestId) {
      return { ok: false as const, status: 404, code: "not-found", message: "Attempt not found." };
    }
    if (attempt.state !== "active") {
      // Completed attempts are read-only, but an exact retry still returns the
      // saved round outcome; a round that was never resolved cannot change.
      const saved = await getRoundForUpdate(c, attempt.id, req.ordinal);
      if (saved && saved.outcome) {
        return { ok: true as const, state: await resolvedState(c, attempt, saved) };
      }
      return { ok: false as const, status: 409, code: "read-only", message: "Attempt is read-only." };
    }
    await lazilyExpireDaily(c, attempt, now);
    if (attempt.state !== "active") {
      return { ok: false as const, status: 409, code: "expired", message: "This attempt expired." };
    }
    if (req.ordinal !== attempt.current_ordinal) {
      return { ok: false as const, status: 409, code: "wrong-ordinal", message: "Unexpected round ordinal." };
    }
    const round = await getRoundForUpdate(c, attempt.id, req.ordinal);
    if (!round) return { ok: false as const, status: 409, code: "wrong-ordinal", message: "Unexpected round ordinal." };

    // Deadline: a submission received at or after the deadline resolves as Time expired.
    if (round.deadline_at && round.deadline_at.getTime() <= now.getTime()) {
      const state = await resolveTimeoutRow(c, attempt, round, now);
      return { ok: true as const, state };
    }

    // Exact retries return the original outcome.
    if (round.outcome) {
      const state = await resolvedState(c, attempt, round);
      return { ok: true as const, state };
    }
    if (round.last_request_id === req.requestId) {
      const state = await resolvedState(c, attempt, round);
      return { ok: true as const, state };
    }

    const rev = await loadRevision(round.revision_id);
    if (!rev) throw new Error("Revision missing");

    if (req.action === "pass") {
      const state = await commitOutcome(c, attempt, round, {
        outcome: "pass",
        points: 0,
      });
      return { ok: true as const, state };
    }

    if (req.action === "confirm") {
      // Confirming an outdated candidate cannot score.
      const parsed = req.candidateToken
        ? verifyPayload<{ aid: string; ord: number; entityId: string }>(req.candidateToken, {
            aid: attempt.id,
            ord: req.ordinal,
          }, now.getTime())
        : null;
      const eligible =
        parsed &&
        now.getTime() <= (round.deadline_at?.getTime() ?? 0) &&
        rev.answers.some((a) => a.entityId === parsed.entityId);
      if (eligible && parsed) {
        const answer = rev.answers.find((a) => a.entityId === parsed.entityId)!;
        const state = await commitCorrect(c, attempt, round, answer, rev.index, now);
        return { ok: true as const, state };
      }
      // Treat as an ordinary unrecognised entry.
      req = { ...req, action: "submit", value: req.value ?? "" };
    }

    const raw = req.value ?? "";
    if (!isWellFormed(raw) || exceedsCap(raw)) {
      // Blank or structurally invalid input: inline rejection, round not finished.
      const state = await armedStateAfterReject(c, attempt, round, now);
      return {
        ok: false as const,
        recoverable: true as const,
        code: "invalid-input",
        message: "Type an answer before locking.",
        state,
      };
    }

    const result = lookup(rev.index, raw);
    if (result.type === "exact") {
      const answer = rev.answers.find((a) => a.entityId === result.entityId)!;
      const state = await commitCorrect(c, attempt, round, answer, rev.index, now, raw);
      return { ok: true as const, state };
    }
    if (result.type === "suggest" && round.suggestion_count < config.maxSuggestionsPerRound) {
      await c.query(
        `UPDATE attempt_rounds SET suggestion_count = suggestion_count + 1, last_request_id = $1
         WHERE attempt_id = $2 AND ordinal = $3`,
        [req.requestId, attempt.id, req.ordinal],
      );
      round.suggestion_count += 1;
      const token = signPayload({
        aid: attempt.id,
        ord: req.ordinal,
        entityId: result.entityId,
        exp: round.deadline_at?.getTime() ?? now.getTime(),
      });
      const state = await armedStateAfterReject(c, attempt, round, now);
      return {
        ok: false as const,
        recoverable: true as const,
        code: "suggestion",
        message: `Did you mean ${result.label}?`,
        state: { ...state, suggestion: { label: result.label, token } },
      };
    }
    if (result.type === "suggest") {
      // Suggestion budget exhausted: apply the ordinary unrecognised flow.
    }

    // Well-formed but unrecognised.
    if (round.unrecognized_count < config.maxUnrecognizedPerRound) {
      await c.query(
        `UPDATE attempt_rounds SET unrecognized_count = unrecognized_count + 1, last_request_id = $1
         WHERE attempt_id = $2 AND ordinal = $3`,
        [req.requestId, attempt.id, req.ordinal],
      );
      round.unrecognized_count += 1;
      const state = await armedStateAfterReject(c, attempt, round, now);
      return {
        ok: false as const,
        recoverable: true as const,
        code: "unrecognised",
        message: UNRECOGNISED_MESSAGE,
        state,
      };
    }
    // Final nonempty well-formed entry: rejection resolves Unrecognised for zero.
    const state = await commitOutcome(c, attempt, round, {
      outcome: "unrecognised",
      points: 0,
      unrecognizedMessage: UNRECOGNISED_MESSAGE,
    });
    return { ok: true as const, state };
  });
}

async function armedStateAfterReject(
  c: PoolClient,
  attempt: AttemptRow,
  round: RoundRow,
  now: Date,
): Promise<AttemptStateDTO> {
  const att = { ...attempt, score: attempt.score };
  const rev = await loadRevision(round.revision_id);
  if (!rev) throw new Error("Revision missing");
  return {
    phase: "armed",
    attemptId: att.id,
    ordinal: round.ordinal,
    mode: att.mode,
    score: att.score,
    prompt: {
      ordinal: round.ordinal,
      category: rev.revision.category,
      text: rev.revision.promptText,
      scope: rev.revision.scopeNote,
      media: rev.revision.media,
    },
    openedAt: round.opened_at!.toISOString(),
    deadlineAt: round.deadline_at!.toISOString(),
    serverNow: now.toISOString(),
    unrecognizedRemaining: Math.max(0, config.maxUnrecognizedPerRound - round.unrecognized_count),
    suggestionsRemaining: Math.max(0, config.maxSuggestionsPerRound - round.suggestion_count),
  };
}

async function commitCorrect(
  c: PoolClient,
  attempt: AttemptRow,
  round: RoundRow,
  answer: { id: string; canonicalName: string; tier: Tier; explanation: string | null },
  _index: LookupIndex,
  now: Date,
  rawInput?: string,
): Promise<AttemptStateDTO> {
  const points = pointsForOutcome("correct", answer.tier);
  return commitOutcome(
    c,
    attempt,
    round,
    {
      outcome: "correct",
      points,
      acceptedAnswer: {
        canonical: answer.canonicalName,
        tier: answer.tier,
        tierLabel: TIER_LABELS[answer.tier],
        explanation: answer.explanation ?? undefined,
      },
    },
    { answerId: answer.id, submittedValue: answer.canonicalName, rawInput },
    now,
  );
}

async function commitOutcome(
  c: PoolClient,
  attempt: AttemptRow,
  round: RoundRow,
  reveal: RevealDTO,
  extra?: { answerId?: string; submittedValue?: string; rawInput?: string },
  now?: Date,
): Promise<AttemptStateDTO> {
  const ts = now ?? getClock()();
  const submittedValue = reveal.acceptedAnswer
    ? extra?.submittedValue ?? reveal.acceptedAnswer.canonical
    : extra?.rawInput !== undefined
      ? extra.rawInput
      : (extra?.submittedValue ?? "");
  await c.query(
    `UPDATE attempt_rounds
     SET outcome = $1, points = $2, submitted_value = $3, submitted_key = $4, answer_id = $5,
         resolved_at = $6, outcome_payload = $7
     WHERE attempt_id = $8 AND ordinal = $9`,
    [
      reveal.outcome,
      reveal.points,
      submittedValue || null,
      extra?.rawInput ? normalize(extra.rawInput) : null,
      extra?.answerId ?? null,
      ts,
      JSON.stringify(reveal),
      attempt.id,
      round.ordinal,
    ],
  );
  if (reveal.points > 0) {
    await c.query(`UPDATE attempts SET score = score + $1 WHERE id = $2`, [reveal.points, attempt.id]);
    attempt.score += reveal.points;
  }
  round.outcome = reveal.outcome;
  round.points = reveal.points;
  round.outcome_payload = reveal;
  round.answer_id = extra?.answerId ?? null;
  // E2: completion persists immediately on the final resolve — refreshing after
  // round five opens the saved results. The client still shows an explicit
  // "View results" step before the recap.
  if (attempt.current_ordinal >= 5 && attempt.state === "active") {
    await c.query(
      `UPDATE attempts SET state = 'completed', completed_at = $1 WHERE id = $2`,
      [ts, attempt.id],
    );
    attempt.state = "completed";
    const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
    await unlockOnCompletion(c, attempt.guest_id, attempt.id, puzzle);
    await recordEvent(c, puzzle.gameSlug, puzzle.utcDate, "completion", { mode: attempt.mode });
  }
  return resolvedState(c, attempt, round, reveal);
}

async function resolveTimeoutRow(
  c: PoolClient,
  attempt: AttemptRow,
  round: RoundRow,
  now: Date,
): Promise<AttemptStateDTO> {
  const reveal: RevealDTO = {
    outcome: "timeout",
    points: 0,
  };
  return commitOutcome(c, attempt, round, reveal, undefined, now);
}

async function resolvedState(
  c: PoolClient,
  attempt: AttemptRow,
  round: RoundRow,
  revealOverride?: RevealDTO,
): Promise<AttemptStateDTO> {
  // Earlier payloads included a miss example. Keep those historical outcomes
  // intact, but never send that spoiler before the end-of-dig recap.
  const saved = (revealOverride ?? round.outcome_payload ?? undefined) as (RevealDTO & { exampleOnMiss?: string }) | undefined;
  if (!saved) throw new Error("Resolved round has no stored outcome");
  const { exampleOnMiss: _legacyExample, ...reveal } = saved;
  void _legacyExample;
  if (attempt.mode === "daily" && round.answer_id && reveal.outcome === "correct") {
    const answerId = round.answer_id;
    reveal.otherFinds = await optionalQuery(c, "Round audience count unavailable", () =>
      countOtherFindsForRound(c, {
        puzzleId: attempt.puzzle_id,
        attemptId: attempt.id,
        ordinal: round.ordinal,
        answerId,
      }),
    );
  }
  const isLast = attempt.current_ordinal >= 5;
  return {
    phase: "resolved",
    attemptId: attempt.id,
    ordinal: round.ordinal,
    mode: attempt.mode,
    score: attempt.score,
    reveal,
    isLast,
  };
}

/* ------------------------------------------------------------------ */
/* Advance                                                             */
/* ------------------------------------------------------------------ */

export type AdvanceResult =
  | { ok: true; state: AttemptStateDTO }
  | { ok: false; status: number; code: string; message: string };

export async function advance(
  guestId: string,
  attemptId: string,
  resolvedOrdinal: number,
  requestId: string,
): Promise<AdvanceResult> {
  const now = getClock()();
  return tx(async (c) => {
    const att = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE id = $1 FOR UPDATE`,
      [attemptId],
    );
    const attempt = att.rows[0] ? toAttempt(att.rows[0]) : null;
    if (!attempt || attempt.guest_id !== guestId) {
      return { ok: false as const, status: 404, code: "not-found", message: "Attempt not found." };
    }
    if (attempt.state === "completed") {
      // A repeated request never advances twice.
      const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
      const recap = await buildRecap(c, guestId, puzzle.gameSlug, attempt, puzzle);
      return { ok: true as const, state: { phase: "completed" as const, attemptId: attempt.id, recap } };
    }
    if (attempt.state !== "active") {
      return { ok: false as const, status: 409, code: "read-only", message: "Attempt is read-only." };
    }
    await lazilyExpireDaily(c, attempt, now);
    if (attempt.state !== "active") {
      return { ok: false as const, status: 409, code: "expired", message: "This attempt expired." };
    }
    if (resolvedOrdinal !== attempt.current_ordinal) {
      // Opening, resolving and advancing are explicit; stale requests return current state.
      const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
      const state = await armOrReadCurrent(c, attempt, puzzle, now);
      return { ok: true as const, state };
    }
    const round = await getRoundForUpdate(c, attempt.id, resolvedOrdinal);
    if (!round || !round.outcome) {
      return { ok: false as const, status: 409, code: "not-resolved", message: "Resolve the round first." };
    }
    void requestId;
    if (resolvedOrdinal >= 5) {
      // Finalize the attempt, score and completion date together.
      await c.query(
        `UPDATE attempts SET state = 'completed', completed_at = $1, request_id = $2 WHERE id = $3`,
        [now, requestId, attempt.id],
      );
      attempt.state = "completed";
      const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
      await unlockOnCompletion(c, guestId, attempt.id, puzzle);
      await recordEvent(c, puzzle.gameSlug, puzzle.utcDate, "completion", { mode: attempt.mode });
      const recap = await buildRecap(c, guestId, puzzle.gameSlug, attempt, puzzle);
      return { ok: true as const, state: { phase: "completed" as const, attemptId: attempt.id, recap } };
    }
    const nextOrdinal = resolvedOrdinal + 1;
    const next = await c.query(
      `SELECT opened_at, deadline_at, outcome FROM attempt_rounds WHERE attempt_id = $1 AND ordinal = $2 FOR UPDATE`,
      [attempt.id, nextOrdinal],
    );
    if (next.rows[0] && !next.rows[0].opened_at) {
      const deadline = new Date(now.getTime() + config.roundMs);
      await c.query(
        `UPDATE attempt_rounds SET opened_at = $1, deadline_at = $2 WHERE attempt_id = $3 AND ordinal = $4`,
        [now, deadline, attempt.id, nextOrdinal],
      );
    }
    await c.query(`UPDATE attempts SET current_ordinal = $1 WHERE id = $2`, [nextOrdinal, attempt.id]);
    attempt.current_ordinal = nextOrdinal;
    const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
    const state = await armOrReadCurrent(c, attempt, puzzle, now);
    return { ok: true as const, state };
  });
}

async function getPuzzleRow(c: PoolClient, puzzleId: string): Promise<PuzzleRow> {
  const r = await c.query<Record<string, unknown>>(
    `SELECT id, game_slug, utc_date::text AS utc_date, display_number, theme_tag, theme_subtitle,
            content_revision, rules_version, status, prompt_ids,
            correction_note, correction_date::text AS correction_date
     FROM puzzles WHERE id = $1`,
    [puzzleId],
  );
  const p = r.rows[0]!;
  return {
    id: p.id as string,
    gameSlug: p.game_slug as string,
    utcDate: p.utc_date as string,
    displayNumber: p.display_number as number,
    themeTag: (p.theme_tag as string | null) ?? null,
    themeSubtitle: (p.theme_subtitle as string | null) ?? null,
    contentRevision: p.content_revision as number,
    rulesVersion: p.rules_version as string,
    status: p.status as string,
    promptIds: p.prompt_ids as string[],
  };
}

/** On expiry, freeze the old ranked record as incomplete. */
async function lazilyExpireDaily(c: PoolClient, attempt: AttemptRow, now: Date): Promise<void> {
  if (
    attempt.mode === "daily" &&
    attempt.state === "active" &&
    attempt.daily_expires_at &&
    attempt.daily_expires_at.getTime() <= now.getTime()
  ) {
    await c.query(`UPDATE attempts SET state = 'incomplete' WHERE id = $1`, [attempt.id]);
    attempt.state = "incomplete";
  }
}

/* ------------------------------------------------------------------ */
/* State read, recap and streaks                                       */
/* ------------------------------------------------------------------ */

export async function getAttemptState(guestId: string, attemptId: string): Promise<AttemptStateDTO | null> {
  const now = getClock()();
  return withClient(async (c) => {
    const att = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE id = $1`,
      [attemptId],
    );
    const attempt = att.rows[0] ? toAttempt(att.rows[0]) : null;
    if (!attempt || attempt.guest_id !== guestId) return null;
    const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
    if (attempt.state === "completed") {
      const recap = await buildRecap(c, guestId, puzzle.gameSlug, attempt, puzzle);
      return { phase: "completed", attemptId: attempt.id, recap } as AttemptStateDTO;
    }
    if (attempt.state === "incomplete" || attempt.state === "expired") {
      return { phase: "expired", attemptId: attempt.id, mode: attempt.mode, date: puzzle.utcDate } as AttemptStateDTO;
    }
    return armOrReadCurrent(c, attempt, puzzle, now);
  });
}

export async function computeStreaks(
  guestId: string,
  gameSlug: string,
  client?: PoolClient,
): Promise<{ current: number; best: number }> {
  const now = getClock()();
  const today = utcDate(now);
  const run = async <T>(fn: (c: PoolClient) => Promise<T>) => (client ? fn(client) : withClient(fn));
  const rows = await run((c) =>
    c.query<{ utc_date: string }>(
      `SELECT DISTINCT p.utc_date::text AS utc_date
       FROM attempts a JOIN puzzles p ON p.id = a.puzzle_id
       WHERE a.guest_id = $1 AND a.mode = 'daily' AND a.state = 'completed'
         AND p.game_slug = $2 AND p.status = 'published' AND p.utc_date <= $3
       ORDER BY utc_date DESC`,
      [guestId, gameSlug, today],
    ),
  );
  const completed = new Set(rows.rows.map((r) => r.utc_date));
  const latestReleased = await run((c) => {
    const r = c.query<{ utc_date: string }>(
      `SELECT max(utc_date)::text AS utc_date FROM puzzles
       WHERE game_slug = $1 AND status = 'published' AND utc_date <= $2`,
      [gameSlug, today],
    );
    return r;
  });
  return {
    current: currentDateStreak(completed, today, latestReleased.rows[0]?.utc_date ?? today),
    best: bestDateStreak(completed),
  };
}

export async function buildRecap(
  c: PoolClient,
  guestId: string,
  gameSlug: string,
  attempt: AttemptRow,
  puzzle: PuzzleRow,
): Promise<RecapDTO> {
  const rounds = await c.query<{
    ordinal: number;
    outcome: RoundOutcome | null;
    points: number | null;
    submitted_value: string | null;
    revision_id: string;
    answer_id: string | null;
    outcome_payload: RevealDTO | null;
  }>(
    `SELECT ordinal, outcome, points, submitted_value, revision_id, answer_id, outcome_payload
     FROM attempt_rounds WHERE attempt_id = $1 ORDER BY ordinal`,
    [attempt.id],
  );
  const recapRounds: RecapRoundDTO[] = [];
  const acceptedList: { canonical: string; tierLabel: string }[] = [];
  let rarest: { canonical: string; tierLabel: string; strength: number } | undefined;
  // Ranked-daily population aggregates are shown only on daily recaps —
  // archive recaps keep their own population out of the ranked statistics.
  // Scope is the same puzzle + round as the round reveal, so a reused prompt
  // revision on another date cannot leak into "today's dig". Aggregates are
  // optional: a failed lookup must never block the recap or the final advance.
  const aggregates = attempt.mode === "daily"
    ? await optionalQuery(c, "Recap audience aggregates unavailable", () =>
        computeRoundAggregates(
          c,
          attempt.puzzle_id,
          rounds.rows.map((r) => ({
            ordinal: r.ordinal,
            revisionId: r.revision_id,
            answerId: r.answer_id ?? undefined,
          })),
        ),
      )
    : undefined;
  for (const r of rounds.rows) {
    const rev = await loadRevision(r.revision_id);
    if (!rev) throw new Error("Revision missing");
    const payload = r.outcome_payload;
    const outcome = (r.outcome ?? "pass") as RoundOutcome;
    const acceptedCanonical = payload?.acceptedAnswer?.canonical;
    if (payload?.acceptedAnswer) {
      acceptedList.push({ canonical: payload.acceptedAnswer.canonical, tierLabel: payload.acceptedAnswer.tierLabel });
      const strength = tierStrength(payload.acceptedAnswer.tier);
      if (!rarest || strength > rarest.strength) {
        rarest = {
          canonical: payload.acceptedAnswer.canonical,
          tierLabel: payload.acceptedAnswer.tierLabel,
          strength,
        };
      }
    }
    recapRounds.push({
      ordinal: r.ordinal,
      revisionId: r.revision_id,
      category: rev.revision.category,
      prompt: rev.revision.promptText,
      outcome,
      points: r.points ?? 0,
      playerAnswer: outcome === "correct" ? acceptedCanonical : r.submitted_value ?? undefined,
      acceptedCanonical,
      tierLabel: payload?.acceptedAnswer?.tierLabel,
      explanation: payload?.acceptedAnswer?.explanation,
      commonExample: outcome === "correct" ? undefined : (pickCommonExample(rev.answers) ?? undefined),
      deepCutExample: pickDeepCutExample(rev.answers, payload?.acceptedAnswer ? rev.answers.find((a) => a.canonicalName === payload.acceptedAnswer!.canonical)?.entityId : undefined) ?? undefined,
      aggregate: aggregates?.get(r.ordinal),
    });
  }
  const streaks = await computeStreaks(guestId, gameSlug, c);
  return {
    gameSlug,
    date: puzzle.utcDate,
    displayNumber: puzzle.displayNumber,
    themeTag: puzzle.themeTag,
    mode: attempt.mode,
    total: attempt.score,
    rounds: recapRounds,
    rarest: rarest ? { canonical: rarest.canonical, tierLabel: rarest.tierLabel } : undefined,
    currentStreak: streaks.current,
    bestStreak: streaks.best,
    nextReset: dateEnd(puzzle.utcDate).toISOString(),
    acceptedList,
    correction: puzzle.correctionNote
      ? { note: puzzle.correctionNote, date: puzzle.correctionDate ?? undefined }
      : undefined,
  };
}

export async function getRecapForAttempt(guestId: string, attemptId: string): Promise<RecapDTO | null> {
  return withClient(async (c) => {
    const att = await c.query(
      `SELECT id, guest_id, puzzle_id, mode, state, current_ordinal, score, daily_expires_at
       FROM attempts WHERE id = $1`,
      [attemptId],
    );
    const attempt = att.rows[0] ? toAttempt(att.rows[0]) : null;
    if (!attempt || attempt.guest_id !== guestId) return null;
    if (attempt.state !== "completed") return null;
    const puzzle = await getPuzzleRow(c, attempt.puzzle_id);
    return buildRecap(c, guestId, gameSlugOf(puzzle), attempt, puzzle);
  });
}

function gameSlugOf(p: PuzzleRow): string {
  return p.gameSlug;
}

export { dateEnd };
