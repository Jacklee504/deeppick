# Deploying Deep Pick (answers doc A1, E35–E40)

Two separate projects on Netlify — **staging** and **production** — each with
its own URL, credentials, hosted PostgreSQL database and configuration. The
embedded PostgreSQL in this repo is local-only and never starts in a deployed
runtime.

## Environments

| | Staging | Production |
|---|---|---|
| Project | separate Netlify project | separate Netlify project |
| Database | hosted PostgreSQL (staging credentials/schema) | hosted PostgreSQL (production credentials) |
| Content | labelled demo content allowed | approved content only, via release command |
| `DK_DEPLOYMENT` | `staging` | `production` |
| `DK_LIMITER` | `db` (shared limiter within the deployment, A12) | `db` |

## Required environment variables

- `DATABASE_URL` — pooled hosted PostgreSQL.
- `APP_SECRET` — distinct per environment. On rotation (E41): set
  `APP_SECRET_PREVIOUS` to the old key, deploy, keep it for the longest live
  candidate TTL plus rollout time, then remove it.
- `APP_URL` — this deployment's absolute URL.
- `ROUGHLY_RIGHT_URL` — optional; shows the muted sibling link (E10).
- `STRIPE_SECRET_KEY` + `STRIPE_PLUS_PRICE_ID` — optional; enables Deep
  Pick+ checkout. Omit both to keep billing fail-closed ("/plus" shows
  "Billing opens at launch"; checkout answers 503). One-time (lifetime)
  and recurring prices are both supported.

## Publishing content

1. Editorial drafts live in `content/` and are staged by the importer
   (`npm run import -- <file>`). Staging inserts **scheduled** puzzles with no
   display number — nothing becomes playable, no number is reserved.
2. The owner (Jack) or delegate signs off; record it in the content file:
   `_meta: { approvedBy: "...", approvedAt: "YYYY-MM-DD" }`.
3. Release with the dedicated command:

   ```
   npm run release -- content/rarity/batch1-drafts.json            # dry run
   npm run release -- content/rarity/batch1-drafts.json --publish  # publish
   ```

   The command refuses: demo/fixture files, missing approval, `TODAY`,
   malformed dates and past dates. It publishes atomically, allocates each
   daily number once (backed by a unique index), and verifies the status
   endpoint afterwards. Never run demo seeding against production.

## Scheduled maintenance (E23)

Run daily on the host (Netlify scheduled function or cron invoking the same
steps): roll up analytics into daily rollups, purge granular events after
90 days and rollups after 12 months, purge guests inactive 12+ months
(subject to owner review), report the D7 return benchmark (E51). Locally:
`npm run maintenance`.

## Observability (E39)

- Five-minute uptime probe on `/api/game/rarity/status`; alert on two
  consecutive failures.
- Structured logs for 5xx, unexpected resolve failures, and rejected or
  missing editorial releases.
- Player submissions are never logged.

## Backups (E36)

Use the host's daily backups / point-in-time recovery. Rehearse one restore to
an isolated database before launch and quarterly thereafter. Content is also
git-backed, which stays the primary recovery for editorials.

## Before public launch (E40, verification)

- Up to 20 invited testers on staging.
- Run `npm run verify` against a clean build; record the exact commit.
- Run `docs/MANUAL_QA.md` on a real iPhone (VoiceOver), Android Chrome and
  keyboard-only desktop — including 320 px, explicit correction confirmation,
  rollover, share preview, deletion and revocation. Do not sign off skipped
  tests.
- Publish the reviewed privacy/cookie notice (fill every `[OWNER]` item) and
  the terms page.
