import type { Metadata } from "next";

export const metadata: Metadata = { title: "How to play Rarity" };

const TIERS: { tier: string; points: number; meaning: string }[] = [
  { tier: "Common", points: 25, meaning: "A likely first answer for most players." },
  { tier: "Uncommon", points: 45, meaning: "Recognisable with a little recall." },
  { tier: "Rare", points: 65, meaning: "Often overlooked, familiar to enthusiasts." },
  { tier: "Deep cut", points: 85, meaning: "Unusual and satisfying to remember." },
  { tier: "Top find", points: 100, meaning: "An especially rewarding valid answer." },
];

export default function HowToPlay() {
  return (
    <div>
      <div className="hero" style={{ paddingBottom: 0 }}>
        <span className="puzzle-chip">
          <strong>Rarity</strong>
          <span aria-hidden="true">·</span>
          <span>how to play</span>
        </span>
        <h1 className="grad-text">How to play</h1>
        <p style={{ maxWidth: "36em" }}>
          Every day, five general-knowledge prompts. Type <strong>one correct answer</strong> for
          each — and the less obvious your answer, the more it scores. Up to 500 points a day.
        </p>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>A round</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>You get <strong>25 seconds</strong> per prompt. The timer starts when the round opens and keeps running across a refresh or tab switch.</li>
          <li>Type your answer and press <strong>Lock answer</strong> (or Enter). You can also <strong>Pass</strong> at any time for zero.</li>
          <li>Not recognised? You get the message &ldquo;Answer not recognised&rdquo; and the clock keeps running. After <strong>three</strong> unrecognised entries, your next well-formed entry is final.</li>
          <li>A close spelling may offer <strong>&ldquo;Did you mean …?&rdquo;</strong>. You always choose: Confirm submits the correction, Edit returns to the input. The offer expires with the round timer — confirm or edit before the deadline. At most two suggestions per round.</li>
          <li>When time runs out the round resolves as Time expired. Nothing you typed is submitted for you.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Scoring</h2>
        <p className="muted small">Fixed editorial tiers — the same answer always earns the same points, and popularity never changes your score.</p>
        <div style={{ display: "grid", gap: 8 }}>
          {TIERS.map((t) => (
            <div key={t.tier} className="mark-row" style={{ padding: "10px 14px" }}>
              <span className="badge tier" style={{ minWidth: 86, textAlign: "center" }}>{t.tier}</span>
              <strong style={{ minWidth: 34 }}>{t.points}</strong>
              <span className="muted small">{t.meaning}</span>
            </div>
          ))}
        </div>
        <p className="muted small" style={{ marginBottom: 0 }}>Miss, pass or time expired score 0 — but five passes still count as a completed day for your streak.</p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>After the game</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li><strong>Recap:</strong> five outcomes, your rarest find, and a review of every answer with common examples and deep cuts.</li>
          <li><strong>Collection:</strong> Deep cuts and Top finds you unlock are kept as cards, across days.</li>
          <li><strong>Share:</strong> a spoiler-free text with your total and five marks — never the answers. Friends only see the comparison after finishing the same puzzle.</li>
          <li><strong>Archive:</strong> every past date replays unranked and never affects your streak — once per date on Free, unlimited with Deep Pick+.</li>
        </ul>
      </section>

      <p className="muted small">
        Playing as a guest: progress is tied to your browser, no sign-up needed.
      </p>
      <div className="game-actions">
        <a className="btn primary" href="/rarity/practice">Try an untimed practice dig</a>
        <a className="btn" href="/rarity">Today&rsquo;s Rarity</a>
      </div>
    </div>
  );
}
