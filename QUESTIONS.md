# QUESTIONS — clarity needed, decisions recorded, and open items

Companion to `Daily_Rarity_Web_Game_GLM_Handoff.md`. The handoff says to
record deviations and unresolved implementation questions — this is that
record. Every item below was worked through from the handoff.

## A. Clarifying questions (ANSWERED — see `docs/Deep_Pick_Open_Questions_for_GLM.md`)

The owner's answers doc resolves every item below. The current state per
question:

1. **Hosting and production database.** *Answered:* Netlify, separate staging
   and production projects, pooled hosted PostgreSQL, embedded Postgres stays
   local-only. Runbook added at `docs/DEPLOY.md` with `netlify.toml`.
2. **Brand name.** *Answered:* **Deep Pick** (aurora palette, sentence case,
   standalone site). UI, metadata, share captions and docs renamed; slugs and
   the `deeppick` package name unchanged.
3. **Editorial ownership.** *Answered:* GLM drafts, Jack (or delegate) signs
   off every live prompt. Delivered: 14-date draft batch
   (`content/rarity/batch1-drafts.json`) with source notes and eligible answer
   banks; publication requires `_meta.approvedBy` + the release command.
4. **Tier calibration.** *Answered:* fixed editorial tiers, small invited
   staging pilot through the existing unranked/demo workflow, no separate
   pilot feature; mis-rankings adjusted before publication, never rescored.
5. **Audience aggregates.** *Answered:* retain the implemented
   threshold-gated display (≥50 accepted, ≥5 picks); archive attempts and
   scores unaffected (E22 confirms pick-rate display, separate from points).
6. **Comparison semantics.** *Answered:* opt-in by the sharer (A6), viewer
   must have completed the same puzzle, runs labelled Daily/Archive, no
   friends list. This matches the shipped implementation.
7. **Guest privacy surface.** *Answered:* privacy surface retained;
   `/privacy` now carries a publishable notice draft with `[OWNER]` items for
   controller/contact/processors/retention (E29), plus "Delete my data" (E33).
8. **Themed days.** *Answered:* keep tags, distinct subtopics are editorial
   only (A8), no schema field; theme calendar owned by Jack/delegate, ≤1 theme
   per seven-day block for the first 14 release dates (E5); themed days keep
   the 500 maximum (E9).
9. **Archive numbering.** *Answered:* allocate once at first publication
   starting at #1, transaction-backed unique index, never recompute; staged
   puzzles hold no number; older insertions get an archive-only label (A9,
   commitment 4). Implemented in migration 0003 + importer + release command.
10. **Browser-flow test tooling.** *Answered:* keep Playwright mobile/desktop
    emulation + axe; real-device checklist (incl. VoiceOver and desktop screen
    reader) runs separately (`docs/MANUAL_QA.md`).
11. **Content report abuse protection.** *Answered:* private reports +
    existing guest/coarse network controls; no CAPTCHA/auth at launch (A11).
12. **Rate limiter persistence.** *Answered:* shared limiter **within this
    site's deployment** using PostgreSQL counters (A12). Implemented:
    `DK_LIMITER=db` fixed-window counters in `rate_limit_counters`
    (migration 0003), in-memory fallback for dev; thresholds unchanged.

## B. Deviations recorded (with the equivalent implementation used)

1. **Embedded PostgreSQL for local dev/test** instead of requiring Docker or a
   provisioned server (Docker daemon was not running on this machine;
   provisioning was out of scope). The application code path is identical via
   `DATABASE_URL`; production uses a real server. Recorded in README.
2. **Presentation DTOs live in `src/server/services/attempts.ts`** rather
   than a separate presentation module. Scoring, attempts, puzzle release and
   matching are distinct modules as required; the DTO types/builders are
   co-located with the attempt engine. Split later if the contract grows.
3. **Rate limiting is per-process, in-memory.** Equivalent for single node;
   see question 12.
4. **No CSS framework** — hand-written design tokens in `globals.css`
   (mobile-first, 320 px usable, ≥44 px touch targets, visible focus,
   reduced-motion support). A component library can be layered on later.
5. **Optional audience aggregates not built** (question 5). Nothing scores
   differently because of it — points come solely from fixed editorial tiers.
6. **Answer cards have no imagery/icons yet.** The card slot, tier label and
   Top-find reveal animation exist; media metadata fields are in the schema
   but no asset pipeline (handoff: imagery is optional; attribution/rights
   must then be recorded).
7. **Estimation routes are reserved, not stubbed visually.** Per the handoff's
   partial-rollout rule the unreleased game is simply absent from navigation;
   `/estimation` 404s until its handoff is implemented.
8. **Local saving of draft input** (handoff marks it optional) is not
   implemented — never required for scoring.

## C. Item-by-item coverage notes (what the handoff asked → where it stands)

### Shared website contract

*Reclassified per the answers doc (section C disposition): shared-site
wording gives way to the standalone Deep Pick site; **auto-confirmation is
reversed** (explicit Confirm/Edit); **collection identity is game-wide
entity keys**; **release numbering allocates once at publication**. See D++
round 5 for the implementation ledger.*

| Item | Status |
|---|---|
| One website, one brand, shared landing page, guests, HTTPS | Done (`/` landing with Rarity primary; game cards with Play/Continue + completion status) |
| `/rarity` route, own attempt/score/history/streak | Done |
| Archive index + `/rarity/archive/YYYY-MM-DD`, ranked-window Continue, unranked replay once, completed recap | Done (replay "once" enforced by `(guest, puzzle, mode)` uniqueness) |
| `/rarity/collection` guest collection | Done (All + category filter, most-recent first, empty state) |
| `/result/{publicToken}` view links, revoke, neutral unavailable page | Done |
| Next.js App Router + TS + Postgres + versioned SQL migrations + typed domain layer | Done |
| 00:00 UTC global reset, server-authoritative clock, browser-tz countdown display | Done |
| Opaque guest token, HttpOnly SameSite=Lax cookie, Secure in prod, server-side history | Done |
| 30-min finish window; expiry freezes ranked record as incomplete; offers unranked replay | Done (tested) |
| One scored attempt per guest/game/date (DB-unique `(guest, puzzle, mode)`) | Done (tested) |
| Home loads status without creating attempts; Start/resolve/advance explicit ops | Done |
| Reload restores committed state incl. resolved-round-waiting-for-Next | Done (tested) |
| One terminal outcome per round; request IDs; conflicting requests return saved state | Done (tested) |
| Row-lock protection across tabs | Done (tested) |
| Finalize attempt + completion date together; streak rules (current/best, unique dates, late completion credited once) | Done (tested) |
| Missing/unavailable puzzle states; future content never leaks | Done; DTO allowlists tested |
| Recap: 500 total, five labelled outcomes, next reset, review with expand, focus movement + announcements | Done |
| Spoiler-free share text + share sheet + copy fallback | Done (text tested to exclude answers) |
| Comparison only after viewer completes same puzzle; default off; mode labels; revoke | Done (tested) |
| A11y: text labels for every score state, reduced motion, touch/keyboard/SR controls, 320 px, no hover-only | Done in CSS/markup; Playwright covers focus, touch targets, 320 px and reduced motion; real-device SR pass remains manual |
| Imagery optional, no brand imitation, no interstitial before first question | Done (no imagery shipped) |
| Minimal analytics events, aggregated by date+game, no guest IDs in public analytics | Done (start, round_resolved, completion, share, report, theme) |
| Record contract tables (game, puzzle, prompt revision, attempt, attempt round, share result, content report) | Done (migration 0001) |
| Server boundary ops (status/start/resolve/advance/recap/share) with tagged results | Done (`/api/...` route handlers) |
| Editorial files + importer; public/private projections; answer keys excluded from client payloads/OG/static | Done (importer; payload-leak test) |
| Rate limits, parameterized DB, escaping, origin-checked write routes | Done (limits see Q12; text is never rendered as HTML — React escapes) |
| Source records, validation, atomic revisions, immutable published scoring, correction workflow | Done in importer/schema; correction-revision labelling is editorial process (question 3) |
| 14-release-date buffer | Not met by demo content — launch readiness target, editorial dependent (question 3) |
| Clean-setup verification, migrations, typecheck, tests, mobile+desktop happy path, commands, env names | Done (README); real-device pass manual |

### Rarity game requirements

| Item | Status |
|---|---|
| Five prompts, five distinct categories, themed-day rule | Done (enforced by importer) |
| Ready screen with number/date/instruction; prompt+scope+input+countdown together | Done |
| 25 s server deadline on first open; resume returns existing deadline; timer survives refresh/tab switches | Done (tested) |
| Lock answer single submission; deadline submission = Time expired; no auto-submit | Done (tested) |
| Blank/invalid inline rejection (not terminal, not counted); unrecognised message; ≤3 unrecognized then final entry; Pass secondary action | Done (tested) |
| Reveal with canonical name, rarity label, points, explanation; editor example on miss; score update | Done |
| Recap: rarest answer (tie-break: score then earliest round — implemented as strongest tier then first occurrence), review with common + deep cut + fact, accepted list behind disclosure | Done |
| Fixed tiers 25/45/65/85/100, max 500, aliases identical, ≥3 tiers + top find per prompt | Done (importer-enforced, tested) |
| Optional aggregates with thresholds | Not built (question 5) |
| Answer cards + Top-find distinctive reveal (works with reduced motion) | Done minus imagery (deviation 6) |
| Persistent collection: deep cut/top find, atomic unlocks, entity-keyed, find counts, strongest tier, first date, private | Done (tested) |
| Canonical records, collective answers (e.g. penguin) as own records, species→group alias rules | Done (schema + importer validation) |
| Lookup pipeline: NFKC/diacritics/apostrophes/collapse; exact match; single-edit confirm ≥5 chars incl. transposition; ≤2 suggestions; candidate token bound to guest/round/input/deadline; ambiguous → generic message | Done (unit + integration tested) |
| Editorial workflow: bounded universes, scope notes, ≥5-entry review rule, sources | Done in importer; content itself unreviewed (question 3) |
| "Suggest a missing answer or correction" on every recap prompt; private; CLI review | Done (`scripts/reports.ts`) |
| Example daily + match fixtures (kākāpō macron, ambiguous one-edit pair) | Done as synthetic fixtures (never live) |
| Rarity-specific acceptance tests | Done via automated tests listed in README, except: screen-reader smoke (manual), real-device flows (manual). The rendered-bundle leak scan is now automated (`scripts/leak-scan.ts`) |
| Post-first-release scope (History edition etc.) | Future product decision |

## D++. Implemented without waiting for section A answers

Everything below was buildable directly from the handoff text; each entry notes
which open question it partially closes.

**Round 4 (latest) — built without user input, all reversible:**

- **SEO/app metadata**: `robots.txt` + `sitemap.xml` (share views excluded —
  possession-of-link), web app manifest, and a code-drawn SVG favicon
  (original DeepPick mark: a pick descending into depth layers). No stock
  assets, nothing brand-final locked in.
- **Ops analytics script** (closes E.27 read side):
  `npx tsx scripts/analytics.ts [all|events|rate|attempts] [days]` —
  anonymous event counts, 429s by scope/path, attempt funnels + average
  scores per date/mode. Read-only, never prints guest IDs.
- **Manual QA checklist** (`docs/MANUAL_QA.md`, the handoff's pre-launch
  human pass): devices, touch ergonomics, screen-reader scripts, reduced
  motion, keyboard-only pass, real-network conditions, sharing unfurls,
  content sanity — with a sign-off table. Pure verification, no decisions.
- **Full archive replay e2e**: the archive test previously stopped after
  round 1, so archive *completion* had never executed in any test. It now
  plays all five rounds and asserts the recap opens with the
  "Archive (unranked)" marker. (Verified first against the DB that this was a
  test gap, not a product bug.)
- **Clean production-build rehearsal**: dev server stopped, `.next` wiped,
  `next build` clean with all routes present, dev server restarted, full
  suite re-run green.

**Round 3 — all reversible:**

- **Draft restore** (closes B.8 by implementing the handoff's optional
  behaviour): typed text survives a reload, per round, localStorage only,
  cleared on resolve; never required for scoring.
- **OG share card** (closes E.47 further): `/result/{token}` unfurls a
  generated spoiler-free image — game, puzzle number, date, total, five
  outcome marks. No prompts, answers or free text. Still missing: a designed
  static/branded card if wanted.
- **"Delete my data"** (closes E.33 provisionally): guest-initiated reset on
  `/privacy` — deletes attempts, rounds, collection, shares and the guest row,
  clears the cookie, starts a fresh identity. Confirm/keep-my-data flow.
- **Rate-limit analytics** (closes E.27 provisionally): every 429 is counted
  as an anonymous `rate_limited` event (scope: guest|ip + route path — never
  guest IDs or raw entries).
- **Rotation-safe HMAC** (closes E.41 provisionally): candidate tokens carry a
  key-ID prefix; `APP_SECRET_PREVIOUS` keeps in-flight tokens verifiable
  during a rotation. Unit-tested (2 new tests → 33 total).
- **Keyboard ergonomics formalised** (closes E.50): Enter starts, Enter locks,
  Enter advances — documented on the how-to-play page.
- **axe-core a11y audit** in the browser suite: serious/critical violations
  fail the run on every public page + the armed round. It immediately caught
  and fixed two real issues: unstyled in-text links used the browser-default
  blue (contrast fail) and the `.primary`/`.secondary` gradients didn't apply
  to anchor CTAs.
- **Styled 404 + error boundary with Retry**, `robots.txt` (excludes `/api/`
  and `/result/`), `metadataBase` + per-page metadata.
- **Editorial style guide draft** (`docs/EDITORIAL.md`): the handoff's
  editorial rules + shipped conventions, for the owner to approve or amend —
  nothing final until signed off.
- **`npm run verify`** composite release gate (typecheck → unit → e2e → smoke
  → leakscan).

**Round 2:**

- **Demo archive dates** (`content/rarity/demo-archive.json`): two past LOCAL
  DEMO dailies (#1 ordinary 2026-11-13, #2 themed "on the move" 2026-11-14) so
  the archive index, unranked replays, streak sequencing and themed-day display
  are all demonstrable locally. Demo content remains not-approved.
- **Audience aggregates** (closes A.5 provisionally): built exactly per the
  handoff spec — completed ranked daily runs only, counted once per
  attempt+ordinal, denominator = accepted responses, wording "X% of correct
  responses picked this", thresholds ≥50 responses / ≥5 picks, most-picked tie
  broken by canonical name, no rescoring, unranked runs excluded. The display
  is self-gating: invisible until real participation qualifies a prompt. If
  you wanted it built later instead, it is trivially removable (one DTO field).
- **Playwright device-emulation suite** (closes A.10 provisionally): mobile +
  desktop happy paths, keyboard-only play with visible focus, autocorrect
  auto-confirm, pass, reload-restore, archive replay, themed tag, 320 px
  overflow (caught and fixed a real header overflow), reduced motion,
  touch-target sizes. `npm run e2e`.
- **Answer-key leak scan** (`scripts/leak-scan.ts`, closes the last manual
  acceptance-test item): scans rendered pages, every referenced JS bundle and
  the status/start/state API payloads for all answer labels of today's and
  scheduled puzzles, masking legitimate prompt/scope text. `npm run leakscan`.
- **How-to-play page** (`/rarity/how-to-play`, closes E.48 provisionally):
  rules, tier table, autocorrect, pass, streaks, archive, collection, sharing.
- **Privacy summary page** (`/privacy`, closes part of A.7/E.29): plain-language
  account of exactly what is stored (cookie, server-side history, reports,
  anonymous aggregates). Explicitly marked informational — a formal policy
  remains a launch decision.
- **Share-page metadata** (closes E.47 partially): `/result/{token}` now
  generates OG title/description containing only game, puzzle number and date,
  and is `noindex` (possession-of-link access).
- **Fixed a real bug the new suite caught**: at 320 px the header nav's
  "Archive" link overflowed the viewport by ~3 px; nav now wraps.

Still deliberately NOT done (need your answers or are open questions):
sound effects (E.43), audience-aggregate display choice (A.5 — built
provisionally), formal privacy policy (A.7), rate-limit shared store (A.12),
settings surface (E.1), recap auto-reveal (E.2), replay-today (E.3), archive
scores in the index (E.4), streak milestones (E.5/E.55), theme calendar (E.5),
Estimation everything.

## D+. Recently implemented (closes part of section E)

- **Autocorrect (E.1, partially)**: implemented as a per-browser toggle on the
  round card (default ON, persisted to localStorage `dk_autocorrect`). When the
  server returns a single-candidate suggestion, the client auto-confirms it and
  announces "Auto-corrected to …". With the toggle off, the old explicit
  Confirm/Edit choice is shown. Whether this graduates to a real settings
  surface (sound, motion) is still question E.1.
- **UI/UX overhaul**: full glass/aurora design system in `globals.css`
  (per-category accent hues, timer ring, segmented progress dots, animated
  score count-up, reveal cards with tier accents, collection cards, archive
  rows, reduced-motion guards). Landing, archive index and collection restyled
  to match.

## D. Suggested next steps (my recommendation, in order)

1. ~~Answer questions 1–4~~ **Done** — answered by
   `docs/Deep_Pick_Open_Questions_for_GLM.md`; all A/E items and the five
   commitments are implemented (see D++ round 5 below).
2. Execute the manual QA pass (`docs/MANUAL_QA.md`) — the checklist and
   tooling are ready; the real-device/screen-reader execution needs a human.
   This is now the only open automated-vs-human gap for launch.
3. ~~Editorial batch #1~~ **Drafted** — `content/rarity/batch1-drafts.json`
   (14 dates, 2026-11-17 → 2026-11-30) awaits Jack's review; on sign-off,
   stage + release with `npm run release` (see README).
4. Owner completes the `[OWNER]` items in `/privacy` and approves the terms
   page, then staging deployment per `docs/DEPLOY.md` (host credentials,
   `DK_LIMITER=db`, staging DB).
5. Invite up to 20 testers on staging (E40); watch the D7 benchmark (E51).
6. Estimation handoff implementation (routes/identity/archive already shared).

## D++ Round 5 — answers-doc implementation (this session)

Everything below implements the five commitments and the section A/E rulings:

- **Commitment 1 (answer commitment):** auto-commit and its toggle removed.
  Suggestions always require explicit Confirm (auto-focused, Enter works) or
  Edit within the deadline; stale candidate tokens ignored; retry limits kept.
  E50 honoured: no global Enter on suggestions.
- **Commitment 2 (content isolation):** `DK_DEPLOYMENT=production` refuses
  unapproved content at import; dedicated release command (`scripts/release.ts`
  / `npm run release`) refuses demo files, missing `_meta.approvedBy`, `TODAY`
  and past dates; dry-run → atomic publish → status-endpoint verification.
  Demo files only import outside production. The Happy Death Day 2U alias was
  removed and the films are distinct entities; a demo-content contract test
  covers all three assertions.
- **Commitment 3 (collection identity):** entity IDs now derive game-wide
  (`stableId("entity","rarity",key)`), so counts/first-finds survive entity
  reuse across prompts; importer rejects a key mapping to two display names;
  cross-file key conflicts audited (none in the 575-key corpus).
- **Commitment 4 (release numbering):** staged puzzles insert with NULL
  `display_number` (no number locked); publication (import or release command)
  allocates max+1 inside a transaction backed by the new unique index
  (`puzzles_display_number_unique`); `backfill` flag added for archive-only
  insertions (A9). All 14 draft dates staged as scheduled with no numbers.
- **Commitment 5 (standalone identity):** "Deep Pick" across UI, metadata,
  manifest, OG image, share captions and docs; slugs and repo unchanged;
  share text now links the game's absolute URL.
- **A12/B3:** PostgreSQL shared rate-limit counters (`DK_LIMITER=db`) with
  in-memory fallback; every instance of a deployment counts toward the same
  guest/IP limits; 429 analytics unchanged (scope+path only, E27).
- **E2:** completion persists on the final resolve (refresh opens saved
  results); client keeps the explicit "View results" step.
- **E26:** `/api/game/rarity/status` exposes `yesterdayContinue` for an
  unfinished ranked daily inside its 30-minute finish window (00:00–00:30
  UTC); the ready screen offers "Continue yesterday's puzzle".
- **E4:** archive index shows your own daily total for completed dates and
  marks replay-only runs unranked; everyone else stays spoiler-free.
- **E52:** share text includes the theme name when present.
- **E12:** dated correction notes (puzzle-level `correction_note`/
  `correction_date`) render on affected recaps; `docs/EDITORIAL.md` updated
  with the decided rules (E5 calendar rule, E12 scoping, E14/E15/E16/E13
  naming/aliasing/zero-point rulings, E19 weekly review cadence).
- **E23/E34/E51:** migration 0003 adds `analytics_daily_rollups` +
  `rate_limit_counters`; `npm run maintenance` (rollups, 90-day granular
  purge, 12-month rollup purge, 12-month inactive-guest purge, D7 return
  benchmark) — run against the live DB successfully.
- **E29/E32/E33:** rewritten privacy/cookies notice (publishable; `[OWNER]`
  items pending sign-off), concise `/terms` page, "Delete my data" verified to
  delete attempts/unlocks/shares and clear the cookie (revoking shares).
- **E10:** optional Roughly Right link on home only when `ROUGHLY_RIGHT_URL`
  is set; only Deep Pick's state shows.
- **E49:** exact copy strings ("Today's puzzle isn't available yet", "Time
  expired", "Answer not recognised", "Couldn't connect. Try again.") with a
  shared network-failure path for every fetch.
- **E44:** ready copy "Answer five questions. Rarer correct answers score
  more — up to 500 points a day."
- **Deploy:** `netlify.toml` + `docs/DEPLOY.md` (staging/production projects,
  env vars incl. rotation procedure E41, backups E36, observability E39,
  launch gate E40 with ≤20 invited testers).
- **E24:** `scripts/merge-entities.ts` audited duplicate-entity merge
  (earliest first-find, strongest tier, summed counts; scores untouched).
- **A3:** `content/rarity/batch1-drafts.json` — 14 dated puzzles (5 prompts
  each, 6+ answers with tiers/sources), themed days 2026-11-19 "Night sky"
  and 2026-11-26 "Under the sea" (one per seven-day block), staged as
  scheduled fixtures, cross-file entity audit clean, importer validation
  green.

## D++ Round 6 — test hardening and final verification

- `scripts/release.ts`: `ContentFile` type and the release gates
  (`checkRelease`) are exported for tests; the CLI now runs only when executed
  directly (importing the module no longer triggers `main()`).
- New `tests/release.test.ts`: all release gates (approval, demo/fixture
  refusal, TODAY, malformed/past dates, empty/duplicate files) plus the shared
  PostgreSQL limiter (A12) against the integration database.
- **E4 privacy bug found and fixed:** with no viewer cookie, the archive-index
  query joined *any* guest's completed daily attempt, exposing a stranger's
  total to anonymous visitors. The join now requires a viewer
  (`$2::uuid IS NOT NULL AND a.guest_id = $2`); anonymous viewers see no
  attempt state at all. Regression-tested in `tests/integration.test.ts`
  (E4 test: ranked daily total shown to the owner, archive replays and
  anonymous viewers get null).
- E26 status-field browser assertion added (`yesterdayContinue` always
  present in the status payload); the E4 own-total display is covered
  server-side, since today's daily cannot appear in the archive index during
  a browser run.
- `docs/MANUAL_QA.md` extended: E26 window check, E4 archive-row total, E52
  theme share text, Enter-accepts-focus rule, `npm run verify` gate.
- Verification status: `npx tsc --noEmit` clean; 45 unit/integration tests
  passing; 20 Playwright browser tests passing; leak scan (103 labels) and
  HTTP smoke green.
- Ops note: vitest uses its own database (`LOCAL_DB_NAME=deeppick_test`);
  if a migration gains columns after it was applied there, drop that database
  to rebuild it from all migrations.

## D++ Round 7 — pixel-art presentation layer

- **Art direction:** retro 16-bit pixel look throughout — "Press Start 2P"
  display font for headings/scores/badges/buttons (body text stays in the
  readable sans for a11y contrast), zero border-radius, 2px chunky borders,
  hard offset shadows, coarse pixel grid + scanlines in the backdrop.
- **Sprite system** (`src/lib/pixel-sprites.ts` + `PixelSprite` in
  `src/components/PixelArt.tsx`): hand-drawn pixel matrices rendered as crisp
  SVG rects (no raster assets, infinite scale, animatable). Sprites: Pick the
  pickaxe mascot (blinking eyes, idle bob), gem, star, spark, dust, chest,
  trophy, crown, flame. Sprite data lives in a non-client module so server
  components can import it (importing values from a "use client" module
  yields client-reference proxies — the bug that produced the first 500s).
- **Tier-scaled reveal animations (the core ask):** every reveal plays a
  seeded particle burst scaled by rarity — Common: small gray/green dust
  puff; Uncommon: blue sparks; Rare: purple sparks + gems; Deep cut: gold
  burst + gems + soft screen shake; Top find: full gold star/gem burst +
  flash + hard shake + crown. Misses/passes get a subdued dark-dust droop.
  The revealed answer is accompanied by its tier sprite (crown/chest/gem/…).
- **Throughout:** mascot on landing + ready screens; pixel score chips;
  medal art on the recap scales with the total (dust → gem → trophy →
  crown); ≥300 totals get a celebration burst over the recap; collection
  cards show chest/gem/crown art by tier; streak pills use flame/trophy
  sprites instead of emoji.
- **A11y/motion:** everything decorative is aria-hidden; `prefers-reduced-
  motion` hides the FX layer and stops all animation (existing global rule +
  `.fx-layer` display none); verified by the reduced-motion Playwright test.
- **Verification:** typecheck clean; 45 unit/integration + 20 Playwright
  tests green (incl. 320px overflow, 44px targets, axe audit); manual
  screenshot tour of all FX states kept in `e2e/shots-art.manual.ts`
  (excluded from the suite; output in gitignored `shots/`).
- **Not available:** AI-generated raster illustrations (hero scene,
  celebration scene) — image generation was attempted but the provider had
  no credits; all art is hand-drawn SVG and the design does not depend on
  raster assets.

## D++ Round 8 — play-feel & seamlessness

- **Empty-lock guard:** "Lock answer" is disabled until the input has
  content and Enter is a no-op on empty — locking nothing is never an
  intentional skip (Pass exists for that), so the guard avoids a wasted
  round trip ("Type an answer before locking") and protects players who
  tap Enter just before the deadline.
- **Mobile typing:** iOS autocorrect and spellcheck are off for the answer
  input (proper nouns like "Weka" were being mangled to "Weak");
  `touch-action: manipulation` removes the double-tap-zoom delay on all
  interactive elements.
- **Motion polish:** per-round prompt entrance (stepped rise), score chip
  bump when it grows, countdown pulses in the last 5 seconds (thicker,
  scaling ring + number), recap rows cascade in, pixel-block loader
  replaces the shimmer bar.
- **Haptics:** light vibration on correct (tick; short flourish for
  Deep cut, longer for Top find), guarded behind `navigator.vibrate` —
  silent, no sound (E43 still honoured).
- **Guidance:** "Enter locks · Pass to skip" hint under the input; crown
  sprite next to the recap's rarest find.
- All additions are aria-hidden or text-only and fully disabled under
  `prefers-reduced-motion`; full `npm run verify` green (typecheck, 45 +
  20 tests, smoke, leak scan).

## D++ Round 9 — keyboard continuity & robustness

- **Persistent answer dock (the big one):** the answer input, hint,
  announce, suggestion box and Lock/Pass buttons now live in a dock that
  stays mounted for the entire attempt and is only visually collapsed
  (clip-path, not `display:none`) while a reveal is up. Consequences:
  the mobile keyboard never closes between rounds, the input keeps focus
  through reveals, and the Next tap re-focuses it **synchronously inside
  the gesture** (`advance()` calls `focus({ preventScroll: true })`
  before the fetch) — programmatic focus outside a gesture wouldn't
  reopen the keyboard on iOS. The dock's buttons leave the tab order
  while hidden (`tabIndex -1`); the input stays the focused element, so
  Enter is phase-guarded (only submits while armed). The input uses
  `readOnly` while a request is in flight instead of `disabled`
  (disabling blurs the element and closes the keyboard).
- **Fetch timeout:** every client request aborts after 15 s
  (`AbortSignal.timeout`, guarded) and surfaces the standard
  "Couldn't connect. Try again." — a hung connection can no longer freeze
  the loop with permanently disabled buttons.
- **Full-viewport Top find celebration:** a second burst layer is
  portalled to `document.body` (so the shake transform can't contain it)
  and sweeps farther than the card — the money moment reads as an event.
- **Chase meter:** a thin pixel meter under the dots fills toward the
  500-point day (decorative, aria-hidden).
- **Date-rollover handling (dev):** the demo importer's daily `TODAY`
  collides with the staged batch-1 fixture for the same date — the
  importer updates prompt IDs but keeps the fixture unpublished, so
  today's demo puzzle silently vanished on 2026-11-17. Fixed in the dev
  DB by deleting the scheduled fixtures (batch-1 content stays safe in
  `content/rarity/batch1-drafts.json`; production release re-stages it);
  re-imported the demo (today = Rarity #4). The mobile e2e's date-pinned
  `Rarity #3` assertion was loosened to `Rarity #\d+`.
- Full `npm run verify` green after the rollover (typecheck, 45 + 20
  tests, smoke, leak scan).

## D++ Round 10 — freemium ("Deep Pick+") and daily-rotation polish

- **Freemium shape (owner-ruled):** Free = today's ranked daily + one
  unranked archive replay per date + collection + sharing. Deep Pick+ =
  **unlimited archive practice** + the **stats dashboard**; the daily,
  streaks and collection never gate. This **supersedes E.25's DB-wide
  uniqueness**: the archive once-per-date rule is now a FREE-tier rule
  enforced in application code (advisory lock
  `pg_advisory_xact_lock(hashtext(guestId:puzzleId))` serialises
  concurrent starts; the row-exists check is safe inside it). The daily
  one-attempt rule (E.32) remains DB-enforced, now as a partial unique
  index `attempts_daily_once_unique` on `(guest_id, puzzle_id) WHERE
  mode = 'daily'` (migration 0004 dropped the old table-wide constraint).
- **Entitlements:** `entitlements` table (guest_id, product='plus',
  active, source 'stripe'|'manual'|'comp', expires_at NULL=lifetime) +
  `stripe_session_id` for checkout idempotency (migration 0005 — a
  session is credited at most once, unique index). Service
  `src/server/services/entitlements.ts`: `hasPlus`/`hasPlusTx`
  (fail-closed), `grantPlus` (lifetime wins over term; unexpired terms
  extend, expired terms replace), `revokePlus`, `billingConfigured`.
- **Payments:** `POST /api/plus/checkout` (Stripe REST over fetch,
  form-encoded; looks up the price to pick payment vs subscription mode;
  503 `unconfigured` without `STRIPE_SECRET_KEY` +
  `STRIPE_PLUS_PRICE_ID` — the page shows "Billing opens at launch"),
  `POST /api/plus/verify` (credits the session; client_reference_id must
  match the caller's guest; subscriptions require an active
  subscription and grant a rolling 35 days; one-time prices grant
  lifetime). `/plus` pricing page (fail-closed) + `/plus/success`
  verification page. Owner CLI `scripts/grant-plus.ts`
  (`<guestId> [--days N] [--source s] [--revoke]`).
- **Stats dashboard:** `/rarity/stats` (server component, plus-gated —
  non-members see an upsell card) powered by `statsSummary()`: days
  played, total/average/best points, streaks, correct-round rate, tier
  balance bars, last 14 days. Ranked dailies only, same rule as recaps.
- **Archive "Practice again":** completed archive recaps show it for
  Plus members (`replay: true` in the start call creates a fresh
  unranked attempt); free members see a one-line Plus pointer instead.
  Status payload now carries `plus`.
- **Art polish:** ambient twinkling pixel stars (two CSS layers, hard
  steps, behind the aurora), the dock mascot hops while you type, big
  recap totals shimmer (gradient glide, steps), collection empty state
  got the locked chest. All aria-hidden/decorative and dead under
  `prefers-reduced-motion`. Plus added to the header nav.
- **Tests:** 54 unit/integration (was 45) — entitlement grant/extend/
  revoke/idempotency, replay gating free vs Plus, daily partial-index
  uniqueness, stats aggregation. 20 Playwright unchanged. Full
  `npm run verify` green.
- **E.25 ledger note:** row 4's answer ("enforced by the DB-unique
  (guest, puzzle, mode)") is superseded as of round 10 — the archive
  rule is app-level and free-tier-scoped; replay intent now depends on
  entitlement. The daily rule (E.32, row 32) unchanged, new mechanism.

## D++ Round 11 — resilience and daily-rotation seamlessness

- **Importer self-heals the date-rollover collision:** a live demo/staging
  import for a date a staged fixture already occupies now **promotes**
  that row to published (allocating its number, clearing `fixture`)
  instead of silently leaving the day unpublished. This was the
  2026-11-17/18 dev incident twice over; regression-tested by staging a
  fixture then importing live over it.
- **Wake-from-sleep resync:** phones freeze timers. When the tab becomes
  visible during an armed round, the client silently re-reads
  authoritative state — a round that timed out while the screen was off
  lands straight on its reveal, and the ring re-syncs to the server
  deadline. Typed input is preserved (only clock fields are replaced).
- **Daily rollover on the ready screen:** a tab left open across 00:00
  UTC reloads into the new daily by itself (timer plus a focus/
  visibility check for backgrounded tabs). Never fires mid-attempt —
  the E26 finish window owns that boundary.
- **Silent retry on network blips:** start/resolve/advance retry once on
  `code: "network"` after 600 ms. All three are idempotent by requestId,
  so a flaky connection no longer costs a round.
- **Retryable load error:** server unreachable now shows "Couldn't
  connect" with Retry instead of the misleading "no puzzle today" copy.
- **IME correctness:** Enter that commits a composition candidate no
  longer locks the answer (input and global Enter handlers check
  `isComposing`).
- **Perfect run celebration:** five found rounds force the recap
  celebration even at low scores and show a pulsing crown "Perfect run!"
  banner (a run moment, deliberately not an E55 streak milestone).
- **"Collected" chip:** Deep cut / Top find reveals name the collection
  unlock right where it happens (matching the unlock rule exactly).
- **Mobile polish:** header nav scrolls instead of wrapping (5 links),
  badges never split mid-label, recap mark metadata is a wrapping flex
  row (no orphan "· +85" lines), the suggestion confirm no longer steals
  focus on touch (keyboard stays open), pull-to-refresh is suppressed
  mid-round, completing the daily scrolls the recap to the top, and the
  duplicate heading on the unavailable screen is gone. The ready button
  reads "View today's result" once the daily is complete.
- Tests: 55 unit/integration (importer promotion added), 22 Playwright
  (Collected chip, perfect run). `npm run verify` green.
- **Date-rollover note:** 2026-11-18 demo re-staged as Rarity #5. With
  the promotion fix this no longer needs manual fixture deletion.

Deliberately **not** built (per the answers doc): sound effects (E43), age
gate (E30), private leaderboards (E53), referral/share attribution (E54),
streak milestone celebrations (E55), per-entity diacritic opt-outs (E16),
subtopic schema field (A8), generic unverified-results disclaimer (E31),
replay-today (E3), repeat archive practice (E25 — single unranked attempt per
date was already enforced), RTL pass (E46), Roughly Right attribution flows
(E54/E56/E57/E58 — sibling stays independent).

## D++ Round 12 — screen audit: correctness, art and small-screen polish

- **Archived dates described today's puzzle** (real bug): the archive date
  screen reused the daily status payload, so 2026-11-17 showed *today's*
  number and could resume today's ranked attempt from an archive URL. The
  page now loads its own published puzzle server-side, passes
  `meta` (number/theme) to the game, renders a styled not-found card for
  missing or malformed dates, and archive mode never auto-resumes the
  daily attempt. Guarded by two browser tests.
- **Hero mascot redraw:** the pick's flat head read as a grey "T". The
  sprite now has a tapered arc head, pointed hooks under each tip and a
  dark collar binding, and the hero composes pick + gem + sparks + glow
  (`HeroArt`), so the scene reads as "pick striking a gem" at 76 px and
  still resolves at 16 px in the brand. Unit test locks the shape in.
- **Header navigation on phones:** five links used to clip/scroll
  horizontally. The brand now takes its own row and the four sections
  share a second row; a 320 px test asserts every link is inside the
  viewport and nothing scrolls sideways.
- **Archive rows:** date + status on line one, number + theme tag on line
  two (`nowrap` tokens), so dates no longer break mid-token.
- **Recap marks:** points moved to their own right-aligned cell, so badge
  wrapping never orphans a "+100" on its own line.
- **Feature pills** are a 2×2 grid with short labels ("5 prompts",
  "25s per round", "No spoilers", "Rare finds") — no more ragged
  one-per-line stack or a lone fourth pill on desktop.
- **Home** no longer repeats its own pitch: the card headline is "Today's
  five prompts are live" with the rule in one muted line.
- **404** is now in-world: dim hero mascot, "404 · nothing dug up here",
  and a primary action back into today's game. The game's unreachable /
  not-yet-published cards use the same art.
- **Collection filters** collapse to one scrollable chip row on phones
  (six stacked full-width buttons before) and use a compact pixel size.
- **Deep Pick+ page knows members:** with an active entitlement it shows
  "You're a member" plus links to stats and archive practice instead of a
  purchase CTA. Free tier reads "Free", not "£0".
- **Checkbox** is a themed pixel box (was a native control).
- **A11y:** removed `role="button"` from 18 anchor links (screen readers
  announced navigation as buttons).
- **Copy:** archive, terms and how-to-play all state "once per date on
  Free, unlimited with Deep Pick+" instead of the old bare "replay once".
- Answer input gains a "Type your answer" placeholder.
- Tests: 56 unit/integration (sprite-grid guard added), 27 Playwright
  (`e2e/pages.spec.ts`: archive-date identity, no daily hijack, 320 px
  nav, 404 recovery, unknown archive dates). `npm run verify` green.
- **Date-rollover note:** 2026-11-19 demo re-staged as Rarity #6 by the
  promoted-fixture path.


## E. Extended question sweep (full set, by area)

These go beyond the launch blockers in section A — product, editorial, data,
legal, operations, UX and growth questions that will each need an answer at
some point. They are grouped so they can be assigned to different owners.

### Product & scope

1. Should there be a **settings surface** for the guest (autocorrect toggle,
   sound, motion preference) beyond the per-browser default, or is
   localStorage-only fine for v1?
2. When a player finishes early (all five rounds resolved) but doesn't click
   through to the recap, should the recap be **auto-revealed** after a short
   delay, or always wait for the explicit click (current behaviour)?
3. Do we want a **"play again unranked"** button on the recap immediately
   after finishing the daily (archive replay of today), or should today stay
   un-replayable until it becomes archive?
4. Should the archive index show **your score per date** in the list, or keep
   it spoiler-neutral for share recipients who browse to the archive?
5. Is there an intended **maximum daily theme frequency** (e.g. no more than
   two themed days per week), and who decides the theme calendar?
6. Should theme days change the **visual identity** of the game (palette,
   header art) or stay copy-only as now?
7. What is the plan for **public holidays / no-content days** — is a clear
   "unavailable today" state acceptable indefinitely, or should the buffer
   guarantee coverage?
8. Do we want **email/link-based "resume anywhere"** (account-less handoff)
   before full accounts, or is cross-device sync strictly post-registration?
9. Is the **500-point cap** final, or should themed/harder days later carry
   different maxima that need separate denominators in share text?
10. Should the **landing page** eventually show both games side by side with
    individual completion states even while Estimation is unreleased (current
    behaviour hides it entirely)?

### Editorial & content

11. Who signs off the **eligibility boundary** per prompt (the "clear
    boundaries and good sources" rule) — is there an editorial style guide to
    follow, and should it live in the repo?
12. For prompts whose facts **change over time** (world champions,
    filmographies), is the rule "date the prompt" or "rewrite the prompt"
    when the answer set changes? How should older archive results be labelled
    when a scoring correction lands later?
13. Do we want a **second-tier answer bank** (accepted but scoring 0) for
    technically-correct-but-out-of-scope answers, instead of the current
    binary accepted/unrecognised?
14. How should **regional spelling variants** (colour/color, aubergine/
    eggplant) be handled editorially — as aliases of one entity always, or
    sometimes as separate entities with different tiers?
15. What is the policy on **people's names as answers** (dead vs living,
    single name vs full name matching), and do we need a name-specific
    normalisation rule (e.g. "van der Berg", "O'Brien") beyond the current
    apostrophe handling?
16. Should the **kākāpō-style macron handling** extend to a general policy
    that all macron/diacritic forms are aliases by default, with an explicit
    opt-out per entity?
17. How many **categories** will rotate in practice, and is the nine-category
    rotation in the handoff binding, or can it drift editorially?
18. Is there a **content style guide for scope notes** (voice, length,
    reading level), and should scope notes be locale-aware in future?
19. Who triages **content reports**, how quickly, and is a weekly cadence
    acceptable? Should reporters get any feedback in-game?
20. Do we want **answer-level "why is this rare?" editorial notes** surfaced
    in the reveal for deep cuts, or is one fact per answer enough?

### Scoring, data & fairness

21. Confirm the **tier-points table is a contract** (25/45/65/85/100) and not
    expected to be tuned per season — the collection "strongest tier" logic
    depends on the ordering.
22. Should **observed pick rates** ever be shown next to assigned points in
    the recap, per the handoff's "display observed pick rates distinctly"?
23. What is the retention policy for **analytics events** (currently
    unbounded), and do we need an aggregate rollup table once volume grows?
24. Should **collection unlock counts** survive future content corrections
    (entity ID is stable — confirmed), and can entities ever be merged or
    split editorially?
25. Is the **one-attempt-per-date rule** intended to also prohibit a second
    unranked archive replay of the same date forever (current behaviour), or
    should replays be repeatable for practice?
26. For the **finish-window Continue**, should the player be told explicitly
    "yesterday's run is still open" on the landing page, or is the archive
    Continue state enough?
27. Do we need **server-side rate-limit analytics** (counting 429s) to tune
    the thresholds, or is any reasonable limit invisible enough?
28. Are **timeouts** at exactly 25.0s, or is a small grace (0.5–1s) wanted for
    network latency before the server declares Time expired?

### Legal, privacy & trust

29. Is a **privacy policy + cookies notice** required at launch, and who
    drafts it? (See question 7 in section A.)
30. What is the **minimum age** policy, if any, for guest play?
31. Should the share page include **"results are not verified"**-style
    disclaimers, or is the honour system fine?
32. Do we need a **terms page** covering the game names, brand and user
    submissions (content reports are user-generated text)?
33. Any requirement to **delete guest data on request** (a "reset my data"
    action), or is cookie clearing considered sufficient?
34. Should **content-report free text** be excluded from any future admin
    analytics to keep the editorial workspace clean of PII?

### Ops, infrastructure & release

35. Which host (question 1), and does it support **long-lived background
    processes** — irrelevant now, but the embedded-dev DB means dev/prod
    parity should be checked once infra is chosen?
36. What are the **backup and restore** expectations for the content database
    (puzzles are in git-friendly JSON; guest history is not)?
37. Do we want **staging vs production** content databases from day one?
38. What is the **release checklist** for a daily: import → validate →
    publish → verify status endpoint — should this be a single script with a
    dry-run mode?
39. What **monitoring/alerting** is wanted (error rate, 5xx, round-resolution
    failures, daily-import success)?
40. Is there an expected **launch date or soft-launch audience size** that
    sets the scale target for rate limits and pooling?
41. How are **secrets managed** (APP_SECRET rotation) — should candidate
    tokens survive a secret rotation (currently they would not)?

### UX, brand & accessibility

42. Final **brand name, palette and voice** (see question 2 in section A) —
    and should the two games later get distinct accent palettes under one
    design system?
43. Do we want **sound effects** (lock, reveal, timeout) with a persisted
    mute, and does that change the accessibility contract?
44. Is the current **all-caps-free, sentence-case UI voice** right, and what
    is the editorial tone for the ready screen instruction?
45. Should the **timer be visible as numbers only, ring only, or both**
    (current: ring + seconds) — and is 25s always long enough on slow mobile
    keyboards for autocorrect to matter?
46. Do we need **RTL layout** readiness (logical CSS properties) before any
    non-English edition, or is i18n entirely out of scope for v1?
47. Should the **share card** eventually render as an image (OG image) for
    social unfurls, built from the spoiler-free text, and who designs it?
48. Is a **"how to play" page** wanted beyond the ready-screen instructions
    (the handoff's references all maintain one)?
49. What is the **error-copy glossary** for the recoverable states (retry,
    expired, unavailable) — current copy is mine and needs an editorial pass?
50. Do we want **keyboard-only speedrun ergonomics** (Enter to lock, Enter to
    advance reveal, Enter to start) formalised and documented?

### Growth & measurement

51. Which of the core measures (first-time completion, return rate,
    per-prompt miss rates, share rate) is the **single north-star** for v1,
    and what target value defines success?
52. Should the **theme tag** be included in share text on themed days?
53. Is there any plan for a **private leaderboard among friends** post-v1
    (the share/comparison flow already stores the token patterns needed)?
54. Do we want **referrer tracking** on share links (query param on the share
    URL) for the growth loop, and is that compatible with the privacy stance?
55. Should **streak milestones** (7, 30) be celebrated in the recap, and does
    that require backfill-safe streak computation for guests who played
    before the feature shipped?

### Estimation sibling (to be answered when that handoff arrives)

56. Will Estimation reuse the **same guest cookie and archive mechanics**
    (the contract assumes so) and does anything in its scoring need schema
    changes to `attempt_rounds`?
57. Does Estimation need a **numeric input mode** (decimals, units) and
    should the input contract (120 code points, free text) be shared or
    forked?
58. What is Estimation's **content workflow** — same importer, or a separate
    editorial pipeline with numeric validation rules?

## F. Ambiguity interpretations (handoff phrase → what I implemented)

The handoff is dense and some sentences admit more than one reading. This
section records every phrase I had to interpret and the choice made, so the
owner can audit or override each one. "Open" items cross-reference the
question sections above.

| # | Handoff phrase (abridged) | Interpretation implemented | Open? |
|---|---|---|---|
| 1 | "may finish for up to **30 minutes after its date ends**" | Expiry deadline = 00:30 UTC of the day *after* the puzzle's UTC date; on expiry the ranked attempt is frozen `expired` and an unranked archive replay is offered. | — |
| 2 | "Starting the new daily is **independent** of finishing yesterday's" | At/after 00:00 UTC the new daily starts immediately even if yesterday's run is still open; the open run is reachable via Archive "Continue". | E.26 |
| 3 | Rarest answer: "highest score, **then earliest round**" | With fixed tiers, points ≡ tier, so implemented as strongest tier then first occurrence — arithmetically equivalent. | — |
| 4 | "**Skipped** dates … played once as unranked" | "Skipped" = never attempted. "Once" is enforced by the DB-unique `(guest, puzzle, mode)`; a second replay attempt returns the existing run. | E.25 |
| 5 | "A date with a ranked attempt **still inside its finish window** offers Continue first" | Start on an older date inside the window returns the existing ranked attempt instead of creating an archive sibling. | — |
| 6 | "Prompt-level **friend** comparisons" | No friends system exists in v1; comparison is owner-vs-any-viewer who completed the same puzzle, labelled Daily/Archive. | A.6 |
| 7 | "The full accepted list, **if surfaced**" | Treated as optional and surfaced only on the owner's recap, behind a second disclosure, after the per-round review. | — |
| 8 | "through the **existing admin route or a documented CLI workflow**" | Chose the documented CLI: `scripts/reports.ts list|set` (no admin UI exists in a greenfield repo). | — |
| 9 | "Saving a draft locally is **optional**" | Not implemented; never required for scoring (reload restores committed server state). | B.8 |
| 10 | "Use the **device share sheet** when available and a Copy fallback" | `navigator.share` when present, `navigator.clipboard.writeText` fallback, share text always rendered as fallback text. | — |
| 11 | "The response can use a **tagged result object**" | All mutations return `{ ok, code?, message?, state? }`; client recovery branches on `code` (e.g. `suggestion`, `unavailable`). | — |
| 12 | "Use the **repository's routing style**" | Greenfield: Next.js App Router route handlers under `/api/game/[game]/*`, `/api/attempt/[id]/*`, `/api/share/[token]/revoke`, `/api/report`. | — |
| 13 | "Aggregate by date and game. Individual guest IDs … do not enter **public analytics**" | Analytics rows store game/date/event/coarse labels only; nothing exposes guest IDs or raw entries via any public surface. | E.23 |
| 14 | "Allow **preview** using local fixtures or restricted editorial access" | Local fixtures supported (importer `live:false` never enters the schedule). A restricted editorial-access UI is **not** built. | — |
| 15 | "Clearly communicate the **published revision** used by past games" | Revision IDs are stored and returned in recap data; there is no correction-labelling UI yet (no correction has ever shipped). | E.12 |
| 16 | Content report "**workflow status**" | Statuses `new → reviewed → accepted|rejected`, set via the reports CLI. | — |
| 17 | "Limit abuse **without interrupting normal play**" | Rate limits are sized above the three-strikes + pass flow (verified in tests); exact thresholds are my choice. | E.27 |
| 18 | "per-guest and **coarse network** rate limits" | Per-guest counters plus per-IP counters, in-memory per process. | A.12 |
| 19 | "A **published minimum applies consistently** even where a thin slice is tempting" | Honoured by not building the aggregate display at all until thresholds are met (nothing partial is shown). | A.5 |
| 20 | "Keep **photos optional** at render time" | No photos shipped; media metadata columns exist in the schema for later. | B.6 |
| 21 | "record the **attribution and rights**" | Fields exist in the content schema (`media` metadata) but nothing populates them. | B.6 |
| 22 | Countdown "in the **player's browser timezone**" | Live `Countdown` component renders remaining time; readable local clock time shown alongside; both use the browser locale. | — |
| 23 | "**Rarity timeout can be finalised lazily**" | Reading or mutating an open round after its deadline finalises it as `timeout`; the client also requests the state after its local ring hits zero (never auto-submitting typed text). | E.28 |
| 24 | Theme is "a calendar tag and **optional visible subtitle**" | `theme_tag` + `theme_subtitle` columns; subtitle is shown on the ready screen only. | E.6 |
| 25 | Themed day "five **distinct subtopics**" | Enforced only as "repeated primary category requires a theme tag"; subtopic structure is not modelled in data. | A.8 |
| 26 | "**two such prompts** per round, then the ordinary unrecognised flow" | Exactly two suggestion prompts max per round, then further near-misses count as ordinary unrecognised entries. | — |
| 27 | "a key of at least **five normalised characters**" / "adjacent **transposition** as one edit" | Implemented literally (≥5 chars, Damerau-Levenshtein single-edit incl. transposition). | — |
| 28 | "Never **rely on hover**" | Hover styles are enhancement-only; all actions are real buttons/links. | — |
| 29 | "Keep text, score and progression **readable during loading**" | Skeleton blocks + server-rendered page chrome; no blank flashes. | — |
| 30 | "A complete attempt with **skips or zero scores still qualifies** for a completion streak" | Five passes score 0 and still count as a completed date (tested). | — |
| 31 | "Dates with **no published puzzle do not enter the sequence**" | Streak scan walks released dates only; gaps without a published puzzle are skipped, not streak-breaking. | — |
| 32 | "one **shared daily** attempt" | Read as one attempt per guest (identity is per-browser); not one attempt shared across all players. | — |
| 33 | "**Missing, unavailable or invalid** at release" | Importer validation rejects malformed puzzles before publication; a missing published puzzle renders the unavailable state with archive/home links. | — |
| 34 | "Do not **recycle yesterday's puzzle** as today's" | Status endpoint selects strictly the puzzle whose `utc_date` equals today; there is no fallback to any earlier puzzle. | — |
| 35 | "Keep **answer keys out of** … browser preload data" | DTO allowlisting verified by tests; no `getServerSideProps`-style leakage; OG tags contain no puzzle data. Full rendered-bundle scan is manual. | C (a11y/leak row) |
| 36 | "Use a **row lock or equivalent** atomic compare and update" | `SELECT … FOR UPDATE` inside the resolve/advance transactions (tested with a simulated second tab). | — |
| 37 | "**validated before scheduling**" | `scripts/import.ts` validates, then inserts as `scheduled`; publication is the atomic `live` flip at import. | E.38 |
| 38 | "one **short explanation** about that answer if available" | `explanation` optional; reveal renders name/tier/points without it when absent. | E.20 |
| 39 | "Standard prompt rules and scope are **always visible**" | Scope line renders under every armed prompt (small muted text), no disclosure needed. | — |
| 40 | "A new player should understand the game **from the opening screen**" | Ready screen states the rule in one sentence ("the less obvious your answer, the more it scores") before Start; no tutorial. | E.48 |
