import type { Metadata } from "next";
import DeleteDataButton from "@/components/DeleteDataButton";

export const metadata: Metadata = { title: "Privacy" };

export default function Privacy() {
  const controller = process.env.PRIVACY_CONTROLLER?.trim();
  const contact = process.env.PRIVACY_CONTACT_EMAIL?.trim();
  const processors = process.env.PRIVACY_PROCESSORS?.trim();
  const publishedDetails = controller && contact && processors;

  return (
    <div>
      <div className="hero">
        <span className="puzzle-chip">
          <strong>Deep Pick</strong>
          <span aria-hidden="true">·</span>
          <span>privacy &amp; cookies</span>
        </span>
        <h1 className="grad-text">Privacy &amp; cookies</h1>
        <p style={{ maxWidth: "36em" }}>
          This notice describes exactly what Deep Pick stores, why, for how long,
          and what you can do about it.
        </p>
        {!publishedDetails && <p className="muted small">Preview notice pending the operator’s launch review.</p>}
      </div>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Who is responsible</h2>
        <p>{controller ? <>The controller for this site is <strong>{controller}</strong>.</> : "Controller details will be published before launch."}</p>
        {contact && <p>Send privacy questions and rights requests to <a href={`mailto:${contact}`}>{contact}</a>.</p>}
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>The session cookie (strictly necessary)</h2>
        <p>
          A session cookie identifies your browser so your history, streaks and
          collection work without an account. The cookie stores a random token.
          Deep Pick links it to your play history. The cookie is HttpOnly,
          SameSite=Lax and Secure on the hosted site.
        </p>
        <p className="muted small">
          This cookie is strictly necessary to provide the service you asked for
          (keeping your in-progress game), which is the basis for the consent
          exemption under ePrivacy guidance. No optional cookies or trackers are
          set. Clearing site data starts a fresh identity.
        </p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>What we store, and for how long</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>Your attempts, scores, streak and collection — tied to the cookie token, never to a name or email. Kept while you stay active; guest-linked records are purged after 12 months of inactivity.</li>
          <li>Answers you lock in and your share-result tokens — deleted earlier by you via “Delete my data” (below), or with your account records.</li>
          <li>Unsubmitted answer drafts, practice and Expedition bests, and your Relic Hunt journal stay in this browser. “Delete my data” clears them along with your saved games. Your Expedition sound preference stays on this device.</li>
          <li>An Expedition challenge link contains the cave seed and your score target. Anyone with the link can play the same cave.</li>
          <li>Content reports you submit include the prompt revision, issue type, term, reason, and any matched answer or supporting link you supply. Only editorial operators can see them. Analytics records the report event without the text. Reports are retained for 12 months after closure.</li>
          <li>Aggregate, anonymous event counts (starts, resolves, completions, shares, rejected attempts) — no guest identifiers. Granular events 90 days; anonymous daily rollups 12 months.</li>
          <li>Operator logs — server error logs only; player submissions are not logged.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Processors</h2>
        <p>
          {processors || "Hosting and database provider details will be published before launch."}
        </p>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Your rights</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li><strong>Access</strong> — request a copy of what is tied to this browser.</li>
          <li><strong>Erasure</strong> — use “Delete my data” below, or ask via the contact address.</li>
          <li><strong>Rectification and objection</strong> — via the contact address; content reports cover factual corrections.</li>
        </ul>
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>Delete my data</h2>
        <p>
          Deleting your game data clears your attempts, scores, streaks, collection and
          daily result links. The game starts a fresh identity after deletion.
        </p>
        <DeleteDataButton />
      </section>

      <section className="card">
        <h2 style={{ marginTop: 0 }}>What we do not do</h2>
        <ul style={{ paddingLeft: 20, margin: 0 }}>
          <li>No advertising, third-party analytics, or cross-site tracking.</li>
          <li>No sale of data.</li>
          <li>The game does not collect an email address during play.</li>
          <li>No age gate, and no content directed at children; the games are general-knowledge entertainment.</li>
        </ul>
      </section>
    </div>
  );
}
