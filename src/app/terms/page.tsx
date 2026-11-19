import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms & rules" };

/** E32: concise terms/rules page at launch. No forced acceptance flow in this
 *  iteration; owner review may require one later. Draft pending sign-off. */
export default function TermsPage() {
  return (
    <div>
      <div className="hero" style={{ paddingBottom: 0 }}>
        <span className="puzzle-chip">
          <strong>Terms &amp; rules</strong>
          <span aria-hidden="true">·</span>
          <span>plain language</span>
        </span>
        <h1 className="grad-text">Terms &amp; rules</h1>
        <p className="muted" style={{ maxWidth: "38em" }}>
          What you can do here, what we ask of you, and how to reach us.
        </p>
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Playing</h2>
        <ul>
          <li>Deep Pick games are free, for personal, non-commercial entertainment.</li>
          <li>Everyone plays the same daily prompts. Answers are typed, not chosen.</li>
          <li>One ranked attempt per guest per day. Past dates replay unranked — once per date on Free, unlimited with Deep Pick+.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Submissions &amp; content</h2>
        <ul>
          <li>Keep suggested answers and corrections accurate and on-topic. Don&rsquo;t submit spam, abuse or personal data in the report form.</li>
          <li>Puzzles, prompts and answer banks are editorial content of this site. Please don&rsquo;t republish today&rsquo;s puzzle text elsewhere while it&rsquo;s live — link to the game instead.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Sharing results</h2>
        <ul>
          <li>Share links are spoiler-free and revoke-able. You are responsible for the links you share.</li>
          <li>Anyone with the link can view the result; comparison is only offered to viewers who completed the same puzzle and only when the sharer enabled it.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Fair play &amp; misuse</h2>
        <ul>
          <li>Play as yourself. Don&rsquo;t automate play, forge identity cookies, scrape the archive in bulk, or attempt to extract answer banks before a round resolves.</li>
          <li>Rate limits apply to keep the game available for everyone. Misuse may result in blocked access.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Contact &amp; privacy</h2>
        <p>
          Privacy details, retention and deletion are described on the{" "}
          <Link href="/privacy">privacy page</Link>. For rights requests or abuse reports, contact the site
          owner via the address published there.
        </p>
        <p className="muted small">
          This summary governs this site&rsquo;s games only. It is kept deliberately short; if it and the
          privacy page disagree, the privacy page wins on privacy matters.
        </p>
      </section>
    </div>
  );
}
