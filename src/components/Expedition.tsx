"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import ExpeditionScene from "@/components/ExpeditionScene";
import ExpeditionShare from "@/components/ExpeditionShare";
import { PixelSprite, SPRITES, TierBadge } from "@/components/PixelArt";
import { useExpeditionAudio } from "@/components/useExpeditionAudio";
import { TIER_LABELS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import {
  beginExpedition, buildExpedition, DAILY_EXPEDITION_BESTS_KEY, EXPEDITION_BEST_KEY, EXPEDITION_DEPTHS, EXPEDITION_MAX_SCORE, EXPEDITION_ROOMS,
  completedExpeditionContract, dailyExpeditionDate, expeditionContract, expeditionDepth, expeditionHaul, expeditionValue, FULL_TORCH, playExpedition,
  readExpeditionBests, recordExpeditionBest, RISK_BONUS, weeklyExpeditionDate, WEEKLY_EXPEDITION_BESTS_KEY,
  type ExpeditionAction, type ExpeditionDeck, type ExpeditionRun, type RoomId,
} from "@/lib/expedition";
import styles from "./Expedition.module.css";

const trailLabels = ["Mouth", "Fork", "Camp", "Fork", "Ruins", "Vault"];
const outcomes = { packed: "Packed", deeper: "Risk paid off", lost: "Risk lost", passed: "Passed", dark: "Torch went out" } as const;

function readBest() {
  try {
    const value = Number(window.localStorage.getItem(EXPEDITION_BEST_KEY));
    return Number.isSafeInteger(value) && value >= 0 && value <= EXPEDITION_MAX_SCORE ? value : 0;
  } catch {
    return 0;
  }
}

function readMapBests(key: string) {
  try {
    const dateForSeed = key === WEEKLY_EXPEDITION_BESTS_KEY ? weeklyExpeditionDate : dailyExpeditionDate;
    return readExpeditionBests(window.localStorage.getItem(key), dateForSeed);
  } catch {
    return {};
  }
}

function CaveSurvey({ deck, run }: { deck: ExpeditionDeck; run: ExpeditionRun }) {
  return (
    <details className={styles.survey}>
      <summary>Cave survey</summary>
      <p>Replay this seed to explore the passages you missed.</p>
      <ol>
        {EXPEDITION_DEPTHS.map((rooms, depth) => (
          <li key={rooms[0]}>
            <span className={styles.surveyDepth}>Depth {depth + 1}</span>
            <ul>
              {rooms.map((id) => {
                const step = run.trail.find((entry) => entry.room === id);
                return (
                  <li key={id} data-visited={Boolean(step)} style={{ "--passage-light": EXPEDITION_ROOMS[id].color } as CSSProperties}>
                    <strong>{EXPEDITION_ROOMS[id].title}</strong>
                    <span>{step ? `${outcomes[step.outcome]} · ${step.points} pts` : `Unexplored · ${deck[id].category}`}</span>
                    {!step && <small>{EXPEDITION_ROOMS[id].rule}</small>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  );
}

function ExpeditionHud({ run }: { run: ExpeditionRun }) {
  const depth = expeditionDepth(run.room);
  const end = run.phase.kind === "finish" ? run.phase.end : null;
  return (
    <div className={styles.hud}>
      <div className={styles.resources}>
        <div className={styles.torch} data-low={run.torch <= 2}>
          <span>Torches</span>
          <strong aria-hidden="true">{run.torch}/{FULL_TORCH}</strong>
          <div className={styles.flames} role="img" aria-label={`${run.torch} of ${FULL_TORCH} torches left`}>
            {Array.from({ length: FULL_TORCH }, (_, index) => <i key={index} data-lit={index < run.torch} />)}
          </div>
        </div>
        <div className={styles.haul}><span>{end === "dark" ? "Lost haul" : end ? "Banked" : "Haul at risk"}</span><strong>{expeditionHaul(run)}<small> pts</small></strong></div>
      </div>
      <ol className={styles.trail} aria-label="Expedition route">
        {EXPEDITION_DEPTHS.map((rooms, index) => {
          const step = run.trail[index];
          const active = index === depth;
          const shortName = active ? EXPEDITION_ROOMS[run.room].title : step ? EXPEDITION_ROOMS[step.room].title : `Room ${index + 1}`;
          return (
            <li key={rooms[0]} aria-current={active ? "step" : undefined} data-status={active ? "current" : step ? "cleared" : "ahead"}>
              <span aria-hidden="true">{trailLabels[index]}</span>
              <span className="sr-only">{shortName}{step ? `, ${step.points} points` : ""}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default function Expedition({ initialSeed, initialTarget, weekOf, dayOf }: { initialSeed: string; initialTarget?: number; weekOf?: string; dayOf?: string }) {
  const [run, setRun] = useState(() => beginExpedition(initialSeed));
  const [best, setBest] = useState(0);
  const [newBest, setNewBest] = useState(false);
  const [mapBest, setMapBest] = useState<{ haul: number | null; improved: boolean }>({ haul: null, improved: false });
  const [guess, setGuess] = useState("");
  const [showRejected, setShowRejected] = useState(false);
  const { muted, toggleMute, play } = useExpeditionAudio();
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const deck = useMemo(() => buildExpedition(run.seed), [run.seed]);
  const contract = useMemo(() => expeditionContract(run.seed), [run.seed]);
  const room = EXPEDITION_ROOMS[run.room];
  const depth = expeditionDepth(run.room);
  const prompt = deck[run.room];
  const phase = run.phase;
  const routeOptions = EXPEDITION_DEPTHS[depth + 1];
  const lastStep = run.trail.at(-1);
  const total = expeditionHaul(run);
  const target = run.seed === initialSeed ? initialTarget : undefined;
  const activeWeek = run.seed === initialSeed ? weekOf : undefined;
  const activeDay = run.seed === initialSeed ? dayOf : undefined;
  const initialBestKey = weekOf ? WEEKLY_EXPEDITION_BESTS_KEY : dayOf ? DAILY_EXPEDITION_BESTS_KEY : undefined;
  const mapBestKey = run.seed === initialSeed ? initialBestKey : undefined;

  useEffect(() => { setBest(readBest()); }, []);
  useEffect(() => {
    if (initialBestKey) setMapBest({ haul: readMapBests(initialBestKey)[initialSeed] ?? null, improved: false });
  }, [initialSeed, initialBestKey]);
  useEffect(() => {
    if ((phase.kind === "answer" || phase.kind === "risk") && !window.matchMedia("(pointer: coarse)").matches) {
      field.current?.focus({ preventScroll: true });
    } else {
      heading.current?.focus();
    }
  }, [phase.kind, run.room, run.seed]);

  function act(action: ExpeditionAction) {
    const next = playExpedition(run, deck, action);
    if (next === run) return;
    setRun(next);
    if (next.phase.kind === "answer" && next.phase.rejected) {
      setShowRejected(true);
      field.current?.select();
    } else {
      setGuess("");
      setShowRejected(false);
    }
    if (next.phase.kind === "finish") {
      play(next.phase.end === "dark" ? "fail" : "clear");
      if (next.phase.end !== "dark") {
        const score = expeditionHaul(next);
        const previous = Math.max(best, readBest());
        setNewBest(score > previous);
        setBest(Math.max(score, previous));
        if (score > previous) {
          try { window.localStorage.setItem(EXPEDITION_BEST_KEY, String(score)); } catch { /* Session best still works. */ }
        }
        if (mapBestKey) {
          const records = readMapBests(mapBestKey);
          const previousHaul = Math.max(mapBest.haul ?? -1, records[run.seed] ?? -1);
          const haul = Math.max(score, previousHaul);
          setMapBest({ haul, improved: score > previousHaul });
          const updated = recordExpeditionBest(records, run.seed, haul);
          try { window.localStorage.setItem(mapBestKey, JSON.stringify(updated)); } catch { /* Session best still works. */ }
        }
      }
    } else if (next.torch < run.torch) {
      play("danger");
    } else if (next.phase.kind === "reveal" || next.phase.kind === "choice") {
      const find = next.phase.kind === "choice" ? next.phase.held : next.trail.at(-1)?.find;
      play(find?.tier === "top_find" || find?.tier === "deep_cut" || (next.phase.kind === "reveal" && next.trail.at(-1)?.outcome === "deeper") ? "rare" : "hit");
    } else {
      play("pick");
    }
  }

  function restart(seed: string) {
    setRun(beginExpedition(seed));
    setNewBest(false);
    if (mapBestKey && seed === run.seed) {
      const haul = Math.max(mapBest.haul ?? -1, readMapBests(mapBestKey)[seed] ?? -1);
      setMapBest({ haul: haul < 0 ? null : haul, improved: false });
    }
    setGuess("");
    setShowRejected(false);
    play("start");
  }

  const rejected = phase.kind === "answer" && showRejected ? phase.rejected : null;
  const risk = phase.kind === "risk" ? phase.held : null;
  const held = phase.kind === "choice" ? phase.held : null;
  const status = phase.kind === "finish" ? phase.end : null;
  const contractComplete = completedExpeditionContract(run, contract);
  const commendations: string[] = [];
  if (status && status !== "dark") {
    if (status === "escaped") commendations.push("Vault cleared");
    if (contractComplete) commendations.push("Survey contract complete");
    if (run.trail.every(({ torchesSpent }) => torchesSpent === 0)) commendations.push("No torches spent");
    if (run.trail.some(({ outcome }) => outcome === "deeper")) commendations.push("Risk paid off");
  }
  const contractStatus = status ? contractComplete ? "Contract complete" : "Contract unfinished" : "Survey contract";

  return (
    <div className={styles.shell} style={{ "--room-light": room.color } as CSSProperties}>
      <header className={styles.header}>
        <h1>{activeWeek ? "Weekly Cave" : activeDay ? "Daily Descent" : "The Descent"}</h1>
        <button className={styles.sound} type="button" aria-label="Expedition sound" aria-pressed={!muted} onClick={toggleMute}>Sound {muted ? "off" : "on"}</button>
      </header>
      <ExpeditionHud run={run} />
      {activeWeek && <p className={styles.target}>Map for the week of <time dateTime={activeWeek}>{activeWeek}</time> (UTC)</p>}
      {activeDay && <p className={styles.target}><time dateTime={activeDay}>{activeDay}</time> · Unranked · New map at 00:00 UTC</p>}
      {target !== undefined && phase.kind !== "finish" && <p className={styles.target}>{activeWeek || activeDay ? "Bank" : "Shared expedition · Target"} <strong>{target} pts</strong>{activeWeek || activeDay ? " to meet the challenge" : ""}</p>}
      {mapBestKey && phase.kind !== "finish" && mapBest.haul !== null && (
        <p className={styles.hint}>Your best on this map · <strong>{mapBest.haul} pts</strong></p>
      )}
      <details className={styles.contract}>
        <summary>{contractStatus}</summary>
        <p>Bring home a find from both contract rooms by escaping through the Vault.</p>
        <ul>{contract.map((id) => <li key={id}><strong>{EXPEDITION_ROOMS[id].title}</strong><span>{run.trail.some((step) => step.room === id && step.points > 0) ? "Find packed" : "Find needed"}</span></li>)}</ul>
      </details>
      <div className={styles.sceneFrame} data-dim={run.torch <= 2}>
        <ExpeditionScene className={styles.scene} room={run.room} torch={run.torch} animated={!status} />
        <p className={styles.place}><span>Depth {depth + 1}/{EXPEDITION_DEPTHS.length}</span> <strong>{room.title}</strong></p>
      </div>
      <section className={styles.stage} aria-label="Current expedition room">
        {status ? (
          <div className={styles.finish}>
            <PixelSprite sprite={status === "escaped" ? SPRITES.crown : status === "cashed-out" ? SPRITES.chestOpen : SPRITES.missDust} size={52} />
            <h2 tabIndex={-1} ref={heading}>{status === "dark" ? "The cave went dark" : status === "escaped" ? "You escaped the Vault" : "You took the lift out"}</h2>
            <p className={styles.finishScore}>{status === "dark" ? 0 : total}<small> pts brought home</small></p>
            <p className="muted">{status === "dark" ? `${total} points left behind at ${room.title}.` : status === "cashed-out" ? "You kept your haul. Next time, see what’s beyond camp." : `Six rooms cleared${run.torch === 1 ? " with one torch left" : ""}.`}</p>
            {target !== undefined && <p className={styles.target}>{status !== "dark" && total >= target ? total === target ? "Challenge tied" : "Challenge beaten" : "Challenge target"} · {target} pts</p>}
            {mapBestKey && mapBest.haul !== null && (
              <p className={styles.hint}>{mapBest.improved ? "New best on this map" : "Your best on this map"} · <strong>{mapBest.haul} pts</strong></p>
            )}
            {!mapBestKey && best > 0 && <p className={styles.hint}>{newBest ? "New expedition best" : `Best haul · ${best} pts`}</p>}
            {commendations.length > 0 && <ul className={styles.commendations} aria-label="Expedition achievements">{commendations.map((label) => <li key={label}>{label}</li>)}</ul>}
            <div className="game-actions">
              <button className={`primary ${styles.primary}`} onClick={() => restart(run.seed)}>Replay this map</button>
              <button className="secondary" onClick={() => restart(crypto.randomUUID().replaceAll("-", "").slice(0, 14))}>Explore a new cave</button>
              <Link className="btn" href="/rarity">Daily Dig</Link>
            </div>
            <ExpeditionShare seed={run.seed} score={status === "dark" ? 0 : total} depth={depth + 1} />
          </div>
        ) : phase.kind === "route" && routeOptions ? (
          <>
            <p className={styles.eyebrow}>Choose a passage</p>
            <h2 tabIndex={-1} ref={heading}>{run.room === "camp" ? "Bank your haul or risk the lower cave?" : "The cave forks"}</h2>
            {run.room === "camp" && (
              <div className={styles.extraction}>
                <p>The lift banks your haul now. Three rooms remain, ending in the double-value Vault. If your torches run out, you lose the haul.</p>
                <button className="secondary" onClick={() => act({ type: "extract" })}>Bank {total} pts and exit</button>
              </div>
            )}
            <div className={styles.forks}>
              {routeOptions.map((id: RoomId) => {
                const option = EXPEDITION_ROOMS[id];
                const maxPacked = Math.max(...deck[id].answers.map((answer) => expeditionValue(id, answer)));
                return (
                  <button key={id} className={styles.route} style={{ "--passage-light": option.color } as CSSProperties} onClick={() => act({ type: "enter", room: id })}>
                    <ExpeditionScene className={styles.routeArt} room={id} torch={run.torch} />
                    <span className={styles.routeText}>
                      <strong>{option.title} <span aria-hidden="true">↘</span></strong>
                      <small>{deck[id].category}{contract.includes(id) ? " · Contract room" : ""}</small>
                      <span>{option.rule}</span>
                      <span className={styles.routeStats}>
                        <b>Pack up to {maxPacked} pts</b>
                        <span data-danger={run.torch <= option.penalty}>{run.torch <= option.penalty ? "A miss ends the run" : `${option.penalty} ${option.penalty === 1 ? "torch" : "torches"} per miss`}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        ) : phase.kind === "reveal" && lastStep ? (
          <div className={styles.reward} data-outcome={lastStep.outcome}>
            <p className={styles.eyebrow}>{lastStep.outcome === "deeper" ? "Deeper find" : lastStep.outcome === "packed" ? "Find packed" : lastStep.outcome === "lost" ? "Risk lost" : "Room passed"}</p>
            <h2 tabIndex={-1} ref={heading}>{lastStep.find?.name ?? (lastStep.outcome === "lost" ? "The find slipped away" : "An empty room")}</h2>
            {lastStep.points > 0 && lastStep.find ? <p className={styles.scoreGain}><strong>+{lastStep.points} pts</strong> <TierBadge tier={TIER_LABELS[lastStep.find.tier]} /></p> : (
              <p>You left the room without loot and used {lastStep.outcome === "lost" ? room.penalty : 1} {lastStep.outcome === "lost" && room.penalty === 2 ? "torches" : "torch"}.</p>
            )}
            {!!lastStep.relit && <p className={styles.hint}>+{lastStep.relit} torch relit</p>}
            <div className="game-actions">
              <button className={`primary ${styles.primary}`} onClick={() => act({ type: "continue" })}>{run.room === "vault" ? `Escape with ${total} pts` : "Go deeper"} <span aria-hidden="true">↓</span></button>
              <a className={styles.source} href={prompt.source[1]} target="_blank" rel="noopener noreferrer">Source</a>
            </div>
          </div>
        ) : held ? (
          <div className={styles.reward}>
            <p className={styles.eyebrow}>You found something</p>
            <h2 tabIndex={-1} ref={heading}>{held.name}</h2>
            <p className={styles.scoreGain}><strong>{expeditionValue(run.room, held)} pts</strong> <TierBadge tier={TIER_LABELS[held.tier]} /></p>
            <p>Pack these points into your haul, or replace this find with a rarer answer and earn a {RISK_BONUS * (run.room === "vault" ? 2 : 1)}-point bonus.</p>
            <p className="muted small">{run.torch <= room.penalty ? "A failed risk puts out your last light and costs your whole haul." : `A failed risk costs this find and ${room.penalty} ${room.penalty === 1 ? "torch" : "torches"}.`}</p>
            <div className="game-actions">
              <button className={`primary ${styles.primary}`} onClick={() => act({ type: "pack" })}>Pack {expeditionValue(run.room, held)} pts</button>
              <button className={styles.risk} onClick={() => act({ type: "risk" })}>Risk the find</button>
            </div>
          </div>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); act({ type: "guess", guess }); }}>
            <p className={styles.eyebrow}>{prompt.category}{risk ? " · Risk attempt" : ""}</p>
            <h2 id="expedition-question" tabIndex={-1} ref={heading}>{prompt.question}</h2>
            <p id="expedition-room-rule" className="muted small">{risk ? `Beat ${risk.name} with a strictly rarer answer. You only get one guess.` : run.room === "mouth" ? "Any correct answer can open the way. Uncommon answers are worth more, and wrong guesses burn one torch." : room.rule}</p>
            <label className="sr-only" htmlFor="expedition-guess">{risk ? "Your rarer answer" : "Your answer"}</label>
            <input id="expedition-guess" ref={field} type="text" value={guess} onChange={(event) => { setGuess(event.target.value); setShowRejected(false); }}
              placeholder={risk ? "Try a rarer answer" : "Type one correct answer"} maxLength={120} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
              aria-describedby="expedition-question expedition-room-rule" aria-invalid={Boolean(rejected)} />
            {rejected && <p className={styles.warning} role="alert">{rejected === "repeat" ? "You already tried that. No torch lost." : `Answer not recognised. You lost ${room.penalty} ${room.penalty === 1 ? "torch" : "torches"}.`}</p>}
            <div className="game-actions">
              <button className={`primary ${styles.primary}`} disabled={!normalize(guess)}>{risk ? "Lock the risk" : "Check answer"}</button>
              {risk ? <button className="secondary" type="button" onClick={() => act({ type: "back" })}>Back to choice</button> : (
                <button className="secondary" type="button" onClick={() => act({ type: "pass" })}>Pass · 1 torch</button>
              )}
            </div>
          </form>
        )}
      </section>
      {status ? (
        <section className={styles.log} aria-labelledby="expedition-log">
          <h2 id="expedition-log">Expedition log</h2>
          <ol className={styles.history}>
            {run.trail.map((step, index) => (
              <li key={step.room}>
                <span className={styles.logDepth} aria-hidden="true">{index + 1}</span>
                <div>
                  <strong>{EXPEDITION_ROOMS[step.room].title}</strong>
                  <span>{outcomes[step.outcome]}{step.find ? ` · ${step.find.name}` : ""}</span>
                  {(step.torchesSpent > 0 || !!step.relit) && <small>{[
                    step.torchesSpent ? `${step.torchesSpent} ${step.torchesSpent === 1 ? "torch" : "torches"} used` : "",
                    step.relit ? `${step.relit} relit` : "",
                  ].filter(Boolean).join(" · ")}</small>}
                </div>
                <b>{step.points} pts</b>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <details className={styles.rulebook}>
          <summary>Expedition rules</summary>
          <p>Wrong answers and passes burn torches. Pack a correct answer to keep its value, or try one rarer answer for more loot. Escape after the Vault to keep your haul. If every torch goes out, you leave all your loot behind.</p>
        </details>
      )}
      {status && <CaveSurvey key={run.seed} deck={deck} run={run} />}
      <div className={styles.more}><Link href="/">Deep Pick home</Link><Link href="/rarity/hunt">Relic Hunt</Link></div>
    </div>
  );
}
