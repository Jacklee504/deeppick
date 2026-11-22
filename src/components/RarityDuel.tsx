"use client";

import ExpeditionScene from "@/components/ExpeditionScene";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PixelSprite, SPRITES, TierArt, TierBadge } from "@/components/PixelArt";
import { TIER_LABELS, TIER_POINTS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import { seededRandom } from "@/lib/expedition";
import { DUEL_CONTENT_PACKS } from "@/lib/practice-packs";
import { PRACTICE_SETS } from "@/lib/practice-sets";
import {
  DUEL_ROUNDS,
  duelRoundScore,
  firstDuelPlayer,
  makeDuelCourse,
  otherDuelPlayer,
  resolveDuelGuess,
  type DuelPick,
  type DuelPlayer,
} from "@/lib/rarity-duel";
import type { DigPrompt } from "@/lib/relic-hunt";
import styles from "./RarityDuel.module.css";

const packs = [...PRACTICE_SETS, ...DUEL_CONTENT_PACKS];
const players = [0, 1] as const;
const playerName = (player: DuelPlayer) => `Player ${player + 1}`;

type Round = readonly [DuelPick, DuelPick];
type Turn =
  | { phase: "answer"; firstPick?: DuelPick }
  | { phase: "handoff"; firstPick: DuelPick }
  | { phase: "reveal" }
  | { phase: "results" };

type Match = { course: DigPrompt[]; opener: DuelPlayer; rounds: Round[]; turn: Turn };

function scoreFor(round: Round, player: DuelPlayer) {
  return duelRoundScore(round[player], round[otherDuelPlayer(player)]);
}

function leader(one: number, two: number): DuelPlayer | null {
  return one === two ? null : one > two ? 0 : 1;
}

function DuelScoreboard({ rounds, activePlayer }: { rounds: Round[]; activePlayer?: DuelPlayer }) {
  return (
    <ul className={styles.scoreboard} aria-label="Scoreboard">
      {players.map((player) => (
        <li key={player} className={styles.player} data-player={player} data-active={player === activePlayer}>
          <span>{playerName(player)}{player === activePlayer ? <span className="sr-only">, current turn</span> : null}</span>
          <strong>{rounds.reduce((total, round) => total + scoreFor(round, player), 0)}<small> pts</small></strong>
          <small>{rounds.some((round) => round[player]?.doubled) ? "Double spent" : "Double ready"}</small>
        </li>
      ))}
    </ul>
  );
}

function RoundReveal({ round, prompt }: { round: Round; prompt: DigPrompt }) {
  return (
    <>
      <p className={styles.questionEcho}>{prompt.question}</p>
      <ul className={styles.revealPair} aria-label="Answers and points">
        {players.map((player) => {
          const pick = round[player];
          const tier = pick && TIER_LABELS[pick.find.tier];
          const points = scoreFor(round, player);
          return (
            <li key={player} className={styles.revealPick} data-player={player}>
              <span className={styles.playerLabel}>{playerName(player)}</span>
              <TierArt tier={tier} miss={!tier} size={35} />
              <strong>{pick?.find.name ?? "Passed"}</strong>
              {tier && <TierBadge tier={tier} />}
              <span className={styles.points}>+{points}</span>
              {pick?.doubled && (
                <small>{points > 0 ? `${TIER_POINTS[pick.find.tier]} × 2 · Double won` : "Double lost · Needed a rarer answer"}</small>
              )}
            </li>
          );
        })}
      </ul>
      <p className="small muted"><a href={prompt.source[1]} target="_blank" rel="noopener noreferrer">Source: {prompt.source[0]}</a></p>
    </>
  );
}

export default function RarityDuel({ date }: { date: string }) {
  const [match, setMatch] = useState<Match>();
  const [guess, setGuess] = useState("");
  const [doubled, setDoubled] = useState(false);
  const [notice, setNotice] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const answer = useRef<HTMLInputElement>(null);
  const phase = match?.turn.phase;
  const roundIndex = (match?.rounds.length ?? 0) - (phase === "reveal" ? 1 : 0);

  useEffect(() => {
    if (phase === "answer" && !window.matchMedia("(pointer: coarse)").matches) {
      answer.current?.focus();
    } else if (phase) {
      heading.current?.focus();
    }
  }, [phase, roundIndex]);

  function start(daily: boolean) {
    setMatch({
      course: daily ? makeDuelCourse(packs, [], seededRandom(`duel/${date}`)) : makeDuelCourse(packs, match?.course),
      opener: match ? otherDuelPlayer(match.opener) : 0,
      rounds: [],
      turn: { phase: "answer" },
    });
    setGuess("");
    setDoubled(false);
    setNotice("");
  }

  if (!match) return (
    <div className={styles.shell}>
      <header className={styles.cover}>
        <ExpeditionScene room="bridge" className="cave-masthead-art" />
        <div className={styles.coverArt} aria-hidden="true">
          <PixelSprite sprite={SPRITES.pick} size={64} />
          <span>VS</span>
          <PixelSprite sprite={SPRITES.pick} size={64} />
        </div>
        <h1>Cave Duel</h1>
        <p>Two diggers share one device. Take turns on the same prompt and see who can dig up the rarer answer.</p>
        <p className="small">Daily course · <time dateTime={date}>{date}</time> · New course at 00:00 UTC</p>
        <div className="game-actions">
          <button className="primary" onClick={() => start(true)}>Play today’s course</button>
          <button className="secondary" onClick={() => start(false)}>Start a random duel</button>
        </div>
      </header>
      <section className={styles.rules} aria-labelledby="duel-rules">
        <h2 id="duel-rules">How to play</h2>
        <ol>
          <li>Answer the same question. Whoever goes second needs a different answer.</li>
          <li>Both players score for rarity. Every round, swap who goes first.</li>
          <li>Double down once per match. Score twice as much if your answer is rarer, or zero if it isn’t.</li>
        </ol>
        <p className="muted small">{DUEL_ROUNDS} rounds, no timer.</p>
      </section>
      <Link className="btn" href="/rarity/hunt">Play solo in Relic Hunt</Link>
    </div>
  );

  const { turn, course, rounds } = match;
  const firstPlayer = firstDuelPlayer(roundIndex, match.opener);
  const secondPlayer = otherDuelPlayer(firstPlayer);
  const activePlayer = turn.phase === "handoff" || (turn.phase === "answer" && turn.firstPick !== undefined) ? secondPlayer : firstPlayer;
  const prompt = course[roundIndex];
  const canDouble = !rounds.some((round) => round[activePlayer]?.doubled);

  function lock(pick: DuelPick) {
    if (turn.phase !== "answer") return;
    setGuess("");
    setNotice("");
    setDoubled(false);
    if (turn.firstPick === undefined) {
      setMatch({ ...match!, turn: { phase: "handoff", firstPick: pick } });
      return;
    }
    const round: Round = firstPlayer === 0 ? [turn.firstPick, pick] : [pick, turn.firstPick];
    setMatch({ ...match!, rounds: [...rounds, round], turn: { phase: "reveal" } });
  }

  function submit() {
    if (turn.phase !== "answer" || !prompt || !normalize(guess)) return;
    const result = resolveDuelGuess(prompt, guess, turn.firstPick ?? null);
    if (result.status === "accepted") {
      lock({ find: result.find, doubled: doubled && canDouble });
    } else {
      setNotice(result.status === "claimed" ? "That answer is already claimed. Try a different one." : "Answer not recognised. Check the spelling or try another.");
      answer.current?.focus();
    }
  }

  if (turn.phase === "results") {
    const winner = leader(
      rounds.reduce((total, round) => total + scoreFor(round, 0), 0),
      rounds.reduce((total, round) => total + scoreFor(round, 1), 0),
    );
    return (
      <div className={styles.shell}>
        <section className={styles.stage} aria-labelledby="duel-finish">
          <div className={styles.final}>
            <PixelSprite sprite={winner === null ? SPRITES.spark : SPRITES.trophy} size={64} />
            <p className={styles.eyebrow}>Duel complete</p>
            <h1 id="duel-finish" tabIndex={-1} ref={heading}>{winner === null ? "It’s a tie!" : `${playerName(winner)} wins!`}</h1>
          </div>
          <DuelScoreboard rounds={rounds} />
          <div className="game-actions">
            <button className="primary" onClick={() => start(false)}>New matchup</button>
            <button className="secondary" onClick={() => start(true)}>Play today’s course</button>
            <Link className="btn" href="/rarity/hunt">Play solo</Link>
          </div>
        </section>
        <section className={styles.rules} aria-labelledby="duel-scores">
          <h2 id="duel-scores">Round scores</h2>
          <div className={styles.scoreLabels} aria-hidden="true"><span>Player 1</span><span>Player 2</span></div>
          <ol className={styles.scoreHistory}>
            {rounds.map((round, index) => (
              <li key={course[index]!.question}>
                <span>{course[index]!.category}</span>
                <span><span className="sr-only">Player 1</span> {scoreFor(round, 0)}</span>
                <span><span className="sr-only">Player 2</span> {scoreFor(round, 1)}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    );
  }

  if (!prompt) return null;
  const shownRound = rounds[roundIndex];
  const roundWinner = shownRound ? leader(scoreFor(shownRound, 0), scoreFor(shownRound, 1)) : null;
  return (
    <div className={styles.shell}>
      <header className={styles.matchHeader}>
        <span>Cave Duel</span>
        <span>Round {roundIndex + 1} of {course.length}</span>
      </header>
      <DuelScoreboard rounds={rounds} activePlayer={turn.phase === "reveal" ? undefined : activePlayer} />
      <section className={styles.stage} data-player={activePlayer}>
        {turn.phase === "handoff" ? (
          <div className={styles.handoff}>
            <span className={styles.handoffIcon} aria-hidden="true">↔</span>
            <h1 tabIndex={-1} ref={heading}>Pass to {playerName(secondPlayer)}</h1>
            <button className="primary" onClick={() => setMatch({ ...match, turn: { phase: "answer", firstPick: turn.firstPick } })}>I’m ready</button>
          </div>
        ) : turn.phase === "answer" ? (
          <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <p className={styles.eyebrow}>{playerName(activePlayer)}’s turn · {prompt.category}</p>
            <h1 id="duel-question" tabIndex={-1} ref={heading}>{prompt.question}</h1>
            {turn.firstPick && <p id="duel-claim" className={styles.claim}><strong>{turn.firstPick.find.name}</strong> is already claimed.</p>}
            <label className="muted small" htmlFor="duel-answer">Your answer</label>
            <input id="duel-answer" ref={answer} type="text" value={guess} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={120}
              aria-describedby={turn.firstPick ? "duel-question duel-claim" : "duel-question"} aria-invalid={Boolean(notice)}
              onChange={(event) => { setGuess(event.target.value); setNotice(""); }} />
            {notice && <p className="announce" role="alert">{notice}</p>}
            {canDouble && (
              <button type="button" className={styles.wager} aria-pressed={doubled} aria-label="Double down" onClick={() => setDoubled(!doubled)}>
                <strong aria-hidden="true">2×</strong> <span>{doubled ? "Double down on" : "Double down"}</span>
                <small>Rarer answer wins the wager.</small>
              </button>
            )}
            <div className="game-actions">
              <button className="primary" disabled={!normalize(guess)}>Lock answer</button>
              <button className="secondary" type="button" onClick={() => lock(null)}>Pass</button>
            </div>
          </form>
        ) : (
          <>
            <h1 tabIndex={-1} ref={heading}>{roundWinner === null ? "Round tied" : `${playerName(roundWinner)} takes the round`}</h1>
            <RoundReveal round={shownRound!} prompt={prompt} />
            <button className="primary" onClick={() => setMatch({ ...match, turn: rounds.length === course.length ? { phase: "results" } : { phase: "answer" } })}>
              {rounds.length === course.length ? "See duel results" : "Next question"}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
