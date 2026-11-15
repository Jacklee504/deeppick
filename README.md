# DeepPick — daily browser games (Rarity first)

One website, one brand, two planned daily games. **Rarity** (general knowledge,
rare answers score more) is implemented and playable as a guest on mobile and
desktop. **Estimation** is a reserved working label and is hidden from
navigation until its own handoff is implemented.

Implementation follows `Daily_Rarity_Web_Game_GLM_Handoff.md`. Open questions
and recorded deviations live in **`QUESTIONS.md`**.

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

1. Copy a demo file and edit `prompts`/`answers`. Set
   `"utcDate": "YYYY-MM-DD"` (or `"TODAY"`).2. Validate + import: `npm run import -- content/rarity/your-file.json`.
   `"live": true` publishes; anything else imports as a fixture that can never
   go live. Published puzzles' scoring inputs are immutable.
3. The importer enforces: exactly five prompts, five distinct primary
   categories (or an explicit theme tag), an accessible common answer, at
   least three scored tiers, at least one top find, and unique normalised
   lookup keys per prompt. Live prompts with fewer than five answers are
   rejected pending editorial review.

## Environment variables

| Name | Example value | Notes |
|---|---|---|
| `DATABASE_URL` | `postgres://user:pass@host:5432/db` | Production/CI. If unset, the local embedded database is used. |
| `APP_SECRET` | any string ≥ 16 chars | HMAC keys for typo-confirm candidate tokens. **Required in production.** Dev default is insecure. |
| `APP_SECRET_PREVIOUS` | the previous `APP_SECRET` during a rotation | Optional. Old candidate tokens keep verifying during a rotation window. |
| `APP_URL` | `https://your-site.example` | Absolute base for OG metadata (`metadataBase`). |
| `APP_NAME` | `DeepPick` | Brand display name. |
| `GUEST_COOKIE_NAME` | `deeppick_guest` | Opaque HttpOnly guest identity cookie. |
| `ROUND_MS` | `25000` | Rarity round length. |
| `LOCAL_DB_PORT`, `LOCAL_DB_DIR`, `LOCAL_DB_NAME` | `5433`, `.localdb/pgdata`, `deeppick` | Embedded database only. |

Never commit real secrets; `.localdb/` is git-ignored.

## Layout

```
migrations/            versioned SQL (0001 schema, 0002 game seed)
content/rarity/        editorial content (demo-live = local demo, fixtures = tests)
scripts/               db lifecycle, importer, reports CLI, smoke test
src/domain/            scoring, text normalisation, matching, streaks, clock
src/server/services/   attempts, puzzles, share, collection, reports, analytics, guests
src/app/               Next.js App Router pages + /api routes
src/components/        game client, collection list
tests/                 unit (scoring/matching/streaks) + integration (DB loop)
```

## Player-facing features in the current build

- **Autocorrect toggle** on the round card (default on, per browser). A
  near-match suggestion from the server is confirmed automatically with a
  short-lived candidate token; toggle it off for the explicit Confirm/Edit
  choice.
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

## What is verified

Automated (31 passing tests): scoring fixtures (miss 0 → five top finds 500),
alias + macron acceptance, typo-confirm flow incl. stale candidate rejection,
three-strikes unrecognised rule, deadline → Time expired, idempotent retries,
wrong-guest rejection, refresh-restore, double-advance protection, second-tab
conflict, UTC rollover with finish window, archive unranked replay, streak
arithmetic, spoiler-free share + comparison gating + revoke, collection
unlocks, and content-validation failures. Answer keys are asserted absent from
armed round payloads.

Playwright browser suite (17 passing): mobile and desktop happy paths,
keyboard-only play with visible focus, autocorrect auto-confirm, pass flow,
reload-restore, a **full unranked archive replay through the recap**,
themed-day tag display, no horizontal overflow at 320 px (checked at ready,
in-round and reveal), reduced-motion playthrough, ≥44 px touch targets, and an
axe-core accessibility audit (serious/critical violations fail) across all
public pages plus the armed round.

`npm run leakscan`: scans every rendered page, all referenced JS bundles and
the status/start/state API payloads for answer labels (canonical + aliases) of
today's and scheduled puzzles, masking legitimate prompt/scope text. Part of
the pre-release checklist.

Manual (needs a human): real-device mobile/desktop play, screen-reader smoke
test, real share-sheet behaviour, visual polish review.