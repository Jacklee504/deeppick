"use client";

import ExpeditionScene from "@/components/ExpeditionScene";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { DepthGauge, DigScene, PixelSprite, SPRITES, TierArt, TierBadge, revealTiming } from "@/components/PixelArt";
import { TIER_LABELS, TIER_POINTS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import type { PracticePack } from "@/lib/practice-packs";
import { PRACTICE_SETS as PACKS } from "@/lib/practice-sets";
import { matchDigAnswer } from "@/lib/relic-hunt";
import { categoryHue, tierInfo } from "@/lib/theme";

type Find = PracticePack["prompts"][number]["answers"][number];

function bestKey(pack: PracticePack) {
  return `dk:practice-best:v1:${pack.id}`;
}

function readBest(pack: PracticePack) {
  try {
    const raw = window.localStorage.getItem(bestKey(pack));
    const best = Number(raw);
    return raw !== null && Number.isInteger(best) && best >= 0 && best <= pack.prompts.length * TIER_POINTS.top_find ? best : null;
  } catch {
    return null;
  }
}

export default function PracticeDig() {
  const [phase, setPhase] = useState<"ready" | "answer" | "reveal" | "results">("ready");
  const [packIndex, setPackIndex] = useState(0);
  const [finds, setFinds] = useState<(Find | null)[]>([]);
  const [guess, setGuess] = useState("");
  const [notice, setNotice] = useState("");
  const [bests, setBests] = useState<Record<string, number | null>>({});
  const [newBest, setNewBest] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const index = phase === "reveal" ? finds.length - 1 : finds.length;
  const pack = PACKS[packIndex]!;
  const current = pack.prompts[index];
  const maxScore = pack.prompts.length * TIER_POINTS.top_find;
  const best = bests[pack.id] ?? null;
  const total = finds.reduce((sum, find) => sum + (find ? TIER_POINTS[find.tier] : 0), 0);

  useEffect(() => setBests(Object.fromEntries(PACKS.map((pack) => [pack.id, readBest(pack)]))), []);
  useEffect(() => {
    if (phase === "answer" && !window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.focus();
    } else if (phase !== "ready") {
      headingRef.current?.focus();
    }
  }, [phase]);

  function begin(nextPack: number) {
    setPackIndex(nextPack);
    setFinds([]);
    setGuess("");
    setNotice("");
    setNewBest(false);
    setPhase("answer");
  }

  function reveal(find: Find | null) {
    setFinds([...finds, find]);
    setPhase("reveal");
  }

  function submit() {
    if (!current) return;
    const find = matchDigAnswer(current, guess);
    if (find) {
      reveal(find);
    } else {
      setNotice("That answer isn’t on this prompt’s list. Try another spelling or a different answer.");
      inputRef.current?.focus();
    }
  }

  function advance() {
    setGuess("");
    setNotice("");
    if (finds.length < pack.prompts.length) {
      setPhase("answer");
      return;
    }
    const previous = Math.max(best ?? -1, readBest(pack) ?? -1);
    if (total > previous) {
      setBests((saved) => ({ ...saved, [pack.id]: total }));
      setNewBest(true);
      try { window.localStorage.setItem(bestKey(pack), String(total)); } catch { /* private browsing */ }
    } else {
      setBests((saved) => ({ ...saved, [pack.id]: previous }));
    }
    setPhase("results");
  }

  if (phase === "ready") {
    return (
      <div className="card practice-intro screen-in">
        <ExpeditionScene room="camp" className="cave-masthead-art" />
        <div className="practice-lantern" aria-hidden="true"><PixelSprite sprite={SPRITES.lantern} size={104} /></div>
        <div>
          <h1>Practice dig</h1>
          <p>Three untimed prompts. Give one correct answer to each. The rarer your answer, the more points it earns.</p>
          <label className="practice-select" htmlFor="practice-pack">Choose a set</label>
          <select id="practice-pack" value={packIndex} onChange={(event) => setPackIndex(Number(event.target.value))}>
            {PACKS.map((option, ordinal) => <option key={option.id} value={ordinal}>{option.title}</option>)}
          </select>
          <p className="muted small">{pack.prompts.map(({ category }) => category).join(" · ")}</p>
          {best !== null && <p className="small"><strong>Your best</strong> · {best}/{maxScore}</p>}
          <div className="game-actions">
            <button className="primary" onClick={() => begin(packIndex)}>Start practice</button>
            <Link className="btn" href="/rarity">Today’s Rarity</Link>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "results") {
    return (
      <section className="card recap-hero screen-in" aria-labelledby="practice-results">
        <h1 id="practice-results" tabIndex={-1} ref={headingRef}>Training Dig Complete</h1>
        <p className="muted">{pack.title}</p>
        <div className="haul" aria-hidden="true">
          {finds.map((find, i) => {
            const tier = find && tierInfo(TIER_LABELS[find.tier]);
            return (
              <span key={i} className={`haul-slot${tier ? " found" : ""}`} style={{ "--tier": tier ? tier.color : "#475569", "--i": i } as React.CSSProperties}>
                <TierArt tier={tier ? tier.label : null} miss={!tier} size={28} />
              </span>
            );
          })}
        </div>
        <p className="practice-total">{total}<span> / {maxScore}</span></p>
        {newBest ? <p className="perfect-badge">New practice best</p> : <p className="muted small">Practice best · {best}</p>}
        <ul className="practice-results">
          {pack.prompts.map(({ category, question, source, answers }, i) => {
            const find = finds[i];
            return (
              <li key={category}>
                <details>
                  <summary>
                    <span><strong>{category}</strong> · {find?.name ?? "Passed"}</span>
                    <span>{find ? `+${TIER_POINTS[find.tier]}` : "0"}</span>
                  </summary>
                  <p>{question}</p>
                  <ul className="practice-bank">
                    {answers.map((answer) => (
                      <li key={answer.name}><span>{answer.name}</span><TierBadge tier={TIER_LABELS[answer.tier]} /></li>
                    ))}
                  </ul>
                  <p className="small"><a href={source[1]}>{source[0]}</a></p>
                </details>
              </li>
            );
          })}
        </ul>
        <div className="game-actions">
          <button className="primary" onClick={() => begin((packIndex + 1) % PACKS.length)}>Next set</button>
          <button onClick={() => begin(packIndex)}>Practice again</button>
          <Link className="btn" href="/rarity">Today’s Rarity</Link>
        </div>
      </section>
    );
  }

  if (!current) return null;
  const find = phase === "reveal" ? finds[index] : null;
  const tier = find ? TIER_LABELS[find.tier] : undefined;
  const info = tierInfo(tier);
  const example = current.answers[0]!;
  return (
    <section className="card screen-in" aria-label="Practice dig" style={{ "--accent-h": categoryHue(current.category) } as React.CSSProperties}>
      <div className="round-head">
        <div className="round-meta">
          <span className="badge cat">Practice {index + 1} of {pack.prompts.length}</span>
          <span className="badge tier">{current.category}</span>
        </div>
        <strong>{total} pts</strong>
      </div>
      {phase === "answer" ? (
        <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
          <div className="prompt-block">
            <h1 id="practice-question" tabIndex={-1} ref={headingRef}>{current.question}</h1>
          </div>
          <label htmlFor="practice-answer" className="muted small">Your answer</label>
          <input id="practice-answer" ref={inputRef} value={guess} onChange={(event) => { setGuess(event.target.value); setNotice(""); }}
            aria-describedby="practice-question" aria-invalid={Boolean(notice)} type="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={120} />
          {notice && <p className="announce" role="alert">{notice}</p>}
          <div className="game-actions">
            <button className="primary" disabled={!normalize(guess)}>Lock answer</button>
            <button type="button" className="secondary" onClick={() => reveal(null)}>Pass</button>
          </div>
        </form>
      ) : (
        <>
          <div className={`reveal-card${find ? " tiered" : " miss-card"}${find?.tier === "top_find" ? " topfind" : ""}`}
            style={{ "--tier": info?.color, "--tier-light": info?.light, "--t-text": `${revealTiming(tier, Boolean(find)).text}ms` } as React.CSSProperties}>
            <DigScene tier={tier} correct={Boolean(find)} seed={`practice:${index}:${total}`} />
            <div className="reveal-text">
              <h1 className="reveal-name" tabIndex={-1} ref={headingRef}>{find?.name ?? "Round passed"}</h1>
              {find && tier ? (
                <>
                  <p><TierBadge tier={tier} withArt /> <strong>+{TIER_POINTS[find.tier]} points</strong></p>
                  <DepthGauge tier={tier} />
                </>
              ) : (
                <p><strong>{example.name}</strong> would score {TIER_POINTS[example.tier]} points.</p>
              )}
            </div>
          </div>
          <button className="primary practice-next" onClick={advance}>{finds.length === pack.prompts.length ? "View practice results" : "Next prompt"}</button>
        </>
      )}
    </section>
  );
}
