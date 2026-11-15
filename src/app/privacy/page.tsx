import type { Metadata } from "next";
import DeleteDataButton from "@/components/DeleteDataButton";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <div>
      <div className="hero" style={{ paddingBottom: 0 }}>
        <span className="puzzle-chip">
          <strong>DeepPick</strong>
          <span aria-hidden="true">·</span>
          <span>privacy</span>
        </span>
        <h1 className="grad-text">What we store</h1>
        <p style={{ maxWidth: "36em" }}>
          A plain-language summary of the data this site keeps. This page is
          informational, not a legal policy — a formal privacy policy is a
          launch-blocking decision still to be made.
        </p>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>The only cookie</h2>
        <p>
          One functional cookie (an opaque random token) identifies your browser
          so your game history, streaks and collection work without an account.
          It is HttpOnly, SameSite=Lax, and Secure in production. It contains no
          personal information and is not used for tracking.
        </p>
        <p className="muted small">
          Clearing site data starts a fresh identity. Account sign-in and
          cross-device sync do not exist yet.
        </p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Server-side data</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>Your attempts, scores and streak — tied to the cookie token, not to any name or email.</li>
          <li>Answers you lock in and your shared result tokens.</li>
          <li>Content reports you submit (proposed answer, reason, optional URL) — visible only to editorial operators.</li>
          <li>Aggregate, anonymous event counts (games started, rounds resolved, completions, shares) — no guest identifiers.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Delete my data</h2>
        <p>
          You can delete everything tied to this browser in one step: attempts,
          scores, streaks, collection and share links. This cannot be undone —
          after deleting, the game starts a fresh identity.
        </p>
        <DeleteDataButton />
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>What we do not do</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>No advertising, analytics third parties, or cross-site tracking.</li>
          <li>No sale of data.</li>
          <li>No emails — we have no address to send them to.</li>
        </ul>
      </section>

      <p className="muted small">
        Questions or a data-removal request:{" "}
        <a href="/rarity">get in touch via a content report in the game</a> for
        now — a proper contact channel is part of the pre-launch checklist.
      </p>
    </div>
  );
}
