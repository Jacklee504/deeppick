"use client";

import ExpeditionScene from "@/components/ExpeditionScene";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ReportKind } from "@/server/services/reports";
import { categoryHue, dayTitle, tierInfo } from "@/lib/theme";
import { EXPEDITION_ROOMS } from "@/lib/expedition";
import Countdown from "@/components/Countdown";
import {
  DepthGauge,
  DigScene,
  Flame,
  HeroArt,
  LoadingCard,
  PixelSprite,
  SPRITES,
  TierArt,
  TierBadge,
  TierLadder,
  RevealFx,
  revealTiming,
} from "@/components/PixelArt";

const DAILY_LAYERS = ["mouth", "grotto", "fault", "bridge", "vault"] as const;

/* Minimal typed mirror of the server DTOs (public fields only). */
type Armed = {
  phase: "armed";
  attemptId: string;
  ordinal: number;
  mode: string;
  score: number;
  prompt: { ordinal: number; category: string; text: string; scope: string };
  openedAt?: string;
  deadlineAt: string;
  serverNow: string;
  unrecognizedRemaining: number;
  suggestionsRemaining: number;
  suggestion?: { label: string; token: string };
};
type Reveal = {
  outcome: "correct" | "pass" | "timeout" | "unrecognised";
  points: number;
  acceptedAnswer?: { canonical: string; tierLabel: string; explanation?: string };
  unrecognizedMessage?: string;
  otherFinds?: number;
};
type RecapRound = {
  ordinal: number;
  revisionId: string;
  category: string;
  prompt: string;
  outcome: string;
  points: number;
  playerAnswer?: string;
  acceptedCanonical?: string;
  tierLabel?: string;
  explanation?: string;
  commonExample?: string;
  deepCutExample?: string;
  aggregate?: {
    denominator: number;
    thresholdMet: boolean;
    playerAnswerCount?: number;
    playerAnswerPercent?: number;
    mostPicked?: { canonical: string; percent: number };
  };
};
type Recap = {
  gameSlug: string;
  date: string;
  displayNumber: number;
  themeTag: string | null;
  mode: string;
  total: number;
  rounds: RecapRound[];
  rarest?: { canonical: string; tierLabel: string };
  currentStreak: number;
  bestStreak: number;
  nextReset: string;
  acceptedList: { canonical: string; tierLabel: string }[];
  correction?: { note: string; date?: string };
};
type State =
  | ({ phase: "armed" } & Armed)
  | { phase: "resolved"; attemptId: string; ordinal: number; mode: string; score: number; reveal: Reveal; isLast: boolean }
  | { phase: "completed"; attemptId: string; recap: Recap }
  | { phase: "expired"; attemptId: string; mode: string; date: string };

const OUTCOME_BADGE: Record<string, { text: string; cls: string }> = {
  correct: { text: "Found", cls: "found" },
  pass: { text: "Passed", cls: "miss" },
  timeout: { text: "Timed out", cls: "miss" },
  unrecognised: { text: "Answer not recognised", cls: "miss" },
};

/** Headline for an empty dig, by outcome. */
const MISS_TITLE: Record<string, string> = {
  pass: "You passed",
  timeout: "Time’s up",
  unrecognised: "Not recognised",
};

/** E49: one shared network-failure message for any failed fetch. Requests
 *  abort after 15 s so a hung connection can never freeze the UI: the
 *  player gets the standard retry message and can try again. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
async function postJson(url: string, body?: unknown): Promise<Json | null> {
  try {
    const signal =
      typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
        ? AbortSignal.timeout(15_000)
        : undefined;
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    return await res.json();
  } catch {
    return { ok: false, code: "network", message: "Couldn't connect. Try again." };
  }
}

/** E49 retry: one silent retry for network failures only. Every attempt
 *  mutation is idempotent via its requestId, so replaying it is safe. A
 *  flaky mobile connection shouldn't cost a round. */
async function postJsonRetry(url: string, body: unknown): Promise<Json | null> {
  const first = await postJson(url, body);
  if (first && first.ok === false && first.code === "network") {
    await new Promise((r) => setTimeout(r, 600));
    return postJson(url, body);
  }
  return first;
}

/** Short-lived per-round draft key (optional local convenience only). */
function draftKey(attemptId: string, ordinal: number): string {
  return `dk_draft:${attemptId}:${ordinal}`;
}

function newRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fmtDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString([], { day: "numeric", month: "short", timeZone: "UTC" });
}

/** Animated count-up. `delayMs` holds the old value until the dig lands. */
function useCountUp(value: number, delayMs = 0, dur = 450): number {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to) return;
    if (prefersReducedMotion()) {
      setShown(to);
      return;
    }
    let raf = 0;
    const timer = setTimeout(() => {
      const start = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - start) / dur);
        setShown(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delayMs);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      setShown(to);
    };
  }, [value, delayMs, dur]);
  return shown;
}

function TimerRing({ msLeft, totalMs }: { msLeft: number; totalMs: number }) {
  const frac = totalMs > 0 ? Math.max(0, Math.min(1, msLeft / totalMs)) : 0;
  const secs = Math.max(0, Math.ceil(msLeft / 1000));
  const color = frac > 0.5 ? "#34d399" : frac > 0.24 ? "#fbbf24" : "#f87171";
  const urgent = secs <= 5 && msLeft > 0;
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <div className={`timer-ring${urgent ? " urgent" : ""}`} role="timer" aria-label={`Time left: ${secs} seconds`}>
      <svg width="56" height="56" viewBox="0 0 56 56">
        <circle cx="28" cy="28" r={r} fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="5" />
        <circle
          cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth={urgent ? 7 : 5} strokeLinecap="butt"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.1s linear, stroke 0.4s ease" }}
        />
      </svg>
      <span className="tval" style={{ color }} aria-hidden="true">{secs}</span>
    </div>
  );
}

/** Five progress cells: past rounds take their find's tier colour. */
function Dots({ ordinal, roundsDone }: { ordinal: number; roundsDone: Map<number, string> }) {
  return (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => {
        const n = i + 1;
        const done = roundsDone.get(n);
        const t = done && done !== "miss" ? tierInfo(done) : undefined;
        return (
          <span
            key={n}
            className={`dot ${t ? "done" : done ? "miss" : n < ordinal ? "past" : n === ordinal ? "current" : ""}`}
            style={t ? { background: t.color } : undefined}
          />
        );
      })}
    </div>
  );
}

export default function RarityGame({
  date,
  archiveMode,
  meta,
  dailyDescentHref,
}: {
  date?: string;
  archiveMode?: boolean;
  dailyDescentHref?: string;
  /** Archive dates: puzzle info from the server (status only knows today). */
  meta?: { displayNumber: number; themeTag: string | null; themeSubtitle: string | null };
}) {
  const [view, setView] = useState<"loading" | "ready" | "playing" | "unavailable" | "error">("loading");
  const [status, setStatus] = useState<{
    puzzle: { date: string; displayNumber: number; themeTag: string | null; themeSubtitle: string | null } | null;
    streaks: { current: number; best: number };
    nextReset: string;
    attempt: { id: string; phase: string } | null;
    yesterdayContinue: { attemptId: string; date: string } | null;
    archive: { utcDate: string; guestState: string }[];
    plus?: boolean;
  } | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeGood, setNoticeGood] = useState(false);
  const [pending, setPending] = useState(false);
  const [input, setInput] = useState("");
  const [rejectedTerms, setRejectedTerms] = useState<{ attemptId: string; terms: Record<number, string> }>();
  const [msLeft, setMsLeft] = useState(0);
  /* The reveal resolved live in this session plays the dig; a reveal
   * restored by a reload just shows its find. */
  const [liveOrdinal, setLiveOrdinal] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const revealHeadingRef = useRef<HTMLHeadingElement>(null);
  const resolveSent = useRef(false);
  const doneOutcomes = useRef<Map<number, string>>(new Map());
  const lastHue = useRef(225);
  /* Latest state and applier for the wake-from-sleep resync listener. */
  const stateRef = useRef<State | null>(null);
  const applyStateRef = useRef<(s: State) => void>(() => {});
  const timeoutAction = useRef<() => void>(() => {});
  const timedOutRound = useRef<string | null>(null);
  const armedDeadline = state?.phase === "armed" ? state.deadlineAt : null;
  const serverNow = state?.phase === "armed" ? state.serverNow : null;
  const armedRound = state?.phase === "armed" ? `${state.attemptId}:${state.ordinal}` : null;

  /* Animated score: hoisted above the branch returns so hook order stays
   * stable. A live reveal holds the count until the rock breaks. */
  const liveReveal = state?.phase === "resolved" && liveOrdinal === state.ordinal && !prefersReducedMotion();
  const revealT = state?.phase === "resolved"
    ? revealTiming(state.reveal.acceptedAnswer?.tierLabel, state.reveal.outcome === "correct")
    : null;
  const scoreShown = useCountUp(
    state && "score" in state ? state.score : 0,
    liveReveal && revealT ? revealT.text : 0,
    600,
  );
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    if (state?.phase === "resolved" && !window.matchMedia("(pointer: coarse)").matches) {
      revealHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [state?.phase]);

  useEffect(() => {
    (async () => {
      const data = await postJson(`/api/game/rarity/status`);
      if (!data || (data.ok === false && data.code === "network")) {
        // Distinguish "can't reach the server" from "no puzzle today": the
        // former is retryable and must not read as an editorial gap.
        setView("error");
        return;
      }
      if (!data.ok) {
        setView("unavailable");
        return;
      }
      setStatus({ puzzle: data.puzzle, streaks: data.streaks, nextReset: data.nextReset, attempt: data.attempt, yesterdayContinue: data.yesterdayContinue ?? null, archive: data.archive ?? [], plus: data.plus === true });
      // Archive pages never hijack today's ranked attempt: that attempt
      // belongs to the daily screen; the archive shows its own ready card.
      if (!archiveMode && data.attempt && data.attempt.phase !== "expired") {
        const s = await postJson(`/api/attempt/${data.attempt.id}/state`);
        if (s && s.ok) {
          applyStateRef.current(s.state as State);
          setView("playing");
          return;
        }
      }
      setView(data.puzzle || archiveMode ? "ready" : "unavailable");
    })();
  }, [archiveMode]);

  /* Daily rollover on the ready screen: a tab left open across 00:00 UTC
   * should show the new daily by itself. Timers freeze in background tabs,
   * so the focus/visibility listener catches that case too. Never fires
   * mid-attempt: the finish window (E26) owns that boundary. */
  useEffect(() => {
    if (archiveMode) return; // an archive page doesn't change at 00:00 UTC
    if (view !== "ready" && view !== "unavailable") return;
    if (!status) return;
    const due = new Date(status.nextReset).getTime();
    if (Number.isNaN(due)) return;
    const id = setTimeout(() => window.location.reload(), Math.max(1_500, due - Date.now() + 1_500));
    const check = () => {
      if (document.visibilityState === "visible" && Date.now() > due + 2_000) window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [view, status, archiveMode]);

  const applyState = (next: State, animateFind = false) => {
    setState(next);
    stateRef.current = next;
    if (next.phase === "resolved") {
      const o = next.reveal.outcome;
      doneOutcomes.current.set(next.ordinal, o === "correct" ? (next.reveal.acceptedAnswer?.tierLabel ?? "Common") : "miss");
      // A stale "not recognised" warning must not linger under the reveal.
      setNotice("");
      setNoticeGood(false);
      setInput("");
      // Haptic punctuation timed to the strike: a tick for a find, a
      // flourish for the deep ones.
      if (animateFind && o === "correct" && typeof navigator !== "undefined" && "vibrate" in navigator) {
        const tier = next.reveal.acceptedAnswer?.tierLabel;
        const t = revealTiming(tier, true);
        setTimeout(() => {
          try {
            navigator.vibrate?.(tier === "Top find" ? [24, 40, 24, 40, 36] : tier === "Deep cut" ? [20, 30, 20] : 16);
          } catch { /* haptics unavailable */ }
        }, prefersReducedMotion() ? 0 : t.impact);
      }
      try { window.localStorage.removeItem(draftKey(next.attemptId, next.ordinal)); } catch { /* storage unavailable */ }
    }
    if (next.phase === "completed" || next.phase === "expired") {
      setInput("");
      // The recap is the moment the player wants to read from the top; the
      // reveal card above can leave them scrolled past it on small screens.
      if (next.phase === "completed") {
        requestAnimationFrame(() => window.scrollTo({ top: 0 }));
      }
    }
    if (next.phase === "armed") {
      // Draft restore (handoff-optional): typed text survives a reload and is
      // never required for scoring; the server holds the authoritative state.
      let saved = "";
      try { saved = window.localStorage.getItem(draftKey(next.attemptId, next.ordinal)) ?? ""; } catch { /* storage unavailable */ }
      setInput(saved);
      setNotice("");
      setNoticeGood(false);
      // Fallback focus (e.g. after a reload); the Next tap already focuses
      // synchronously where it matters. preventScroll avoids mid-game jumps.
      setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 0);
    }
  };

  // Keep the latest applier reachable from event listeners registered once.
  applyStateRef.current = applyState;

  const start = useCallback(async (replay = false) => {
    setPending(true);
    const data = await postJsonRetry(`/api/game/rarity/start`, {
      ...(date ? { date } : {}),
      mode: archiveMode ? "archive" : "daily",
      ...(replay ? { replay: true } : {}),
    });
    setPending(false);
    if (!data || !data.ok) {
      setNotice(data?.message ?? "Unavailable right now.");
      setNoticeGood(false);
      if (data?.code === "unavailable") setView("unavailable");
      return;
    }
    if (replay && stateRef.current?.attemptId !== data.state.attemptId) {
      doneOutcomes.current.clear();
      setLiveOrdinal(null);
    }
    applyState(data.state as State);
    setView("playing");
  }, [date, archiveMode]);

  const sendResolve = useCallback(
    async (action: "submit" | "pass" | "confirm", value?: string, candidateToken?: string, forState?: Armed) => {
      const st = (forState ?? (state && state.phase === "armed" ? state : null));
      if (!st || resolveSent.current) return null;
      resolveSent.current = true;
      setPending(true);
      const data = await postJsonRetry(`/api/attempt/${st.attemptId}/resolve`, {
        ordinal: st.ordinal, requestId: newRequestId(), action, value, candidateToken,
      });
      setPending(false);
      resolveSent.current = false;
      return data;
    },
    [state],
  );

  const resolve = useCallback(
    async (action: "submit" | "pass" | "confirm", value?: string, candidateToken?: string) => {
      const data = await sendResolve(action, value, candidateToken);
      if (!data) return;
      const rejectedTerm = action === "submit" ? value?.trim() : undefined;
      if (rejectedTerm && state?.phase === "armed" &&
          (data.code === "unrecognised" || data.state?.reveal?.outcome === "unrecognised")) {
        const { attemptId, ordinal } = state;
        setRejectedTerms((previous) => ({
          attemptId,
          terms: { ...(previous?.attemptId === attemptId ? previous.terms : {}), [ordinal]: rejectedTerm },
        }));
      }
      if (data.ok) {
        if (data.state?.phase === "resolved") setLiveOrdinal(data.state.ordinal);
        applyState(data.state, true);
        return;
      }
      // A near-match suggestion always requires an explicit Confirm or Edit
      // within the round deadline (answers doc commitment 1; E50: no global
      // Enter shortcut, the focused control decides).
      if (data.code === "suggestion" && data.state?.suggestion) {
        setNotice("");
        setNoticeGood(false);
        setState(data.state);
        // Desktop: put Enter on Confirm. Touch: keep the input focused so the
        // keyboard stays open and "Edit" is one tap away; the Confirm button
        // is still right there to tap.
        if (typeof window !== "undefined" && !window.matchMedia("(pointer: coarse)").matches) {
          setTimeout(() => confirmRef.current?.focus(), 0);
        }
        return;
      }
      setNotice(data.message ?? "");
      setNoticeGood(false);
      if (data.state) setState(data.state);
    },
    [state, sendResolve],
  );

  timeoutAction.current = () => {
    if (pending || resolveSent.current || !armedRound || timedOutRound.current === armedRound) return;
    timedOutRound.current = armedRound;
    void resolve("submit");
  };

  const advance = useCallback(async () => {
    if (!state || state.phase !== "resolved") return;
    // Keep the persistent input focused inside this tap gesture: on mobile,
    // focus() outside a gesture won't reopen the keyboard, which is why the
    // dock never unmounts (keyboard continuity across rounds).
    inputRef.current?.focus({ preventScroll: true });
    setPending(true);
    const data = await postJsonRetry(`/api/attempt/${state.attemptId}/advance`, {
      resolvedOrdinal: state.ordinal, requestId: newRequestId(),
    });
    setPending(false);
    if (data && data.ok) {
      setNotice("");
      applyState(data.state as State);
    } else {
      // Reload authoritative state before offering another irreversible action.
      const s = await postJson(`/api/attempt/${state.attemptId}/state`);
      if (s && s.ok) setState(s.state as State);
      setNotice(data?.message ?? "Couldn't connect. Try again.");
      setNoticeGood(false);
    }
  }, [state]);

  /* Anchor once per server response. Pending requests must not rewind the clock. */
  useEffect(() => {
    if (!armedDeadline || !serverNow) return;
    const duration = Date.parse(armedDeadline) - Date.parse(serverNow);
    const received = performance.now();
    const tick = () => {
      const left = duration - (performance.now() - received);
      setMsLeft(left);
      if (left <= -300) timeoutAction.current();
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [armedDeadline, serverNow]);

  /* Wake-from-sleep resync: phones freeze timers and tab switching loses
   * clock sync, so when the tab becomes visible again while a round is
   * armed, re-read authoritative state. The server may have finalised a
   * timeout while we were away: the player lands straight on the reveal
   * instead of staring at a stale ring. Typed input is never clobbered. */
  useEffect(() => {
    if (view !== "playing") return;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      const st = stateRef.current;
      if (!st || st.phase !== "armed" || resolveSent.current) return;
      void (async () => {
        const d = await postJson(`/api/attempt/${st.attemptId}/state`);
        if (d?.ok && stateRef.current === st && !resolveSent.current) {
          const next = d.state as State;
          if (next.phase === "armed" && next.ordinal === st.ordinal) {
            // Refresh clock/deadline only; keep the local draft and suggestion.
            setState({ ...next, suggestion: st.suggestion });
          } else {
            applyStateRef.current(next);
          }
        }
      })();
    };
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("focus", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("focus", sync);
    };
  }, [view]);

  /* Keyboard ergonomics (E.50): Enter starts a ready game; Enter advances a
   * reveal. Enter inside the answer input locks the answer (handled there). */
  useEffect(() => {
    if (view !== "ready") return;
    const h = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      // Enter on a focused link or button does that control's job instead.
      if (target && target.closest("a, button, summary, input")) return;
      if (e.key === "Enter" && !pending && !e.isComposing) {
        e.preventDefault();
        void start();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [view, start, pending]);

  useEffect(() => {
    if (state?.phase !== "resolved") return;
    const h = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("a, button, summary")) return;
      if (e.key === "Enter" && !pending && !e.isComposing) {
        e.preventDefault();
        void advance();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [state?.phase, advance, pending]);

  if (view === "loading") return <LoadingCard label="Loading today's puzzle…" />;

  if (view === "error") {
    return (
      <div className="card screen-in" role="status">
        <HeroArt size={62} tone="dim" className="hero-art-card" />
        <h1>Couldn&rsquo;t connect</h1>
        <p>The server didn&rsquo;t answer. Your progress is safe on the server, so nothing is lost. Retry when you&rsquo;re back online.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="primary" onClick={() => window.location.reload()}>Retry</button>
          <a className="btn" href="/rarity/practice">Try practice</a>
        </p>
      </div>
    );
  }

  if (view === "unavailable") {
    return (
      <div className="card screen-in" role="status">
        <ExpeditionScene room="mouth" className="cave-masthead-art" />
        <h1>Today&rsquo;s dig isn&rsquo;t ready yet</h1>
        <p>Today’s ranked puzzle is unavailable. Daily Descent has a fresh cave you can play unranked.</p>
        <div className="game-actions">
          <a className="btn primary" href={dailyDescentHref ?? "/rarity/hunt"}>{dailyDescentHref ? "Play Daily Descent" : "Try Relic Hunt"}</a>
          <a className="btn" href="/rarity/practice">Try practice</a>
          <a className="btn" href="/rarity/archive">Browse the archive</a>
        </div>
      </div>
    );
  }

  if (view === "ready") {
    // Archive pages describe the archived date (server-supplied), never
    // today's puzzle: the two can differ, and today may not even exist yet.
    const p = archiveMode ? meta : status!.puzzle;
    const chipDate = archiveMode ? date : status!.puzzle?.date;
    // First visit on this browser: no streak history and nothing started.
    const firstRun = !archiveMode && !status!.attempt && status!.streaks.best === 0;
    const streak = status!.streaks.current;
    return (
      <div className="hero screen-in">
        <ExpeditionScene room="stair" className="cave-masthead-art" />
        <span className="puzzle-chip">
          {p ? (
            <>
              <strong>Puzzle #{p.displayNumber}</strong>
              <span aria-hidden="true">·</span>
              <span>{chipDate}</span>
              {p.themeSubtitle && <><span aria-hidden="true">·</span><span>{p.themeSubtitle}</span></>}
            </>
          ) : (
            <strong>{date}</strong>
          )}
        </span>
        <h1 className="grad-text">
          {archiveMode ? "Archive Dig" : "Daily Dig"}
        </h1>
        <p style={{ fontSize: "1.1rem", maxWidth: "34em" }}>
          Five prompts, one correct answer per dig. <strong>Rarer answers are buried deeper and score more.</strong> Find up to 500 points of loot.
        </p>

        {firstRun ? (
          <section className="card onboard" aria-labelledby="onboard-title">
            <h2 id="onboard-title">How it works</h2>
            <ol className="onboard-steps">
              <li><span className="n" aria-hidden="true">1</span><span>Read the prompt. You have <strong>25 seconds</strong> to type <strong>one</strong> correct answer.</span></li>
              <li><span className="n" aria-hidden="true">2</span><span>Any correct answer scores. A less obvious one is buried deeper and <strong>scores more</strong>.</span></li>
              <li><span className="n" aria-hidden="true">3</span><span>Not sure? <strong>Pass</strong>. Every round reveals a great answer either way.</span></li>
            </ol>
            <TierLadder compact />
          </section>
        ) : (
          <div className="feature-row">
            <span className="feature-pill">
              <PixelSprite sprite={SPRITES.clock} size={13} /> 25s per round
            </span>
            <span className="feature-pill">
              <PixelSprite sprite={SPRITES.pencil} size={13} /> Type it
            </span>
            <span className="feature-pill">
              <PixelSprite sprite={SPRITES.lock} size={13} /> No spoilers
            </span>
            <span className="feature-pill">
              <PixelSprite sprite={SPRITES.gem} size={13} /> Rare finds
            </span>
          </div>
        )}

        <div className="game-actions">
          <button className="primary" onClick={() => void start()} disabled={pending} style={{ fontSize: "clamp(0.78rem, 4.2vw, 0.95rem)", padding: "16px 26px", maxWidth: "100%" }}>
            {pending
              ? "Loading…"
              : archiveMode
                ? "Play this archive date"
                : status!.attempt
                  ? status!.attempt.phase === "completed" ? "View today’s result" : "Continue"
                  : "Start today’s game"}
          </button>
          {!archiveMode && <a className="btn" href="/rarity/practice">Try practice</a>}
        </div>
        <p className="announce" aria-live="polite">{notice}</p>
        {!archiveMode && status!.yesterdayContinue && (
          <p style={{ margin: "0 0 12px" }}>
            <button
              className="linky"
              onClick={async () => {
                // E26: yesterday's ranked daily is inside its finish window.
                setPending(true);
                const s = await postJson(`/api/attempt/${status!.yesterdayContinue!.attemptId}/state`);
                setPending(false);
                if (s && s.ok) {
                  applyState(s.state as State);
                  setView("playing");
                } else {
                  setNotice(s?.message ?? "Couldn't connect. Try again.");
                  setNoticeGood(false);
                }
              }}
              disabled={pending}
            >
              Finish yesterday&rsquo;s puzzle (it closes at 00:30 UTC)
            </button>
          </p>
        )}
        {!archiveMode && (streak > 0 || status!.streaks.best > 0) && (
          <div className="streaks">
            {streak > 0 && (
              <span className="streak-pill">
                <Flame size={13} className="streak-sprite" />
                {streak}-day streak: keep it alive
              </span>
            )}
            {status!.streaks.best > 0 && (
              <span className="streak-pill">
                <PixelSprite sprite={SPRITES.trophy} size={13} className="streak-sprite" />
                Best: {status!.streaks.best}
              </span>
            )}
          </div>
        )}
        {archiveMode ? (
          <p className="muted small">
            Unranked practice: this run never affects your streak or today&rsquo;s score.{" "}
            <a href="/rarity/archive">All archive dates</a>
          </p>
        ) : (
          <p className="muted small">
            New puzzle in <Countdown toIso={status!.nextReset} compact />, at 00:00 UTC.{" "}
            <a href="/rarity/how-to-play">How to play</a>
          </p>
        )}
      </div>
    );
  }

  if (!state) return <LoadingCard label="Loading today's puzzle…" />;

  if (state.phase === "expired") {
    return (
      <div className="card screen-in" role="status">
        <HeroArt size={58} tone="dim" className="hero-art-card" />
        <h1>Time expired</h1>
        <p>This ranked run closed before it was finished, so it&rsquo;s saved as incomplete. You can still play the date unranked.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="btn primary" href={`/rarity/archive/${state.date}`}>Play it unranked</a>
          <a className="btn" href="/rarity">Daily Dig</a>
        </p>
      </div>
    );
  }

  if (state.phase === "armed" || state.phase === "resolved") {
    const armed = state.phase === "armed";
    // The reveal keeps the round's category colour (the reveal DTO has no
    // category; an empty-string hue used to tint it red).
    if (armed) lastHue.current = categoryHue(state.prompt.category);
    const hue = lastHue.current;
    const r = armed ? null : state.reveal;
    const found = r?.outcome === "correct";
    const tier = r?.acceptedAnswer?.tierLabel;
    const info = tierInfo(tier);
    const isTop = tier === "Top find";
    const instant = !liveReveal;
    const timing = revealTiming(tier, found);
    const shake = !instant && found
      ? isTop ? "shake-hard" : tier === "Deep cut" ? "shake-soft" : ""
      : "";
    const totalMs = armed
      ? Date.parse(state.deadlineAt) - Date.parse(state.openedAt ?? state.serverNow)
      : 0;
    const tab = armed ? undefined : -1; // hidden dock controls leave the tab order
    const triesUsed = armed ? 3 - state.unrecognizedRemaining : 0;
    const layer = DAILY_LAYERS[state.ordinal - 1] ?? DAILY_LAYERS[0];
    return (
      <div
        className={`card${shake ? ` ${shake}` : ""}`}
        style={{
          ["--accent-h" as string]: hue,
          ["--t-impact" as string]: instant ? "0ms" : `${timing.impact}ms`,
          ["--t-text" as string]: instant ? "0ms" : `${timing.text}ms`,
        }}
      >
        <div className="round-head">
          <div className="round-meta">
            <span className="badge cat">Round {state.ordinal} of 5</span>
            {armed ? (
              <span className="badge tier">{state.prompt.category}</span>
            ) : found && tier ? (
              <TierBadge tier={tier} />
            ) : (
              <span className={`badge ${OUTCOME_BADGE[r!.outcome]!.cls}`}>{OUTCOME_BADGE[r!.outcome]!.text}</span>
            )}
          </div>
          <div className="round-score" key={`score-${state.score}`} aria-label={`Score: ${state.score} points`}>
            <PixelSprite sprite={SPRITES.pick} size={16} className="score-sprite" />
            <span aria-hidden="true">{scoreShown}</span><span className="pts" aria-hidden="true">pts</span>
          </div>
        </div>
        <Dots ordinal={state.ordinal} roundsDone={doneOutcomes.current} />
        {state.mode === "daily" && (
          <div className="daily-layer">
            <ExpeditionScene room={layer} className="daily-layer-art" />
            <span>Cave layer {state.ordinal} of 5 · {EXPEDITION_ROOMS[layer].title}</span>
          </div>
        )}
        {/* Chase meter: progress toward the 500-point day (decorative). */}
        <div className="score-meter" aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.min(1, scoreShown / 500)})` }} />
        </div>
        {armed && (
          <div className="timerwrap">
            <TimerRing msLeft={msLeft} totalMs={totalMs} />
            {triesUsed > 0 ? (
              <span className="tries" aria-label={`${state.unrecognizedRemaining} unrecognised ${state.unrecognizedRemaining === 1 ? "entry" : "entries"} left before your next entry is final`}>
                {Array.from({ length: 3 }, (_, i) => (
                  <i key={i} className={i < triesUsed ? "used" : ""} aria-hidden="true" />
                ))}
                <span aria-hidden="true">
                  {state.unrecognizedRemaining > 0
                    ? `${state.unrecognizedRemaining} more ${state.unrecognizedRemaining === 1 ? "try" : "tries"}`
                    : "Next entry is final"}
                </span>
              </span>
            ) : (
              <span className="muted small">One answer. Rarer scores more.</span>
            )}
          </div>
        )}
        {armed ? (
          <div className="prompt-block" key={`round-${state.ordinal}`}>
            <h1 id="round-prompt">{state.prompt.text}</h1>
            <p className="muted small" id="round-scope">{state.prompt.scope}</p>
          </div>
        ) : (
          <>
            <div
              className={`reveal-card${found ? " tiered" : " miss-card"}${isTop ? " topfind" : ""}${(info?.depth ?? 0) >= 4 ? " d4" : ""}`}
              key={`reveal-${state.ordinal}`}
              style={{ "--tier": info?.color ?? "#475569", "--tier-light": info?.light ?? "#e2e8f0" } as React.CSSProperties}
            >
              <DigScene tier={tier} correct={found} seed={`${state.attemptId}:${state.ordinal}`} instant={instant} />
              {r!.acceptedAnswer ? (
                <div className="reveal-text">
                  <div className="reveal-head">
                    <h1 className="reveal-name" tabIndex={-1} ref={revealHeadingRef}>{r!.acceptedAnswer.canonical}</h1>
                    {r!.points > 0 && <span className="points-fly">+{r!.points}</span>}
                  </div>
                  <div className="reveal-tags">
                    <TierBadge tier={r!.acceptedAnswer.tierLabel} />
                    {(tier === "Deep cut" || tier === "Top find") && (
                      <span className="collect-chip">
                        <PixelSprite sprite={SPRITES.chest} size={12} /> Collected
                      </span>
                    )}
                  </div>
                  <DepthGauge tier={tier} />
                  {info && (
                    <p className="depth-label">
                      Depth {info.depth} of 5: {info.layer}
                    </p>
                  )}
                  {r!.acceptedAnswer.explanation && (
                    <p className="muted small reveal-fact">{r!.acceptedAnswer.explanation}</p>
                  )}
                  {r!.otherFinds !== undefined && (
                    <p className="small">
                      {r!.otherFinds === 0
                        ? "No other completed dig has found this yet."
                        : `${r!.otherFinds} other completed ${r!.otherFinds === 1 ? "dig has" : "digs have"} found this so far.`}
                    </p>
                  )}
                </div>
              ) : (
                <div className="reveal-text">
                  <h1 className="reveal-name" tabIndex={-1} ref={revealHeadingRef}>{MISS_TITLE[r!.outcome] ?? "No find"}</h1>
                  <p className="muted small">No accepted answer locked.</p>
                  <p className="muted small">Common answers unlock in your end-of-dig review.</p>
                  {r!.unrecognizedMessage && <p className="muted small">{r!.unrecognizedMessage}</p>}
                </div>
              )}
            </div>
            <p className="announce" aria-live="polite">{notice || r!.unrecognizedMessage}</p>
            <button className="primary" disabled={pending} onClick={advance} style={{ width: "100%", fontSize: "1rem" }}>
              {state.isLast ? "View results →" : "Next →"}
            </button>
          </>
        )}

        {/* Persistent answer dock: stays mounted for the whole attempt so the
         * mobile keyboard never closes between rounds; only visually hidden
         * while the reveal is up (clip-path, not display:none, so focus
         * survives). Focusable controls inside leave the tab order when hidden. */}
        <div className={`answer-dock${armed ? "" : " dock-hidden"}`}>
          <label htmlFor="answer" className="small muted">
            <PixelSprite
              sprite={SPRITES.pick}
              size={14}
              className={`dock-mascot${armed && pending ? " winding" : armed && input.trim() ? " typing" : ""}`}
            />{" "}
            Your answer
          </label>
          <input
            id="answer"
            ref={inputRef}
            type="text"
            autoComplete="off"
            autoCapitalize="on"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={140}
            placeholder="Type your answer"
            value={input}
            tabIndex={tab}
            aria-describedby={armed ? "round-prompt round-scope" : undefined}
            onChange={(e) => {
              setInput(e.target.value);
              // Optional local draft: convenience only, never required for scoring.
              if (state.phase === "armed") {
                try { window.localStorage.setItem(draftKey(state.attemptId, state.ordinal), e.target.value); } catch { /* storage unavailable */ }
              }
            }}
            onKeyDown={(e) => {
              // Enter commits an IME candidate (e.g. Japanese input); it must
              // not also lock the answer. Only a real Enter submits.
              if (e.key === "Enter" && !(e.nativeEvent as KeyboardEvent).isComposing) {
                e.preventDefault();
                // Only submits while a round is armed (the dock is hidden but
                // still focused during a reveal). Empty lock is never an
                // intentional skip: Pass exists for that.
                if (armed && input.trim()) void resolve("submit", input);
              }
            }}
            readOnly={pending} /* readOnly keeps focus; disabled would blur */
          />
          <p className="enter-hint" aria-hidden="true">
            <kbd>Enter</kbd> locks · Pass to skip
          </p>
          <p className={`announce${noticeGood ? " good" : ""}`} aria-live="assertive">{notice}</p>
          {armed && notice && msLeft <= 0 && (
            <button className="secondary" type="button" disabled={pending} onClick={() => resolve("submit")}>Check round result</button>
          )}
          {armed && state.suggestion && (
            <div className="suggest-box">
              <p style={{ margin: "0 0 8px" }}>
                Did you mean <strong>{state.suggestion.label}</strong>? Confirm or edit before the timer runs out.
              </p>
              <button
                ref={confirmRef}
                className="primary"
                onClick={() => resolve("confirm", input, state.suggestion!.token)}
                disabled={pending}
                tabIndex={tab}
              >
                Confirm
              </button>{" "}
              <button
                className="secondary"
                onClick={() => { setState({ ...state, suggestion: undefined }); inputRef.current?.focus(); }}
                tabIndex={tab}
              >
                Edit
              </button>
            </div>
          )}
          <div style={{ display: "flex", gap: 12, marginTop: 14 }}>
            <button className="primary" disabled={pending || !input.trim()} onClick={() => resolve("submit", input)} tabIndex={tab} style={{ flex: 1 }}>
              {pending && armed ? "Digging…" : "Lock answer"}
            </button>
            <button className="secondary" disabled={pending} onClick={() => resolve("pass")} tabIndex={tab}>Pass</button>
          </div>
        </div>
      </div>
    );
  }

  /* Completed: recap */
  return (
    <Recap
      recap={state.recap}
      attemptId={state.attemptId}
      rejectedTerms={rejectedTerms?.attemptId === state.attemptId ? rejectedTerms.terms : undefined}
      nextArchiveDate={status?.archive.find((entry) => entry.utcDate !== state.recap.date && ["none", "expired"].includes(entry.guestState))?.utcDate}
      plus={status?.plus === true}
      practiceAgain={archiveMode && status?.plus === true}
      onPracticeAgain={() => void start(true)}
      pending={pending}
    />
  );
}

function Recap({
  recap,
  attemptId,
  rejectedTerms,
  nextArchiveDate,
  plus,
  practiceAgain,
  onPracticeAgain,
  pending,
}: {
  recap: Recap;
  attemptId: string;
  rejectedTerms?: Record<number, string>;
  nextArchiveDate?: string;
  plus: boolean;
  practiceAgain?: boolean;
  onPracticeAgain?: () => void;
  pending?: boolean;
}) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareText, setShareText] = useState<string | null>(null);
  const [comparison, setComparison] = useState(false);
  const [shareMsg, setShareMsg] = useState("");
  const [sharing, setSharing] = useState(false);
  const [reportFor, setReportFor] = useState<number | null>(null);
  const [chest, setChest] = useState<number | null>(null);
  const recapHeadingRef = useRef<HTMLHeadingElement>(null);
  // The total counts up after the haul has landed.
  const total = useCountUp(recap.total, 0, 1100);
  const daily = recap.mode !== "archive";
  const allFound = recap.rounds.length === 5 && recap.rounds.every((r) => r.outcome === "correct");
  const perfect = recap.total === 500;
  const celebrate = recap.total >= 300 || allFound;
  const milestone = daily && [3, 7, 14, 30, 50, 100, 365].includes(recap.currentStreak);

  useEffect(() => {
    recapHeadingRef.current?.focus({ preventScroll: true });
  }, [attemptId]);

  useEffect(() => {
    // Collection size for the come-back panel (private to this guest).
    void postJson("/api/collection").then((d) => {
      if (d && d.ok && Array.isArray(d.items)) setChest(d.items.length);
    });
  }, []);

  const createShare = async () => {
    setSharing(true);
    const data = await postJson(`/api/attempt/${attemptId}/share`, { comparison });
    setSharing(false);
    if (!data || !data.ok) {
      setShareMsg(data?.message ?? "Couldn't create the link. Try again.");
      return;
    }
    setShareUrl(data.url);
    setShareText(data.text);
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (typeof nav.share === "function") {
      setShareMsg("Share link created.");
      // A dismissed share sheet is not an error; the copy button stays.
      await nav.share({ text: data.text }).catch(() => {});
      return;
    }
    const copied = await navigator.clipboard?.writeText(data.text).then(() => true, () => false);
    setShareMsg(copied ? "Share link created. Result copied, paste it anywhere." : "Share link created.");
  };
  const copyShare = async () => {
    if (!shareText) return;
    const ok = await navigator.clipboard?.writeText(shareText).then(() => true, () => false);
    setShareMsg(ok ? "Copied result." : "Copy failed. Select the text below instead.");
  };

  return (
    <div className="screen-in">
      <div className={`card recap-hero${celebrate ? " celebrate" : ""}`}>
        {/* Big day: a gold shower once the haul has landed. */}
        {celebrate && <RevealFx tier="Top find" correct seed={`recap:${recap.date}:${recap.displayNumber}`} delayMs={950} />}
        <h1 className="recap-kicker" tabIndex={-1} ref={recapHeadingRef}>
          Dig #{recap.displayNumber} · {fmtDate(recap.date)} · {daily ? "Daily" : "Archive (unranked)"}
        </h1>
        <div
          className="haul"
          role="img"
          aria-label={`Your haul: ${recap.rounds.map((r) => (r.outcome === "correct" ? (r.tierLabel ?? "Found") : "no find")).join(", ")}`}
        >
          {recap.rounds.map((r, i) => {
            const t = r.outcome === "correct" ? tierInfo(r.tierLabel) : undefined;
            return (
              <span
                key={r.ordinal}
                className={`haul-slot${t ? " found" : ""}`}
                style={{ "--tier": t?.color ?? "#475569", "--i": i } as React.CSSProperties}
              >
                <span className="haul-n" aria-hidden="true">{r.ordinal}</span>
                <TierArt tier={r.tierLabel} miss={!t} size={t ? 30 : 26} />
              </span>
            );
          })}
        </div>
        <div className="total-hero grad-text">{total}</div>
        <div className="total-sub">out of 500</div>
        <p className="day-title">{dayTitle(recap.total)}</p>
        {allFound && (
          <p className="perfect-badge" style={{ marginLeft: 8 }}>
            <PixelSprite sprite={perfect ? SPRITES.crown : SPRITES.spark} size={14} />
            {perfect ? "Perfect run!" : "All five answers accepted"}
          </p>
        )}
        {recap.rarest && (
          <p className="rarest-line">
            <span>Your rarest find:</span>
            <strong>{recap.rarest.canonical}</strong>
            <TierBadge tier={recap.rarest.tierLabel} withArt />
          </p>
        )}
        {recap.correction && (
          <p className="muted small" role="note" style={{ marginTop: 10 }}>
            <strong>Correction{recap.correction.date ? ` (${recap.correction.date})` : ""}:</strong>{" "}
            {recap.correction.note}
          </p>
        )}

        {daily ? (
          <>
            {milestone && (
              <p className="perfect-badge" style={{ marginTop: 12 }}>
                <Flame size={12} /> {recap.currentStreak}-day streak!
              </p>
            )}
            <div className="comeback" aria-label="Come back tomorrow">
              <div className="cb-cell">
                <PixelSprite sprite={SPRITES.clock} size={18} />
                <span className="cb-big"><Countdown toIso={recap.nextReset} /></span>
                <span className="cb-label">next puzzle</span>
              </div>
              <div className={`cb-cell${recap.currentStreak > 1 ? " hot" : ""}`}>
                <Flame size={16} />
                <span className="cb-big"><span className="streak-up">{recap.currentStreak}</span></span>
                <span className="cb-label">day streak</span>
                {recap.bestStreak > recap.currentStreak && <span className="cb-label">best {recap.bestStreak}</span>}
              </div>
              <a className="cb-cell" href="/rarity/collection" style={{ textDecoration: "none", color: "inherit" }}>
                <PixelSprite sprite={chest ? SPRITES.chestOpen : SPRITES.chest} size={20} />
                <span className="cb-big">{chest ?? "–"}</span>
                <span className="cb-label">{chest === 1 ? "find" : "finds"} in your chest</span>
              </a>
            </div>
            <p className="small"><a href="/rarity/stats">Open your weekly dig journal</a></p>
          </>
        ) : (
          <p className="muted small" style={{ marginTop: 14 }}>
            Unranked practice: it never touches your streak or today&rsquo;s score.
          </p>
        )}
        {practiceAgain && (
          <p style={{ marginTop: 14 }}>
            <button className="primary" onClick={onPracticeAgain} disabled={pending}>
              <PixelSprite sprite={SPRITES.spark} size={13} className="streak-sprite" /> Practice again
            </button>
          </p>
        )}
        {!daily && !practiceAgain && (
          <p className="plus-nudge">
            <PixelSprite sprite={SPRITES.lock} size={14} />
            <span>Free plays each archive date once. <a href="/plus">Deep Pick+ replays any date, any time.</a></span>
          </p>
        )}
        <div className="game-actions">
          {nextArchiveDate && <a className="btn" href={`/rarity/archive/${nextArchiveDate}`}>Play another puzzle</a>}
          <a className="btn" href="/rarity/hunt">Relic Hunt</a>
          <a className="btn" href="/rarity/duel">Two-player duel</a>
          <a className="btn" href="/rarity/practice">Training Dig</a>
        </div>
      </div>

      <section className="card" aria-labelledby="share-title">
        <h2 id="share-title" style={{ marginTop: 0 }}>Share your dig</h2>
        <p className="muted small">Your score and five tier squares. Never the prompts or your answers.</p>
        <label className="small" style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={comparison}
            onChange={(e) => setComparison(e.target.checked)}
          />
          Let friends compare round by round after they finish this puzzle
        </label>
        <div className="share-actions">
          <button className="primary" onClick={createShare} disabled={sharing}>
            {sharing ? "Creating link…" : "Share result"}
          </button>
          {shareText && <button className="secondary" onClick={copyShare}>Copy result</button>}
        </div>
        <p className="announce good" aria-live="polite">{shareMsg}</p>
        {shareText && <pre className="share-preview" aria-label="Share text">{shareText}</pre>}
        {shareUrl && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            Your link: <a href={shareUrl}>{shareUrl.replace(/^https?:\/\//, "")}</a>
          </p>
        )}
      </section>

      <section className="card" aria-labelledby="rounds-title">
        <h2 id="rounds-title" style={{ marginTop: 0 }}>Round by round</h2>
        <div className="marks">
          {recap.rounds.map((r) => (
            <div
              key={r.ordinal}
              className={`mark-row casc ${r.outcome === "correct" ? "hit" : "missed"}`}
              style={{ animationDelay: `${120 + (r.ordinal - 1) * 70}ms` }}
            >
              <span className="mark-num">{r.ordinal}</span>
              <span className="mark-meta">
                {r.outcome === "correct" && r.tierLabel ? (
                  <TierBadge tier={r.tierLabel} />
                ) : (
                  <span className={`badge ${OUTCOME_BADGE[r.outcome]?.cls ?? "miss"}`}>
                    {OUTCOME_BADGE[r.outcome]?.text ?? r.outcome}
                  </span>
                )}
                <span className="muted small">{r.category}</span>
              </span>
              <span className="mark-points">{r.points > 0 ? `+${r.points}` : "0"}</span>
            </div>
          ))}
        </div>
        <details>
          <summary>Review answers</summary>
          {recap.rounds.map((r) => (
            <div key={r.ordinal} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
              <p><strong>{r.ordinal}. {r.prompt}</strong> <span className="muted small">({r.category})</span></p>
              <p className="small">
                {r.outcome === "correct"
                  ? <>You: <strong>{r.acceptedCanonical}</strong> · {r.tierLabel}{r.explanation ? <>. {r.explanation}</> : null}</>
                  : (
                    <>
                      {OUTCOME_BADGE[r.outcome]?.text ?? r.outcome}.
                      {r.commonExample ? <> An editorial example: <strong>{r.commonExample}</strong>.</> : null}
                    </>
                  )}
              </p>
              {r.aggregate?.playerAnswerCount !== undefined && (
                <p className="small" style={{ margin: "4px 0 0" }}>
                  Your answer: {r.aggregate.playerAnswerCount} completed ranked Daily Dig{" "}
                  {r.aggregate.playerAnswerCount === 1 ? "find" : "finds"} on this puzzle round so far
                  {" "}(including yours).
                </p>
              )}
              {r.aggregate?.playerAnswerPercent !== undefined && (
                <p className="small muted" style={{ margin: "4px 0 0" }}>
                  {r.aggregate.playerAnswerPercent}% of correct responses on this round picked it.
                </p>
              )}
              {r.aggregate?.mostPicked && r.aggregate.mostPicked.canonical !== r.acceptedCanonical && (
                <p className="small muted" style={{ margin: "4px 0 0" }}>
                  Most picked by players: {r.aggregate.mostPicked.canonical} ({r.aggregate.mostPicked.percent}%)
                </p>
              )}
              {r.deepCutExample && r.outcome !== "correct" && (
                <p className="small muted">A deeper cut: {r.deepCutExample}</p>
              )}
              <button className="linky" onClick={() => setReportFor(reportFor === r.ordinal ? null : r.ordinal)}>
                Suggest a missing answer or correction
              </button>
              {reportFor === r.ordinal && <ReportForm round={r} rejectedTerm={rejectedTerms?.[r.ordinal]} />}
            </div>
          ))}
          <details>
            <summary>Full accepted list ({recap.acceptedList.length})</summary>
            <ul>
              {recap.acceptedList.map((a, i) => (
                <li key={i}>{a.canonical} · <span className="muted small">{a.tierLabel}</span></li>
              ))}
            </ul>
          </details>
        </details>
        {daily && (
          plus ? (
            <p className="plus-nudge">
              <PixelSprite sprite={SPRITES.trophy} size={14} />
              <span>Deep Pick+: <a href="/rarity/stats">see how today moved your stats</a>.</span>
            </p>
          ) : (
            <p className="plus-nudge">
              <PixelSprite sprite={SPRITES.lock} size={14} />
              <span>Want more? <a href="/plus">Deep Pick+</a> adds unlimited archive practice and a stats dashboard. The daily stays free.</span>
            </p>
          )
        )}
      </section>
      <p className="muted small recap-links">
        <a href="/rarity/how-to-play">How to play</a>
        <a href="/rarity/collection">Collection</a>
        <a href="/rarity/archive">Archive</a>
        <a href="/privacy">Privacy</a>
      </p>
    </div>
  );
}

function ReportForm({ round, rejectedTerm }: { round: RecapRound; rejectedTerm?: string }) {
  const id = useId();
  const [kind, setKind] = useState<ReportKind>(
    round.acceptedCanonical ? "wrong_match" : rejectedTerm || round.outcome === "unrecognised" ? "missing_answer" : "other",
  );
  const [answer, setAnswer] = useState(round.acceptedCanonical ? "" : rejectedTerm ?? round.playerAnswer ?? "");
  const [matchedAnswer, setMatchedAnswer] = useState(round.acceptedCanonical ?? "");
  const [reason, setReason] = useState("");
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  return (
    <form
      className="card plain answer-report"
      onSubmit={async (e) => {
        e.preventDefault();
        if (sending || sent) return;
        setSending(true);
        const data = await postJson("/api/report", {
          revisionId: round.revisionId, kind, proposedAnswer: answer, reason, supportingUrl: url || undefined,
          matchedAnswer: kind === "wrong_match" ? matchedAnswer : undefined,
        });
        setSending(false);
        if (data?.ok) setSent(true);
        setMsg(data?.ok ? "Thanks, sent for editorial review." : (data?.message ?? "Couldn't send. Try again."));
      }}
    >
      <label className="small muted" htmlFor={`${id}-kind`}>What went wrong?</label>
      <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
        <option value="missing_answer">A valid answer was rejected</option>
        <option value="wrong_match">My answer matched the wrong thing</option>
        <option value="other">Another correction</option>
      </select>
      <label className="small muted" htmlFor={`${id}-answer`}>{kind === "other" ? "Answer or term" : "What you entered"}</label>
      <input id={`${id}-answer`} type="text" value={answer} onChange={(e) => setAnswer(e.target.value)} required maxLength={120} />
      {kind === "wrong_match" && (
        <>
          <label className="small muted" htmlFor={`${id}-matched`}>Answer Deep Pick showed</label>
          <input id={`${id}-matched`} type="text" value={matchedAnswer} onChange={(e) => setMatchedAnswer(e.target.value)} required maxLength={120} />
        </>
      )}
      <label className="small muted" htmlFor={`${id}-reason`}>{kind === "wrong_match" ? "What you meant" : "Why it should count or what to correct"}</label>
      <input id={`${id}-reason`} type="text" value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={500} />
      <label className="small muted" htmlFor={`${id}-url`}>Supporting link (optional)</label>
      <input id={`${id}-url`} type="url" value={url} onChange={(e) => setUrl(e.target.value)} maxLength={500} />
      <button className="primary" type="submit" disabled={sending || sent}>{sent ? "Sent" : sending ? "Sending…" : "Send report"}</button>
      <p className="announce" aria-live="polite">{msg}</p>
    </form>
  );
}
