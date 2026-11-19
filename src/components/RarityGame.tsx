"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { categoryHue, TIER_ACCENTS } from "@/lib/theme";
import Countdown from "@/components/Countdown";
import { HeroArt, PixelSprite, SPRITES, RevealFx, tierSprite } from "@/components/PixelArt";

/* Minimal typed mirror of the server DTOs (public fields only). */
type Armed = {
  phase: "armed";
  attemptId: string;
  ordinal: number;
  mode: string;
  score: number;
  prompt: { ordinal: number; category: string; text: string; scope: string };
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
  exampleOnMiss?: string;
  unrecognizedMessage?: string;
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

/** E49: one shared network-failure message for any failed fetch. Requests
 *  abort after 15 s so a hung connection can never freeze the UI — the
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

/** E49 retry: one silent retry for network failures only — every attempt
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
function fmtLocal(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Animated count-up for the score display. */
function useCountUp(value: number): number {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const from = prev.current;
    const to = value;
    prev.current = value;
    if (from === to) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setShown(to);
      return;
    }
    const start = performance.now();
    const dur = 450;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      setShown(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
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
          cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth={urgent ? 7 : 5} strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.1s linear, stroke 0.4s ease" }}
        />
      </svg>
      <span className="tval" style={{ color }} aria-hidden="true">{secs}</span>
    </div>
  );
}

function Dots({ ordinal, roundsDone }: { ordinal: number; roundsDone: Map<number, string> }) {
  return (
    <div className="dots" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => {
        const n = i + 1;
        return (
          <span
            key={n}
            className={`dot ${n < ordinal ? (roundsDone.has(n) ? "done" : "miss") : n === ordinal ? "current" : ""}`}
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
}: {
  date?: string;
  archiveMode?: boolean;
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
    plus?: boolean;
  } | null>(null);
  const [state, setState] = useState<State | null>(null);
  const [notice, setNotice] = useState("");
  const [noticeGood, setNoticeGood] = useState(false);
  const [pending, setPending] = useState(false);
  const [input, setInput] = useState("");
  const [msLeft, setMsLeft] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const resolveSent = useRef(false);
  const doneOutcomes = useRef<Map<number, string>>(new Map());
  /* Latest state and applier for the wake-from-sleep resync listener. */
  const stateRef = useRef<State | null>(null);
  const applyStateRef = useRef<(s: State) => void>(() => {});
  /* Animated score — hoisted above the branch returns so hook order stays stable. */
  const scoreShown = useCountUp(state && "score" in state ? state.score : 0);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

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
      setStatus({ puzzle: data.puzzle, streaks: data.streaks, nextReset: data.nextReset, attempt: data.attempt, yesterdayContinue: data.yesterdayContinue ?? null, plus: data.plus === true });
      // Archive pages never hijack today's ranked attempt — that attempt
      // belongs to the daily screen; the archive shows its own ready card.
      if (!archiveMode && data.attempt && data.attempt.phase !== "expired") {
        const s = await postJson(`/api/attempt/${data.attempt.id}/state`);
        if (s && s.ok) {
          const st = s.state as State;
          if (st.phase === "armed") {
            // Reload mid-round: restore any locally saved draft.
            let saved = "";
            try { saved = window.localStorage.getItem(draftKey(st.attemptId, st.ordinal)) ?? ""; } catch { /* storage unavailable */ }
            setInput(saved);
          }
          setState(st);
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
   * mid-attempt — the finish window (E26) owns that boundary. */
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

  const applyState = (next: State) => {
    setState(next);
    stateRef.current = next;
    if (next.phase === "resolved") {
      const o = next.reveal.outcome;
      doneOutcomes.current.set(next.ordinal, o);
      if (o === "correct") setNoticeGood(true);
      setInput("");
      // Light haptic punctuation: a tick for a find, a flourish for a Top find.
      if (o === "correct" && typeof navigator !== "undefined" && "vibrate" in navigator) {
        const tier = next.reveal.acceptedAnswer?.tierLabel;
        try {
          navigator.vibrate?.(tier === "Top find" ? [24, 40, 24, 40, 36] : tier === "Deep cut" ? [20, 30, 20] : 16);
        } catch { /* haptics unavailable */ }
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
      // never required for scoring — the server holds the authoritative state.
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
      if (data.ok) {
        applyState(data.state);
        return;
      }
      // A near-match suggestion always requires an explicit Confirm or Edit
      // within the round deadline (answers doc commitment 1; E50: no global
      // Enter shortcut — the focused control decides).
      if (data.code === "suggestion" && data.state?.suggestion) {
        setNotice("");
        setNoticeGood(false);
        setState(data.state);
        // Desktop: put Enter on Confirm. Touch: keep the input focused so the
        // keyboard stays open and "Edit" is one tap away — the Confirm button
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

  /* Local timer display; the server deadline is authoritative. */
  useEffect(() => {
    if (state?.phase !== "armed") return;
    const skew = Date.now() - new Date(state.serverNow).getTime();
    const tick = () => {
      const left = new Date(state.deadlineAt).getTime() - (Date.now() - skew);
      setMsLeft(left);
      if (left <= -300 && !resolveSent.current && !pending) {
        // Never auto-submit typed text; let the server finalise the expiry.
        void resolve("submit");
      }
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [state?.phase, state?.phase === "armed" ? state.deadlineAt : "", resolve, pending]);

  /* Wake-from-sleep resync: phones freeze timers and tab switching loses
   * clock sync, so when the tab becomes visible again while a round is
   * armed, re-read authoritative state. The server may have finalised a
   * timeout while we were away — the player lands straight on the reveal
   * instead of staring at a stale ring. Typed input is never clobbered. */
  useEffect(() => {
    if (view !== "playing") return;
    const sync = () => {
      if (document.visibilityState !== "visible") return;
      const st = stateRef.current;
      if (!st || st.phase !== "armed") return;
      void (async () => {
        const d = await postJson(`/api/attempt/${st.attemptId}/state`);
        if (d && d.ok) {
          const next = d.state as State;
          if (next.phase === "armed") {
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
      if (e.key === "Enter" && !pending && !e.isComposing) {
        e.preventDefault();
        void advance();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [state?.phase, advance, pending]);

  if (view === "loading") return <div className="skeleton" aria-label="Loading" />;

  if (view === "error") {
    return (
      <div className="card" role="status">
        <HeroArt size={62} tone="dim" className="hero-art-card" />
        <h1>Couldn&rsquo;t connect</h1>
        <p>The server didn&rsquo;t answer. Your progress is safe — retry when you&rsquo;re back online.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button className="primary" onClick={() => window.location.reload()}>Retry</button>
          <a className="btn" href="/rarity/archive">Browse the archive</a>
        </p>
      </div>
    );
  }

  if (view === "unavailable") {
    return (
      <div className="card" role="status">
        <HeroArt size={62} tone="dim" className="hero-art-card" />
        <h1>Today&rsquo;s puzzle isn&rsquo;t available yet</h1>
        <p>Check back soon, or browse the archive.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="btn" href="/rarity/archive">Browse the archive</a>
          <a className="btn" href="/">Back to home</a>
        </p>
      </div>
    );
  }

  if (view === "ready") {
    // Archive pages describe the archived date (server-supplied), never
    // today's puzzle — the two can differ, and today may not even exist yet.
    const p = archiveMode ? meta : status!.puzzle;
    const chipDate = archiveMode ? date : status!.puzzle?.date;
    return (
      <div className="hero">
        <HeroArt size={76} />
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
          {archiveMode ? "Rarity archive run" : "Rarity"}
        </h1>
        <p style={{ fontSize: "1.1rem", maxWidth: "34em" }}>
          Answer five questions. <strong>Rarer correct answers score more</strong> — up to 500 points a day.
        </p>
        <div className="feature-row">
          <span className="feature-pill">⏱ 25s per round</span>
          <span className="feature-pill">✍️ Type it</span>
          <span className="feature-pill">🔒 No spoilers</span>
          <span className="feature-pill">✨ Rare finds</span>
        </div>
        <p className="muted small">
          A less obvious answer is worth more. Not sure? Pass. Every answer gets revealed.{" "}
          <a href="/rarity/how-to-play">How to play</a>
        </p>
        <p style={{ margin: "18px 0" }}>
          <button className="primary" onClick={() => void start()} disabled={pending} style={{ fontSize: "clamp(0.78rem, 4.2vw, 0.95rem)", padding: "14px 24px", maxWidth: "100%" }}>
            {pending
              ? "Loading…"
              : archiveMode
                ? "Play this archive date"
                : status!.attempt
                  ? status!.attempt.phase === "completed" ? "View today’s result" : "Continue"
                  : "Start today’s game"}
          </button>
        </p>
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
                  setState(s.state as State);
                  setView("playing");
                } else {
                  setNotice(s?.message ?? "Couldn't connect. Try again.");
                  setNoticeGood(false);
                }
              }}
              disabled={pending}
            >
              Continue yesterday&rsquo;s puzzle (still open for {new Date().getUTCMinutes() < 30 ? "a few more minutes" : "moments"})
            </button>
          </p>
        )}
        <div className="streaks">
          {!archiveMode && status!.streaks.current > 0 && (
            <span className="streak-pill">
              <PixelSprite sprite={SPRITES.flame} size={13} className="streak-sprite" />
              {status!.streaks.current}-day streak
            </span>
          )}
          {!archiveMode && status!.streaks.best > 0 && (
            <span className="streak-pill">
              <PixelSprite sprite={SPRITES.trophy} size={13} className="streak-sprite" />
              Best: {status!.streaks.best}
            </span>
          )}
        </div>
        {archiveMode ? (
          <p className="muted small">
            Unranked practice — this run never affects your streak or today’s score.{" "}
            <a href="/rarity/archive">All archive dates</a>
          </p>
        ) : (
          <p className="muted small">
            Next daily in <Countdown toIso={status!.nextReset} compact /> — resets 00:00 UTC.
          </p>
        )}
      </div>
    );
  }

  if (!state) return <div className="skeleton" aria-label="Loading" />;

  if (state.phase === "expired") {
    return (
      <div className="card" role="status">
        <div className="mascot-row" aria-hidden="true">
          <PixelSprite sprite={SPRITES.missDust} size={40} className="mascot" />
        </div>
        <h1>Time expired</h1>
        <p>This ranked attempt closed before it was finished. It is saved as incomplete.</p>
        <p style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="btn" href={`/rarity/archive/${state.date}`}>Play it unranked in the archive</a>
          <a className="btn" href="/rarity">Today&rsquo;s Rarity</a>
        </p>
      </div>
    );
  }

  if (state.phase === "armed" || state.phase === "resolved") {
    const armed = state.phase === "armed";
    const hue = armed ? categoryHue(state.prompt.category) : categoryHue("");
    const r = armed ? null : state.reveal;
    const badge = r ? OUTCOME_BADGE[r.outcome] : null;
    const tier = r?.acceptedAnswer?.tierLabel;
    const tierStyle = tier ? TIER_ACCENTS[tier] : undefined;
    const isTop = tier === "Top find";
    const shake = r && r.outcome === "correct"
      ? isTop ? "shake-hard" : tier === "Deep cut" ? "shake-soft" : ""
      : "";
    const ts = r && r.outcome === "correct" ? tierSprite(tier) : null;
    const totalMs = armed
      ? Math.round(new Date(state.deadlineAt).getTime() - new Date(state.serverNow).getTime())
      : 0;
    const tab = armed ? undefined : -1; // hidden dock controls leave the tab order
    return (
      <div className={`card${shake ? ` ${shake}` : ""}`} style={{ ["--accent-h" as string]: hue }}>
        <div className="round-head">
          <div className="round-meta">
            <span className="badge cat">Round {state.ordinal} of 5</span>
            {armed ? (
              <span className="badge tier">{state.prompt.category}</span>
            ) : (
              <span className={`badge ${badge!.cls}`}>{badge!.text}</span>
            )}
          </div>
          <div className="round-score" key={`score-${state.score}`}>
            <PixelSprite sprite={SPRITES.pick} size={16} className="score-sprite" />
            {scoreShown}<span className="muted" style={{ fontWeight: 400 }}> pts</span>
          </div>
        </div>
        <Dots ordinal={state.ordinal} roundsDone={doneOutcomes.current} />
        {/* Chase meter: progress toward the 500-point day (decorative). */}
        <div className="score-meter" aria-hidden="true">
          <span style={{ width: `${Math.min(100, state.score / 5)}%` }} />
        </div>
        {armed && (
          <div className="timerwrap">
            <TimerRing msLeft={msLeft} totalMs={totalMs} />
            <span className="muted small">
              {state.unrecognizedRemaining} unrecognised {state.unrecognizedRemaining === 1 ? "entry" : "entries"} left before your next entry is final
            </span>
          </div>
        )}
        {armed ? (
          <div className="prompt-block" key={`round-${state.ordinal}`}>
            <h2>{state.prompt.text}</h2>
            <p className="muted small">{state.prompt.scope}</p>
          </div>
        ) : (
          <>
            <div
              className={`reveal-card${isTop ? " topfind" : ""}`}
              key={`reveal-${state.ordinal}`}
              style={tierStyle ? { ["--accent-h" as string]: categoryHue("") } : undefined}
            >
              <RevealFx tier={tier} correct={r!.outcome === "correct"} seed={`${state.attemptId}:${state.ordinal}`} />
              {r!.acceptedAnswer ? (
                <>
                  <div className="reveal-head">
                    {ts && (
                      <PixelSprite
                        sprite={SPRITES[ts.sprite]}
                        size={ts.size}
                        palette={ts.palette}
                        className={`reveal-sprite${isTop ? " bob" : ""}`}
                      />
                    )}
                    <span className="reveal-name">{r!.acceptedAnswer.canonical}</span>
                    {r!.points > 0 && <span className="points-fly">+{r!.points}</span>}
                  </div>
                  <p style={{ margin: "2px 0 8px" }}>
                    <span className="badge tier" style={tierStyle ? { background: tierStyle, border: "none" } : undefined}>
                      {r!.acceptedAnswer.tierLabel}
                    </span>
                    {(tier === "Deep cut" || tier === "Top find") && (
                      <span className="collect-chip">
                        <PixelSprite sprite={SPRITES.chest} size={12} /> Collected
                      </span>
                    )}
                  </p>
                  {r!.acceptedAnswer.explanation && <p className="muted small" style={{ margin: 0 }}>{r!.acceptedAnswer.explanation}</p>}
                </>
              ) : (
                <>
                  <p style={{ fontWeight: 700, margin: "0 0 6px" }}>No accepted answer locked</p>
                  {r!.exampleOnMiss && (
                    <p style={{ margin: 0 }}>
                      A valid answer was <strong>{r!.exampleOnMiss}</strong>
                    </p>
                  )}
                  {r!.unrecognizedMessage && <p className="muted small" style={{ marginBottom: 0 }}>{r!.unrecognizedMessage}</p>}
                </>
              )}
            </div>
            <p className="announce" aria-live="polite">{r!.unrecognizedMessage ?? notice}</p>
            <button className="primary" disabled={pending} onClick={advance} style={{ width: "100%", fontSize: "1rem" }}>
              {state.isLast ? "View results →" : "Next →"}
            </button>
          </>
        )}

        {/* Persistent answer dock: stays mounted for the whole attempt so the
         * mobile keyboard never closes between rounds; only visually hidden
         * while the reveal is up (clip-path, not display:none — focus must
         * survive). Focusable controls inside leave the tab order when hidden. */}
        <div className={`answer-dock${armed ? "" : " dock-hidden"}`}>
          <label htmlFor="answer" className="small muted">
            <PixelSprite sprite={SPRITES.pick} size={14} className={`dock-mascot${armed && input.trim() ? " typing" : ""}`} /> Your answer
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
            onChange={(e) => {
              setInput(e.target.value);
              // Optional local draft — convenience only, never required for scoring.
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
                // intentional skip — Pass exists for that.
                if (armed && input.trim()) void resolve("submit", input);
              }
            }}
            readOnly={pending} /* readOnly keeps focus; disabled would blur */
          />
          <p className="enter-hint" aria-hidden="true">
            <kbd>Enter</kbd> locks · Pass to skip
          </p>
          <p className={`announce${noticeGood ? " good" : ""}`} aria-live="assertive">{notice}</p>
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
            <button className="primary" disabled={pending || !input.trim()} onClick={() => resolve("submit", input)} tabIndex={tab}>Lock answer</button>
            <button className="secondary" disabled={pending} onClick={() => resolve("pass")} tabIndex={tab}>Pass</button>
          </div>
        </div>
      </div>
    );
  }

  /* Completed: recap */
  const recap = state.recap;
  return (
    <Recap
      recap={recap}
      attemptId={state.attemptId}
      practiceAgain={archiveMode && status?.plus === true}
      onPracticeAgain={() => void start(true)}
      pending={pending}
    />
  );
}

function Recap({
  recap,
  attemptId,
  practiceAgain,
  onPracticeAgain,
  pending,
}: {
  recap: Recap;
  attemptId: string;
  practiceAgain?: boolean;
  onPracticeAgain?: () => void;
  pending?: boolean;
}) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareText, setShareText] = useState<string | null>(null);
  const [comparison, setComparison] = useState(false);
  const [shareMsg, setShareMsg] = useState("");
  const [reportFor, setReportFor] = useState<number | null>(null);
  const total = useCountUp(recap.total);
  /* Medal art scales with the result; a big day gets the full celebration. */
  const medal =
    recap.total >= 400 ? SPRITES.crown
    : recap.total >= 300 ? SPRITES.trophy
    : recap.total >= 150 ? SPRITES.gem
    : SPRITES.dust;
  const medalSize = recap.total >= 400 ? 40 : recap.total >= 300 ? 36 : recap.total >= 150 ? 30 : 26;
  const celebrate = recap.total >= 300 || (recap.rounds.length === 5 && recap.rounds.every((r) => r.outcome === "correct"));
  /* Perfect run: all five rounds found a valid answer — a run-based moment,
   * deliberately distinct from multi-day streak milestones (E55). */
  const perfect = recap.rounds.length === 5 && recap.rounds.every((r) => r.outcome === "correct");

  const createShare = async () => {
    const res = await fetch(`/api/attempt/${attemptId}/share`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ comparison }),
    });
    const data = await res.json();
    if (data.ok) {
      setShareUrl(data.url);
      setShareText(data.text);
      setShareMsg("Share link created.");
      const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
      if (nav.share) {
        await nav.share({ text: data.text }).catch(() => {});
      }
    } else {
      setShareMsg(data.message ?? "Could not create the link.");
    }
  };
  const copyShare = async () => {
    if (!shareText) return;
    await navigator.clipboard.writeText(shareText).then(
      () => setShareMsg("Copied result."),
      () => setShareMsg("Copy failed — select the text manually."),
    );
  };

  return (
    <div>
      <div className={`card${celebrate ? " celebrate" : ""}`}>
        {celebrate && <RevealFx tier="Top find" correct seed={`recap:${recap.date}:${recap.displayNumber}`} />}
        <p className="muted small" style={{ marginBottom: 4 }}>
          Rarity #{recap.displayNumber} · {recap.date} · {recap.mode === "archive" ? "Archive (unranked)" : "Daily"}
        </p>
        <div className="total-medal-row" aria-hidden="true">
          <PixelSprite sprite={medal} size={medalSize} className="total-medal bob" />
        </div>
        <div className="total-hero grad-text">{total}</div>
        <div className="total-sub">out of 500</div>
        {perfect && (
          <p className="perfect-badge">
            <PixelSprite sprite={SPRITES.crown} size={14} /> Perfect run!
          </p>
        )}
        {recap.rarest && (
          <p style={{ marginTop: 14 }}>
            Your rarest find:{" "}
            <PixelSprite sprite={SPRITES.crown} size={16} className="streak-sprite" />{" "}
            <strong>{recap.rarest.canonical}</strong>{" "}
            <span className="badge tier">{recap.rarest.tierLabel}</span>
          </p>
        )}
        <div className="streaks">
          <span className="streak-pill">
            <PixelSprite sprite={SPRITES.flame} size={13} className="streak-sprite" />
            Current streak {recap.currentStreak}
          </span>
          <span className="streak-pill">
            <PixelSprite sprite={SPRITES.trophy} size={13} className="streak-sprite" />
            Best {recap.bestStreak}
          </span>
          <span className="streak-pill">
            <PixelSprite sprite={SPRITES.spark} size={13} className="streak-sprite" />
            Next daily <Countdown toIso={recap.nextReset} compact />
          </span>
        </div>
        {recap.correction && (
          <p className="muted small" role="note" style={{ marginTop: 10 }}>
            <strong>Correction{recap.correction.date ? ` (${recap.correction.date})` : ""}:</strong>{" "}
            {recap.correction.note}
          </p>
        )}
        {practiceAgain && (
          <p style={{ marginTop: 14 }}>
            <button className="primary" onClick={onPracticeAgain} disabled={pending}>
              <PixelSprite sprite={SPRITES.spark} size={13} className="streak-sprite" /> Practice again
            </button>{" "}
            <span className="muted small">Unranked — it never touches your streak.</span>
          </p>
        )}
        {recap.mode === "archive" && !practiceAgain && (
          <p className="muted small" style={{ marginTop: 14 }}>
            Each archive date is a single unranked replay on Free.{" "}
            <a href="/plus">Deep Pick+ members practice unlimited.</a>
          </p>
        )}
        <div className="marks">
          {recap.rounds.map((r) => (
            <div
              key={r.ordinal}
              className={`mark-row casc ${r.outcome === "correct" ? "hit" : "missed"}`}
              style={{ animationDelay: `${120 + (r.ordinal - 1) * 70}ms` }}
            >
              <span className="mark-num">{r.ordinal}</span>
              <span className="mark-meta">
                <span className={`badge ${OUTCOME_BADGE[r.outcome]?.cls ?? "miss"}`}>
                  {OUTCOME_BADGE[r.outcome]?.text ?? r.outcome}
                </span>
                <span className="muted small">{r.category}</span>
                {r.tierLabel && <span className="badge tier">{r.tierLabel}</span>}
              </span>
              <strong className="mark-points">{r.points > 0 ? `+${r.points}` : "0"}</strong>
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
                  ? <>You: <strong>{r.acceptedCanonical}</strong> · {r.tierLabel}{r.explanation ? <> — {r.explanation}</> : null}</>
                  : <>Outcome: {OUTCOME_BADGE[r.outcome]?.text ?? r.outcome}. A common answer: <strong>{r.commonExample}</strong></>}
              </p>
              {r.aggregate?.playerAnswerPercent !== undefined && (
                <p className="small" style={{ margin: "4px 0 0" }}>
                  {r.aggregate.playerAnswerPercent}% of correct responses picked this.
                </p>
              )}
              {r.aggregate?.mostPicked && r.aggregate.mostPicked.canonical !== r.acceptedCanonical && (
                <p className="small muted" style={{ margin: "4px 0 0" }}>
                  Most picked: {r.aggregate.mostPicked.canonical} ({r.aggregate.mostPicked.percent}%)
                </p>
              )}
              {r.deepCutExample && r.outcome !== "correct" && (
                <p className="small muted">A deep cut: {r.deepCutExample}</p>
              )}
              <button className="linky" onClick={() => setReportFor(reportFor === r.ordinal ? null : r.ordinal)}>
                Suggest a missing answer or correction
              </button>
              {reportFor === r.ordinal && <ReportForm revisionId={r.revisionId} />}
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
      </div>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Share result</h2>
        <p className="muted small">Spoiler-free: your total and round outcomes — never answers.</p>
        <label className="small" style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={comparison}
            onChange={(e) => setComparison(e.target.checked)}
          />
          Allow comparison (viewer must finish the same puzzle)
        </label>
        <div style={{ display: "flex", gap: 12, margin: "14px 0", flexWrap: "wrap" }}>
          <button className="primary" onClick={createShare}>Share result</button>
          {shareText && <button className="secondary" onClick={copyShare}>Copy result</button>}
        </div>
        <p className="announce" aria-live="polite">{shareMsg}</p>
        {shareUrl && (
          <p className="small">
            Link: <a href={shareUrl}>{shareUrl}</a>
          </p>
        )}
      </div>
      <p className="muted small" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <a href="/rarity/how-to-play">How to play</a>
        <a href="/rarity/collection">Collection</a>
        <a href="/rarity/archive">Archive</a>
        <a href="/privacy">Privacy</a>
      </p>
    </div>
  );
}

function ReportForm({ revisionId }: { revisionId: string }) {
  const [answer, setAnswer] = useState("");
  const [reason, setReason] = useState("");
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState("");
  return (
    <form
      className="card plain"
      style={{ margin: "10px 0 0" }}
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await fetch("/api/report", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ revisionId, proposedAnswer: answer, reason, supportingUrl: url || undefined, gameSlug: "rarity" }),
        });
        const data = await res.json();
        setMsg(data.ok ? "Thanks — sent for editorial review." : (data.message ?? "Could not send."));
      }}
    >
      <label className="small muted">Proposed answer</label>
      <input type="text" value={answer} onChange={(e) => setAnswer(e.target.value)} required />
      <label className="small muted">Reason / correction</label>
      <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} required />
      <label className="small muted">Supporting URL (optional)</label>
      <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button className="primary" type="submit" style={{ marginTop: 10 }}>Send report</button>
      <p className="announce" aria-live="polite">{msg}</p>
    </form>
  );
}
