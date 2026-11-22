"use client";

import ExpeditionScene from "@/components/ExpeditionScene";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { DepthGauge, DigScene, PixelSprite, SPRITES, TierArt, TierBadge, revealTiming, type SpriteDef } from "@/components/PixelArt";
import { TIER_LABELS, TIER_POINTS } from "@/domain/scoring";
import { normalize } from "@/domain/text";
import type { PracticePack } from "@/lib/practice-packs";
import { PRACTICE_SETS } from "@/lib/practice-sets";
import {
  beatsFind,
  HUNT_JOURNAL_PREFIX,
  huntCollection,
  matchDigAnswer,
  mergeHuntJournals,
  readHuntJournal,
  recordHuntFind,
  siteProgress,
  type DigFind,
  type HuntJournal,
} from "@/lib/relic-hunt";
import { categoryHue, tierInfo } from "@/lib/theme";

type Phase = "sites" | "answer" | "choose" | "risk" | "reveal" | "results";
type RoundResult =
  | { outcome: "banked" | "deeper"; find: DigFind }
  | { outcome: "lost"; find?: DigFind; held: DigFind }
  | { outcome: "skipped" };

const SITE_RELICS: Record<string, { name: string; sprite: SpriteDef }> = {
  "first-dig": { name: "Brass Compass", sprite: SPRITES.relicCompass },
  "curiosity-cabinet": { name: "Specimen Vial", sprite: SPRITES.relicVial },
  "game-day": { name: "Winner’s Cup", sprite: SPRITES.relicCup },
  "border-crossing": { name: "Wayfinder’s Map", sprite: SPRITES.relicMap },
  "pop-time-capsule": { name: "Lost Mixtape", sprite: SPRITES.relicCassette },
  "natural-wonders": { name: "Ammonite Fossil", sprite: SPRITES.relicAmmonite },
};

function relicAt(siteId: string) {
  return SITE_RELICS[siteId] ?? SITE_RELICS["first-dig"]!;
}

function points(result: RoundResult): number {
  return result.outcome === "banked" || result.outcome === "deeper" ? TIER_POINTS[result.find.tier] : 0;
}

function loadJournal(pack: PracticePack): HuntJournal {
  try {
    return readHuntJournal(pack, window.localStorage.getItem(HUNT_JOURNAL_PREFIX + pack.id));
  } catch {
    return readHuntJournal(pack, null);
  }
}

function saveJournal(pack: PracticePack, journal: HuntJournal) {
  try {
    window.localStorage.setItem(HUNT_JOURNAL_PREFIX + pack.id, JSON.stringify(journal));
  } catch {
    // The journal can still be used during this session.
  }
}

function SiteJournal({ pack, journal, selectSite }: {
  pack: PracticePack;
  journal: HuntJournal;
  selectSite?: (id: string) => void;
}) {
  const progress = siteProgress(pack, journal);
  return (
    <details className="card hunt-journal">
      <summary>Field journal <span className="muted small">{progress.discovered}/{progress.available} answers found</span></summary>
      {selectSite && (
        <select aria-label="Journal site" value={pack.id} onChange={(event) => selectSite(event.target.value)}>
          {PRACTICE_SETS.map((site) => <option key={site.id} value={site.id}>{site.title}</option>)}
        </select>
      )}
      <ol>
        {pack.prompts.map((prompt, index) => {
          const discovered = progress.prompts[index]!;
          return (
            <li key={prompt.question}>
              <span className="hunt-journal-category">
                <strong>{prompt.category}</strong>
                {discovered.deep && <span className="hunt-status">Deep find recorded</span>}
              </span>
              <p className="muted small">{prompt.question}</p>
              {discovered.answers.length ? (
                <ul className="hunt-journal-finds">
                  {discovered.answers.map((answer) => (
                    <li key={answer.name}><span>{answer.name}</span><TierBadge tier={TIER_LABELS[answer.tier]} /></li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">No answers found yet.</p>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function CopyChallenge({ pack, results }: { pack: PracticePack; results: RoundResult[] }) {
  const [status, setStatus] = useState("");
  const [fallback, setFallback] = useState("");
  const max = pack.prompts.length * TIER_POINTS.top_find;

  async function copyChallenge() {
    const url = new URL("/rarity/hunt", window.location.origin);
    url.searchParams.set("site", pack.id);
    const total = results.reduce((sum, result) => sum + points(result), 0);
    url.searchParams.set("target", String(total));
    const message = [
      `Deep Pick Relic Hunt · ${pack.title}`,
      `${total}/${max} points · ${results.map(points).join(" · ")}`,
      `Can you dig deeper? ${url}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(message);
      setFallback("");
      setStatus("Challenge copied to your clipboard.");
    } catch {
      setFallback(message);
      setStatus("Select and copy the challenge below.");
    }
  }

  return (
    <div className="hunt-share">
      <button className="secondary" onClick={copyChallenge}>Copy challenge</button>
      <p className="small" role="status">{status}</p>
      {fallback && <textarea aria-label="Challenge text" readOnly rows={3} value={fallback} onFocus={(event) => event.target.select()} />}
    </div>
  );
}

const emptyJournals = () => Object.fromEntries(PRACTICE_SETS.map((pack) => [pack.id, readHuntJournal(pack, null)]));

export default function RelicHunt({ initialSite, targetScore, dailySite, date }: { initialSite?: string; targetScore?: number; dailySite: string; date: string }) {
  const [phase, setPhase] = useState<Phase>("sites");
  const [siteId, setSiteId] = useState(initialSite);
  const [journalSiteId, setJournalSiteId] = useState(initialSite);
  const [results, setResults] = useState<RoundResult[]>([]);
  const [held, setHeld] = useState<DigFind>();
  const [guess, setGuess] = useState("");
  const [notice, setNotice] = useState("");
  const [journals, setJournals] = useState<Record<string, HuntJournal>>(emptyJournals);
  const [earnedRelic, setEarnedRelic] = useState(false);
  const [newDiscovery, setNewDiscovery] = useState(false);
  const [newBest, setNewBest] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const played = useRef(false);

  const pack = PRACTICE_SETS.find((site) => site.id === siteId) ?? PRACTICE_SETS[0]!;
  const journal = journals[pack.id]!;
  const progress = siteProgress(pack, journal);
  const collection = useMemo(() => huntCollection(PRACTICE_SETS, journals), [journals]);
  const { sites, relics, perfect, nextRelic, nextPerfect } = collection;
  const cabinetFilled = !nextRelic;
  const cleanSweep = cabinetFilled && !nextPerfect;
  const maxScore = pack.prompts.length * TIER_POINTS.top_find;
  const challenge = pack.id === initialSite && targetScore !== undefined && targetScore <= maxScore ? targetScore : undefined;
  const total = results.reduce((sum, result) => sum + points(result), 0);
  const index = phase === "reveal" ? results.length - 1 : results.length;
  const current = pack.prompts[index];
  const result = results[index];

  useEffect(() => {
    setJournals((previous) => Object.fromEntries(PRACTICE_SETS.map((site) =>
      [site.id, mergeHuntJournals(previous[site.id]!, loadJournal(site))],
    )));
  }, []);

  useEffect(() => {
    if ((phase === "answer" || phase === "risk") && !window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.focus();
    } else if (played.current) {
      headingRef.current?.focus();
    }
  }, [phase, index]);

  function begin(next: PracticePack) {
    played.current = true;
    setSiteId(next.id);
    setJournalSiteId(next.id);
    setPhase("answer");
    setResults([]);
    setHeld(undefined);
    setGuess("");
    setNotice("");
    setEarnedRelic(false);
    setNewDiscovery(false);
    setNewBest(false);
  }

  function updateJournal(next: HuntJournal) {
    setJournals((saved) => ({ ...saved, [pack.id]: next }));
    saveJournal(pack, next);
  }

  function discover(find: DigFind) {
    if (!current) return;
    const saved = mergeHuntJournals(journal, loadJournal(pack));
    const next = recordHuntFind(saved, current, find);
    setNewDiscovery(next !== saved);
    if (siteProgress(pack, saved).depth < pack.prompts.length && siteProgress(pack, next).depth === pack.prompts.length) {
      setEarnedRelic(true);
    }
    updateJournal(next);
  }

  function nextPrompt(finished: RoundResult[] = results) {
    setResults(finished);
    setHeld(undefined);
    setGuess("");
    setNotice("");
    setNewDiscovery(false);
    if (finished.length < pack.prompts.length) {
      setPhase("answer");
      return;
    }
    const saved = mergeHuntJournals(journal, loadJournal(pack));
    const score = finished.reduce((sum, round) => sum + points(round), 0);
    const improved = saved.best === null || score > saved.best;
    setNewBest(improved && score > 0);
    updateJournal({ ...saved, best: improved ? score : saved.best });
    setPhase("results");
  }

  function reveal(round: RoundResult) {
    setResults([...results, round]);
    setPhase("reveal");
  }

  function submit() {
    if (!current || !normalize(guess)) return;
    const find = matchDigAnswer(current, guess);
    if (phase === "risk" && held) {
      if (find) discover(find);
      reveal(find && beatsFind(held, find) ? { outcome: "deeper", find } : { outcome: "lost", find, held });
      return;
    }
    if (!find) {
      setNotice("That answer isn’t in this site’s bank. Check the spelling or try another.");
      inputRef.current?.focus();
      return;
    }
    discover(find);
    setNotice("");
    if (find.tier === "top_find") {
      reveal({ outcome: "banked", find });
    } else {
      setHeld(find);
      setPhase("choose");
    }
  }

  if (phase === "sites") {
    const journalSite = PRACTICE_SETS.find((site) => site.id === journalSiteId) ?? pack;
    const linkedSite = !played.current && PRACTICE_SETS.find((site) => site.id === initialSite);
    const dailyPack = PRACTICE_SETS.find((site) => site.id === dailySite);
    const featured = challenge !== undefined ? pack : linkedSite || dailyPack;
    return (
      <div className="hunt-screen screen-in">
        <header className="hunt-intro">
          <ExpeditionScene room="ruins" className="cave-masthead-art" />
          <div>
            <h1 ref={headingRef} tabIndex={-1}>Relic Hunt</h1>
            <p>Explore the ruins at your own pace. Bank each find or dig deeper for a rarer answer and risk the points you’ve earned.</p>
            <p className="small">Find a Deep cut or Top find in every prompt at a site to claim its relic. Every correct answer goes in your field journal.</p>
          </div>
          <PixelSprite sprite={SPRITES.relicCompass} size={108} className="hunt-hero-art" />
        </header>
        {challenge !== undefined && (
          <div className="hunt-stakes hunt-cover-challenge">
            <p>{pack.title} challenge · Beat <strong>{challenge} / {maxScore}</strong></p>
            <button className="primary" onClick={() => begin(pack)}>Play challenge</button>
          </div>
        )}
        {!linkedSite && dailyPack && (
          <div className="hunt-stakes hunt-cover-challenge">
            <p>Today’s site · <strong>{dailyPack.title}</strong> · <time dateTime={date}>{date}</time></p>
            <button className="primary" onClick={() => begin(dailyPack)}>Dig today’s site</button>
          </div>
        )}
        <section aria-labelledby="hunt-cabinet">
          <div className="hunt-cabinet-heading">
            <h2 id="hunt-cabinet">Relic cabinet</h2>
            <span className="hunt-status small">{relics}/{sites.length} relics</span>
          </div>
          {cabinetFilled && (
            <p className="muted small">{cleanSweep ? "Clean sweep! Every site has a perfect score." : `Cabinet filled. Go for a perfect score on every site. ${perfect}/${sites.length} so far.`}</p>
          )}
          <ul className="hunt-sites">
            {sites.map(({ pack: site, relic, depth, best, maxScore }) => {
              const item = relicAt(site.id);
              const isFeatured = featured?.id === site.id;
              const showGuide = isFeatured && challenge === undefined;
              const nextLabel = relic ? "Chase a perfect score" : best === null && depth === 0 ? "Start here" : "Continue here";
              return (
                <li key={site.id}>
                  <button className={`hunt-site${isFeatured ? " featured" : ""}`} onClick={() => begin(site)}>
                    <span className={`hunt-relic-slot${relic ? " recovered" : ""}`}>
                      <PixelSprite sprite={item.sprite} size={36} />
                    </span>
                    <span>
                      <strong>{site.title}</strong>
                      <small>{site.prompts.map(({ category }) => category).join(" · ")}</small>
                      <span className="hunt-site-status">{relic ? item.name : `${depth}/${site.prompts.length} prompts cleared`}</span>
                      {best !== null && <small>{best === maxScore ? "Perfect score" : `Best ${best}/${maxScore}`}</small>}
                    </span>
                    {showGuide && <span className="hunt-site-next">{nextLabel}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <SiteJournal pack={journalSite} journal={journals[journalSite.id]!} selectSite={setJournalSiteId} />
        <div className="game-actions">
          <Link className="btn" href="/rarity/duel">Play a two-player duel</Link>
          <Link className="btn" href="/rarity/practice">Training Dig</Link>
          <Link className="btn" href="/rarity">Daily Dig</Link>
        </div>
      </div>
    );
  }

  if (phase === "results") {
    const captured = progress.depth === pack.prompts.length;
    const filledNow = earnedRelic && cabinetFilled;
    const sweptNow = newBest && cleanSweep;
    const retryChallenge = challenge !== undefined && total < challenge;
    const nextSite = captured && !retryChallenge ? (nextRelic ?? nextPerfect)?.pack : pack;
    const item = relicAt(pack.id);
    const recapTitle = sweptNow ? "Clean sweep!" : filledNow ? "Cabinet complete!" : earnedRelic ? "Relic recovered!" : "Hunt complete";
    const recapArt = sweptNow ? SPRITES.crown : filledNow ? SPRITES.chestOpen : captured ? item.sprite : SPRITES.chest;
    return (
      <div className="hunt-screen screen-in">
        <section className={`card recap-hero hunt-recap${filledNow || sweptNow ? " hunt-finale" : ""}`} aria-labelledby="hunt-results">
          <PixelSprite sprite={recapArt} size={64} />
          <h1 id="hunt-results" ref={headingRef} tabIndex={-1}>{recapTitle}</h1>
          <p>{captured ? `${item.name} · ${pack.title}` : pack.title}</p>
          <div className="haul" aria-label={results.map((round) => points(round) + " points").join(", ")} role="img">
            {results.map((round, ordinal) => {
              const tier = points(round) > 0 && "find" in round && round.find ? TIER_LABELS[round.find.tier] : null;
              return (
                <span className="haul-slot" key={ordinal}>
                  <TierArt tier={tier} miss={!tier} size={27} />
                </span>
              );
            })}
          </div>
          <p className="practice-total">{total}<span> / {maxScore}</span></p>
          {challenge !== undefined && (
            <p className="hunt-challenge-result">{total > challenge ? "Challenge beaten" : total === challenge ? "Challenge tied" : "Challenge score"} · {challenge} / {maxScore}</p>
          )}
          {!captured && <p className="hunt-status">{progress.depth} of {pack.prompts.length} prompts with a deep find</p>}
          <p className="muted small">{newBest ? "New hunt best" : `Your hunt best · ${journal.best}/${maxScore}`}</p>
          <div className="hunt-recap-cabinet">
            <ul aria-hidden="true">
              {sites.map(({ pack: site, relic }) => (
                <li key={site.id} className={`hunt-relic-slot${relic ? " recovered" : ""}`}>
                  <PixelSprite sprite={relicAt(site.id).sprite} size={26} />
                </li>
              ))}
            </ul>
            <p className="hunt-status">{relics} of {sites.length} relics collected</p>
            {nextPerfect && cabinetFilled && <p className="small muted">{perfect} of {sites.length} perfect sites. Score {nextPerfect.maxScore} at {nextPerfect.pack.title} next.</p>}
            {cleanSweep && <p className="small muted">Every site scored perfectly.</p>}
          </div>
          <div className="game-actions">
            {nextSite ? (
              <>
                <button className="primary" onClick={() => begin(nextSite)}>{nextSite.id === pack.id ? "Hunt again" : `Play ${nextSite.title}`}</button>
                <button className="secondary" onClick={() => setPhase("sites")}>View relic cabinet</button>
              </>
            ) : (
              <>
                <button className="primary" onClick={() => setPhase("sites")}>View relic cabinet</button>
                <button className="secondary" onClick={() => begin(pack)}>Hunt again</button>
              </>
            )}
          </div>
          <CopyChallenge pack={pack} results={results} />
        </section>
        <SiteJournal pack={pack} journal={journal} />
      </div>
    );
  }

  if (!current) return null;
  const banked = result?.outcome === "banked" || result?.outcome === "deeper";
  const activeFind = phase === "choose" ? held : banked ? result.find : undefined;
  const tier = activeFind && TIER_LABELS[activeFind.tier];
  const info = tierInfo(tier);
  const inRisk = phase === "risk" && held;
  const choosing = phase === "choose" && held;
  const showingAnswer = phase === "answer" || phase === "risk";

  return (
    <div className="hunt-screen">
      <section className="card hunt-round screen-in" aria-label="Relic Hunt" style={{ "--accent-h": categoryHue(current.category) } as CSSProperties}>
        <div className="round-head">
          <div className="round-meta">
            <span className="badge cat">Hunt {index + 1} of {pack.prompts.length}</span>
            <span className="badge tier">{current.category}</span>
          </div>
          <strong>{total} pts</strong>
        </div>
        {showingAnswer ? (
          <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <div className="prompt-block">
              <h1 id="hunt-question" tabIndex={-1} ref={headingRef}>{current.question}</h1>
            </div>
            {inRisk && (
              <p className="hunt-stakes" id="hunt-stakes">
                <strong>{inRisk.name} is worth {TIER_POINTS[inRisk.tier]} points.</strong>{" "}
                A rarer answer replaces it. An equal, lower, or unrecognised answer scores zero.
              </p>
            )}
            <label htmlFor="hunt-answer" className="muted small">{inRisk ? "Your deeper answer" : "Your answer"}</label>
            <input id="hunt-answer" ref={inputRef} value={guess}
              onChange={(event) => { setGuess(event.target.value); setNotice(""); }}
              aria-describedby={inRisk ? "hunt-question hunt-stakes" : "hunt-question"} aria-invalid={Boolean(notice)}
              type="text" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" maxLength={120} />
            {notice && <p className="announce" role="alert">{notice}</p>}
            <div className="game-actions">
              <button className="primary" disabled={!normalize(guess)}>{inRisk ? "Risk the find" : "Lock answer"}</button>
              {inRisk ? (
                <button type="button" className="secondary" onClick={() => { setGuess(""); setPhase("choose"); }}>Back to choice</button>
              ) : (
                <button type="button" className="secondary" onClick={() => reveal({ outcome: "skipped" })}>Pass</button>
              )}
            </div>
          </form>
        ) : (
          <>
            <div className={`reveal-card${activeFind ? " tiered" : " miss-card"}${activeFind?.tier === "top_find" ? " topfind" : ""}`}
              style={{ "--tier": info?.color, "--tier-light": info?.light, "--t-text": `${revealTiming(tier, Boolean(activeFind)).text}ms` } as CSSProperties}>
              <DigScene key={`${index}:${phase}`} tier={tier} correct={Boolean(activeFind)} seed={`hunt:${pack.id}:${index}:${phase}`} />
              <div className="reveal-text">
                <h1 className="reveal-name" tabIndex={-1} ref={headingRef}>
                  {activeFind?.name ?? (result?.outcome === "lost" ? "Find lost" : "Round passed")}
                </h1>
                {tier && activeFind && (
                  <>
                    <p><TierBadge tier={tier} withArt /> <strong>{TIER_POINTS[activeFind.tier]} points</strong></p>
                    <DepthGauge tier={tier} />
                  </>
                )}
                {choosing && <p>Keep these points, or try one answer from a higher tier.</p>}
                {result?.outcome === "deeper" && <p className="hunt-status">Deeper find banked</p>}
                {result?.outcome === "lost" && (
                  <p>
                    {result.find
                      ? `${result.find.name} is a ${TIER_LABELS[result.find.tier].toLowerCase()} answer. Keep it in your journal.`
                      : "That answer isn’t in this site’s bank."}{" "}
                    You lost the {TIER_POINTS[result.held.tier]} points you held.
                  </p>
                )}
                {newDiscovery && <p className="hunt-status">New journal entry</p>}
              </div>
            </div>
            {choosing ? (
              <div className="game-actions hunt-choices">
                <button className="primary" onClick={() => nextPrompt([...results, { outcome: "banked", find: choosing }])}>Bank {TIER_POINTS[choosing.tier]} points</button>
                <button className="secondary" onClick={() => { setGuess(""); setNewDiscovery(false); setPhase("risk"); }}>Dig deeper</button>
              </div>
            ) : (
              <button className="primary practice-next" onClick={() => nextPrompt()}>{results.length === pack.prompts.length ? "View hunt results" : "Next prompt"}</button>
            )}
          </>
        )}
      </section>
      <p className="small muted hunt-site-progress" aria-live="polite">
        <span>{pack.title}</span>
        <span>{progress.depth === pack.prompts.length ? "Relic found" : `${progress.depth}/${pack.prompts.length} prompts cleared`}</span>
      </p>
    </div>
  );
}
