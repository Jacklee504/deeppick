# Deploying Deep Pick on Vercel Hobby and Neon Free

Connect `Jacklee504/deeppick` to the existing `deeppick` Vercel project with
the Next.js preset. Keep system environment variables enabled. Give Preview
its own Neon database and credentials.

## Environments

| | Staging | Production |
|---|---|---|
| Vercel scope | Preview | Production |
| Database | hosted PostgreSQL (staging credentials/schema) | hosted PostgreSQL (production credentials) |
| Content | labelled demo content allowed | approved content only, via release command |
| `DK_DEPLOYMENT` | `staging` | `production` |
| `DK_LIMITER` | `db` (shared limiter within the deployment, A12) | `db` |

## Required environment variables

- `DATABASE_URL` is the scoped Neon pooled connection string for the app.
  Use the same database's direct connection string as `DATABASE_URL` in the
  operator shell for migrations and publishing.
- `APP_SECRET` — distinct per environment. On rotation (E41): set
  `APP_SECRET_PREVIOUS` to the old key, deploy, keep it for the longest live
  candidate TTL plus rollout time, then remove it.
- `APP_URL` — this deployment's absolute URL.
- `PRIVACY_CONTROLLER`, `PRIVACY_CONTACT_EMAIL` and `PRIVACY_PROCESSORS`
  provide the approved public details for the privacy page. Include what each
  hosting and database provider handles.
- `ROUGHLY_RIGHT_URL` — optional; shows the muted sibling link (E10).
- `STRIPE_SECRET_KEY` + `STRIPE_PLUS_PRICE_ID` — optional; enables Deep
  Pick+ checkout. Omit both to keep billing fail-closed ("/plus" shows
  "Billing opens at launch"; checkout answers 503). One-time (lifetime)
  and recurring prices are both supported.

## Publishing content

1. Keep fresh ranked puzzles and their answer banks in a private editorial
   file outside the public Git repository. Use the tracked `content/`
   batches for local rehearsals.
2. Review answer banks, aliases, sources and tiers, then record the editor
   and review date in `_meta.approvedBy` and `_meta.approvedAt`.
3. From the repo root, check the private file for the intended first UTC date.

   ```
   npm run release -- ../launch-content/deep-pick/launch.json --renew --from=YYYY-MM-DD --check
   ```

4. Run `npm run db:migrate` using the target database's direct connection
   string. Set `DK_DEPLOYMENT=production` and `APP_URL` to the deployed
   origin in the operator shell. Run the same command with `--publish` in
   place of `--check`. Dry-run against this database by omitting both flags.

   Renewal skips historical dates and checks coverage for 14 days from
   `--from`, which defaults to today. A publish run with gaps commits the
   eligible puzzles and exits with a failure code. The status probe checks
   the deployed app afterwards. If it fails, check the origin and database
   wiring and rerun the same batch.

## Scheduled maintenance (E23)

Run `npm run maintenance` daily from the operator environment against the
intended database. It rolls up analytics, purges granular events after
90 days and rollups after 12 months, purge guests inactive 12+ months
(subject to owner review), and reports the D7 return benchmark (E51).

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
- Review the terms and confirm that the privacy page displays the approved
  operator and processor details.
- Check that `/api/game/rarity/status` reports today's UTC puzzle. Finish a
  ranked dig and verify the recap, shared result, and data deletion.
