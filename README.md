# Deep Pick — daily browser games (Rarity first)

One website, one brand, two planned daily games. **Rarity** (general knowledge,
rare answers score more) is implemented and playable as a guest on mobile and
desktop. **Estimation** is a reserved working label and is hidden from
navigation until its own handoff is implemented.

Implementation follows `Daily_Rarity_Web_Game_GLM_Handoff.md` and the answers
doc `docs/Deep_Pick_Open_Questions_for_GLM.md`. Open questions and recorded
deviations live in **`QUESTIONS.md`**.

## Local run (clean setup)

Requirements: Node 24 (Node 20+ works), no external database needed — a local
embedded PostgreSQL is used for development (see QUESTIONS.md).

```bash
npm install
npm run import:demo      # migrate + publish today's LOCAL DEMO daily (playable immediately)
npm run dev              # http://localhost:3030
```

Open `http://localhost:3030`, press **Play today's Rarity**, answer five
prompts. The demo content is clearly marked as not-approved live content.
Port 3030 is used because 3000 is occupied on this machine; pass a different
port with `npm run dev -- -p <port>` if needed.

With a provisioned PostgreSQL instead, set `DATABASE_URL` and skip the embedded
database entirely (the code path is identical).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Next.js dev server on :3030 (default for this machine) |
| `npm run typecheck` | TypeScript strict check |
| `npm test` | Unit + integration suites (31 tests) |
| `npm run build` | Production build (`next build`) — stop the dev server first |
| `npm run db:start` / `db:stop` / `db:migrate` | Local embedded Postgres lifecycle |
| `npm run import:demo` | Migrate + import + publish `content/rarity/demo-live.json` for today |
| `npm run import -- <file.json>` | Validate + import an editorial content file |
| `npm run release -- <file.json> [--publish]` | Dry-run validate, then publish approved dated content atomically (never demo files, never TODAY) |
| `npm run maintenance` | Analytics rollups + retention purge + D7 benchmark (dry run by default flag: `--dry-run`) |
| `npx tsx scripts/merge-entities.ts <from> <into> [--apply]` | Audited duplicate-entity merge (collection counts dedupe, scores untouched) |
| `npx tsx scripts/reports.ts list` | Review player content reports |
| `npx tsx scripts/reports.ts set <id> accepted\|rejected\|reviewed` | Update a report |
| `python3 scripts/smoke-http.py` | End-to-end HTTP happy path against a running dev server (base URL: `DK_BASE` env, default `http://localhost:3030`) |
| `npm run e2e` | Playwright browser flows, mobile + desktop emulation (reuses a running dev server) |
| `npm run leakscan` | Answer-key leak scan over rendered pages, JS bundles and API payloads |
| `npm run verify` | Full release gate: typecheck + unit/integration + e2e + smoke + leakscan (dev server must be running for the last three) |
| `npx tsx scripts/analytics.ts [all\|events\|rate\|attempts] [days]` | Read-only ops view: anonymous event counts, rate-limited 429s, attempt funnels + average scores |

**Note:** `next build` and `next dev` share the `.next/` directory. Running a
build while the dev server is up corrupts the dev server's chunks
(`Cannot find module './NNN.js'`). Stop the dev server, or wipe `.next/` and
restart, if that happens.

## Scheduling a puzzle (editorial workflow)

A draft editorial style guide lives at `docs/EDITORIAL.md` — it captures the
handoff's editorial rules and shipped conventions for the owner's sign-off.

Demo content lives in two files: `content/rarity/demo-archive.json` (two fixed
past dates — one themed — so archive, replay and streak flows are demonstrable)
and `content/rarity/demo-live.json` (today's daily, `"TODAY"`). `import:demo`
runs both, archive first, so display numbers sequence 1, 2, 3. Once real dates
pass, re-import to refresh TODAY; old demo dates remain as archive.
Demo files publish only outside `DK_DEPLOYMENT=production`.

**Draft content** (`content/rarity/batch1-drafts.json`, answers doc A3):
14 dated puzzles for 2026-11-17 → 2026-11-30, each with five prompts, eligible
answer banks with source notes and two themed days (2026-11-19 "Night sky",
2026-11-26 "Under the sea"). It is **not approved** — Jack (or a delegated
editor) reviews it, adds `_meta: { approvedBy, approvedAt }`, then:

```bash
npm run import -- content/rarity/batch1-drafts.json   # stage (no numbers reserved)
npm run release -- content/rarity/batch1-drafts.json  # dry run
npm run release -- content/rarity/batch1-drafts.json --publish
```

The release command refuses demo files, missing approval, `TODAY` and past
dates, allocates each daily number once in a transaction backed by a unique
index, and verifies the status endpoint afterwards.

1. Copy a demo file and edit `prompts`/`answers`. Set
   `"utcDate": "YYYY-MM-DD"` (or `"TODAY"` for demo only).
2. Validate + import: `npm run import -- content/rarity/your-file.json`.
   Approved files (`_meta.approvedBy`) may be staged; demo-named files publish
   locally. Published puzzles' scoring inputs are immutable.
3. The importer enforces: exactly five prompts, five distinct primary
   categories (or an explicit theme tag), an accessible common answer, at
   least three scored tiers, at least one top find, unique normalised
   lookup keys per prompt, and one display name per entity key game-wide.
   Live prompts with fewer than five answers are rejected pending editorial review.

## Environment variables

| Name | Example value | Notes |
|---|---|---|
| `DATABASE_URL` | `postgres://user:pass@host:5432/db` | Production/CI. If unset, the local embedded database is used. |
| `APP_SECRET` | any string ≥ 16 chars | HMAC keys for typo-confirm candidate tokens. **Required in production.** Dev default is insecure. |
| `APP_SECRET_PREVIOUS` | the previous `APP_SECRET` during a rotation | Optional. Old candidate tokens keep verifying during a rotation window. |
| `APP_URL` | `https://your-site.example` | Absolute base for OG metadata (`metadataBase`). |
| `APP_NAME` | `Deep Pick` | Brand display name. |
| `GUEST_COOKIE_NAME` | `deeppick_guest` | Opaque HttpOnly guest identity cookie (per deployment — E56). |
| `DK_LIMITER` | `db` | `db` → shared PostgreSQL rate-limit counters across all instances of a deployment (A12). Default: in-memory. |
| `DK_DEPLOYMENT` | `staging` / `production` | `production` rejects unapproved (demo/fixture) content at import. |
| `STRIPE_SECRET_KEY` | `sk_live_…` / `sk_test_…` | Enables Deep Pick+ checkout. Without it (and the price id), billing is fail-closed "not open yet". |
| `STRIPE_PLUS_PRICE_ID` | `price_…` | The Deep Pick+ price — one-time (lifetime) or recurring both supported. |
| `ROUND_MS` | `25000` | Rarity round length. |
| `LOCAL_DB_PORT`, `LOCAL_DB_DIR`, `LOCAL_DB_NAME` | `5433`, `.localdb/pgdata`, `deeppick` | Embedded database only. |
| `ROUGHLY_RIGHT_URL` | `https://…` | When set, shows the optional muted sibling link (E10). |

Never commit real secrets; `.localdb/` is git-ignored.

## Layout

```
migrations/            versioned SQL (0001 schema, 0002 game seed, 0003 governance, 0004 freemium, 0005 checkout sessions)
content/rarity/        editorial content (demo files = local demo, batch1-drafts = A3 drafts)
scripts/               db lifecycle, importer, release command, reports CLI, analytics, maintenance, smoke test, plus-grant CLI
src/domain/            scoring, text normalisation, matching, streaks, clock
src/server/services/   attempts, puzzles, share, collection, reports, analytics, guests, entitlements, stats
src/app/               Next.js App Router pages + /api routes
src/components/        game client, collection list
tests/                 unit (scoring/matching/streaks) + integration (DB loop) + demo-content contract
```

## Player-facing features in the current build

- **Typo confirm flow** (no auto-commit): a near miss offers "Did you mean
  …?" and requires an explicit Confirm (focus lands on it, so Enter works) or
  Edit within the round deadline. Stale candidate tokens are ignored; retry
  limits per round still apply.
- **Glass/aurora design system** (`src/app/globals.css`): per-category accent
  hues, timer ring, round progress dots, animated score, tier-accented reveal
  cards, collection/archive restyles. Honours `prefers-reduced-motion`, ≥44 px
  targets, usable at 320 px.
- **Countdown** to the next 00:00 UTC reset on the ready screen, landing page
  and recap.
- **Audience aggregates** (self-gating): once a prompt has ≥50 accepted
  responses in completed ranked daily runs and an answer has ≥5 picks, the
  recap shows "X% of correct responses picked this" and the observed
  most-picked answer. Hidden entirely below the thresholds.
- **Info pages**: `/rarity/how-to-play` and `/privacy` (factual summary,
  marked as not a legal policy). Share view links now carry spoiler-free
  metadata and are `noindex`.
- **Draft restore** (handoff-optional): typed text survives a reload; never
  required for scoring.
- **"Delete my data"** on `/privacy`: guest-initiated reset of attempts,
  scores, collection, shares and the guest row, with confirmation. Provisional
  until the formal privacy decision (E.33).
- **OG share card**: `/result/{token}` unfurls a generated spoiler-free image
  (game, puzzle number, date, total, five marks — no answers).
- **Keyboard ergonomics**: Enter starts a ready game, Enter advances a reveal,
  Enter locks the answer (documented on the how-to-play page).
- **Rotation-safe HMAC**: candidate tokens carry a key ID; set
  `APP_SECRET_PREVIOUS` during a rotation so in-flight tokens still verify.
- **Styled 404 + error boundary** with explicit Retry; `robots.txt` excludes
  `/api/` and `/result/`.
- **A11y audit in the browser suite** (axe-core): serious/critical violations
  fail the run across all public pages and the armed round. It has already
  caught two real issues (link contrast; button-gradient styles not applying
  to anchor CTAs).
- **SEO/app metadata**: `robots.txt`, `sitemap.xml`, web app manifest,
  code-drawn SVG favicon (original DeepPick mark — a pick descending into
  depth layers).
- **Ops analytics script** (`scripts/analytics.ts`, closes E.27 read side):
  anonymous event counts, rate-limited 429s by scope/path, and attempt
  funnels with average scores, per date and mode. Read-only; never prints
  guest IDs.
- **Manual QA checklist** (`docs/MANUAL_QA.md`): the real-device /
  screen-reader / real-network pass that automation cannot cover, with a
  sign-off table.
- **Full archive replay tested end to end**: the archive e2e previously
  stopped after round 1; it now plays all five rounds and asserts the recap
  opens with the "Archive (unranked)" marker (closes a real coverage gap —
  archive completion had never run in tests).

### Answers-doc round (commitments 1–5 + A/E rulings)

- **No auto-commit** (commitment 1/E50): suggestions require explicit Confirm
  (auto-focused) or Edit; no global Enter on suggestions.
- **Content isolation** (commitment 2/E38): `DK_DEPLOYMENT=production` rejects
  unapproved content; the dedicated release command (`npm run release`)
  refuses demo files, missing `_meta.approvedBy`, `TODAY` and past dates,
  validates first, publishes atomically and verifies the status endpoint.
  Demo files import only outside production. The Happy Death Day 2U alias is
  gone — the films are distinct entities.
- **Game-wide entity identity** (commitment 3): entity IDs derive from the
  game slug, so collection counts and first-find dates survive prompts reusing
  an entity; the importer now rejects one key mapping to two display names.
- **Allocation-once numbering** (commitment 4/A9): unpublished puzzles stage
  with no number; publication allocates in a transaction backed by a unique
  index; older backfills carry an archive-only label.
- **"Deep Pick" everywhere** (commitment 5): UI, metadata, share captions;
  slugs stay `deeppick`.
- **Continue yesterday's puzzle** (E26): 00:00–00:30 UTC, status exposes the
  still-open ranked attempt while today stays primary.
- **Archive shows your total** (E4): completed daily dates show your score
  (`· 430/500`); replay-only runs are marked unranked.
- **Theme in share text** (E52) and daily/archive labels (A6) — comparison
  remains opt-in.
- **Correction notes** (E12): dated editorial notes render on affected recaps.
- **Terms page** (`/terms`, E32) and a publishable privacy/cookies notice
  (E29) with `[OWNER]` items for sign-off.
- **Retention & maintenance** (E23/E34): migration 0003 adds daily rollups,
  rate-limit counters and `npm run maintenance` (90-day events, 12-month
  rollups, 12-month inactive-guest purge, D7 return benchmark E51).
- **Shared limiter** (A12/B3): set `DK_LIMITER=db` so every instance of a
  deployment counts toward the same per-guest and per-IP limits.

## What is verified

Automated (45 passing tests): scoring fixtures (miss 0 → five top finds 500),
alias + macron acceptance, typo-confirm flow incl. stale candidate rejection,
three-strikes unrecognised rule, deadline → Time expired, idempotent retries,
wrong-guest rejection, refresh-restore, double-advance protection, second-tab
conflict, UTC rollover with finish window, archive unranked replay, streak
arithmetic, spoiler-free share + comparison gating + revoke, collection
unlocks, content-validation failures, and a demo-content contract test
(isolation from production, distinct-entity aliases, game-wide key identity).
Also covered: release-command gates (approval, demo/fixture refusal, explicit
dates, TODAY/past-date refusal), the shared PostgreSQL rate limiter (A12), and
the E4 archive-index rule (own ranked daily total shown; archive replays and
anonymous viewers see no totals). Answer keys are asserted absent from armed
round payloads.

Playwright browser suite (20 passing): mobile and desktop happy paths,
keyboard-only play with visible focus, explicit typo-confirm (Confirm/Edit), pass flow,
reload-restore, a **full unranked archive replay through the recap**,
themed-day tag display, the status API's `yesterdayContinue` field (E26), no
horizontal overflow at 320 px (checked at ready,
in-round and reveal), reduced-motion playthrough, ≥44 px touch targets, and an
axe-core accessibility audit (serious/critical violations fail) across all
public pages plus the armed round.

## Pixel-art presentation

Retro 16-bit look: "Press Start 2P" display font, chunky borders and hard
shadows, scanline backdrop, twinkling pixel stars behind the aurora, and a
hand-drawn SVG sprite system (mascot pickaxe, gems, stars, chest, trophy,
crown, flame) in `src/lib/pixel-sprites.ts` / `src/components/PixelArt.tsx`.
The mascot pick is drawn with a tapered arc head, pointed hooks and a dark
collar so it reads as a pick rather than a hammer, and `HeroArt` composes
it with a gem, sparks and a soft glow for the home, ready, error and 404
screens. Mobile screens use a two-row header (brand, then the four
sections) instead of a clipped single row, and 320 px is a tested width.
Every reveal plays a particle burst scaled by rarity — Common dust →
Uncommon sparks → Rare gems → Deep cut gold burst + screen shake → Top find
full burst + flash + crown, with a full-viewport sweep for the money moment.
The recap medal scales with the total, big days shimmer, and the dock mascot
hops while you type. All decorative motion is aria-hidden and disabled under
`prefers-reduced-motion`. A manual screenshot tour of every screen and FX
state lives in `e2e/shots-art.manual.ts` (not part of the suite):
`npx tsx e2e/shots-art.manual.ts` (env `ONLY=m|d`, `TAG=prefix`,
`SHOTS_DIR=dir`).

## Freemium (Deep Pick+)

The daily game is free, forever. Free members play today's ranked Rarity,
one unranked replay of any archive date, keep a collection and share
results. **Deep Pick+** adds unlimited archive practice and the stats
dashboard (`/rarity/stats`) — it never gates the daily, streaks or the
collection.

- Entitlements live in the `entitlements` table; fail-closed everywhere —
  a missing or errored check means "no entitlement".
- Archive single-replay (formerly answer key E.25's DB-wide rule) is a
  **Free-tier** rule enforced in app code; Plus `replay: true` starts
  fresh unranked attempts. Daily one-attempt (E.32) stays a DB partial
  unique index.
- Payments: `POST /api/plus/checkout` → Stripe hosted checkout (one-time
  lifetime or subscription price both supported) → `/plus/success`
  verifies and credits idempotently. Without `STRIPE_SECRET_KEY` +
  `STRIPE_PLUS_PRICE_ID` the `/plus` page shows "Billing opens at
  launch" and no payment can be initiated. `/plus` reads the entitlement
  and shows a member state (stats + archive links) once active.
- Owner CLI: `tsx scripts/grant-plus.ts <guestId> [--days N] [--source s]
  [--revoke]` (no `--days` = lifetime).

## Play-feel

Seamlessness details: the answer dock stays mounted for the whole attempt
and only visually collapses during reveals, so the mobile keyboard never
closes between rounds and the input keeps focus (the Next tap re-focuses
it synchronously, inside the gesture); empty input can't be locked (Pass
is the explicit skip); iOS autocorrect/spellcheck are off so proper nouns
survive typing and Enter while an IME candidate is open doesn't submit;
`touch-action: manipulation` kills tap latency and pull-to-refresh is
suppressed mid-round; client requests abort after 15 s and attempt
mutations retry once on a network blip (idempotent by requestId);
unreachable servers get a Retry card, not "no puzzle"; waking a phone
mid-round re-syncs the server deadline and jumps to any reveal that
expired while asleep; the ready screen reloads itself into the new daily
at 00:00 UTC; the prompt rises in per round; the score chip bumps when it
grows; a thin meter fills toward the 500-point day; the countdown pulses
over the last five seconds; recap rows cascade and the page scrolls to
the top; five found rounds earn a pulsing "Perfect run!" banner; Deep
cut / Top find reveals carry a "Collected" chip; a full-viewport burst
celebrates Top finds; haptic ticks follow finds (no sound); and an
"Enter locks · Pass to skip" hint sits under the input. Recap marks put
points in their own right-aligned column, the share comparison toggle is a
themed pixel checkbox, archive rows lay out as date + status then number +
theme tag on phones, and collection filters become one scrollable chip row. Everything is
aria-hidden or plain text and stops under `prefers-reduced-motion`.

`npm run leakscan`: scans every rendered page, all referenced JS bundles and
the status/start/state API payloads for answer labels (canonical + aliases) of
today's and scheduled puzzles, masking legitimate prompt/scope text. Part of
the pre-release checklist.

Manual (needs a human): real-device mobile/desktop play, screen-reader smoke
test, real share-sheet behaviour, visual polish review.

## Scheduled maintenance (E23)

`npm run maintenance` rolls anonymous events into daily rollups (detail keys
only — never free text, E34), purges granular events after 90 days, rollups
after 12 months, and guests inactive 12+ months (owner review before
production), and prints the D7 return benchmark (E51; directional 20% target,
advisory until the cohort reaches 100). Schedule it daily on the host — see
`docs/DEPLOY.md` for the full staging/production runbook.