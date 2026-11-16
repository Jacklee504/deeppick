# Deep Pick — Open-question decisions for GLM

**Scope.** Build and verify Deep Pick in its own repository and deployment. This document answers every item in `QUESTIONS.md`. The two uploaded copies are identical. The revised standalone handoff takes precedence over older shared-site wording. Answers here are implementation defaults where Jack has not previously decided. Proceed locally and in tests. Public deployment, paid infrastructure, policy sign-off and publication of real puzzles require the owner.

## Repository baseline and priorities

I reviewed [Deep Pick main](https://github.com/Jacklee504/deeppick), including [QUESTIONS.md](https://github.com/Jacklee504/deeppick/blob/main/QUESTIONS.md), [RarityGame](https://github.com/Jacklee504/deeppick/blob/main/src/components/RarityGame.tsx), the [importer](https://github.com/Jacklee504/deeppick/blob/main/scripts/import.ts), [landing page](https://github.com/Jacklee504/deeppick/blob/main/src/app/page.tsx), [demo content](https://github.com/Jacklee504/deeppick/blob/main/content/rarity/demo-live.json), [QA](https://github.com/Jacklee504/deeppick/blob/main/docs/MANUAL_QA.md) and the [editorial guide](https://github.com/Jacklee504/deeppick/blob/main/docs/EDITORIAL.md). Findings are static source verification. No deployed behaviour, test runs or hardware results were verified in this review.

1. **Answer commitment.** The current client defaults autocorrect on and sends a confirm call as soon as a suggestion arrives. Remove auto-commit and its toggle. Exact canonical or alias matches commit normally. Every fuzzy match requires explicit Confirm or Edit within the current deadline. Ignore stale candidate tokens and retain the handoff's retry limits. Update browser tests that currently expect auto-confirmation.
2. **Content isolation.** The demo JSON is flagged `live: true` for local play. Make demo publication possible only in local and isolated staging environments. Production accepts approved content only, by explicit UTC date, via a dedicated release command. Reject `TODAY`, demo files and implicit publication in that command. Add a test against the current demo file. Audit canonical aliases before using fixtures as editorial starting points. For example, the demo maps a distinct film title, “Happy Death Day 2U”, to “Happy Death Day”. Remove that alias and assess the films independently against the prompt.
3. **Collection identity.** The importer derives entity ID from `promptKey` plus `entityKey`. Use a game-wide stable entity key for the collection. Existing reuse of a local key must be reviewed before merging. Update matching and unlock tests to cover aliases, repeated appearances in distinct prompts and distinct entities with the same display name. Preserve counts and first-find dates. Combine verified duplicates and keep the highest tier, using earliest acquisition on ties.
4. **Release numbering.** The importer uses the max number among earlier published dates. That can collide during backfill or out-of-order imports. Allocate each new daily number once in a transaction backed by a unique index. Stage unpublished puzzles without locking in a conflicting number. Freeze numbered public results. Older insertions, if needed, get an archive-only label and do not alter the published sequence or streaks.
5. **Standalone identity.** The landing page still shows “DeepPick” and carries a reserved Estimation comment. Update public UI, metadata, docs and share captions to **Deep Pick**. Keep `deeppick` and existing route slugs. Each deployment owns its URL, configuration and data.

## Section A — Clarifying questions

| ID | Decision |
|---|---|
| A1 | Use **Netlify** as the implementation default with a separate project and pooled hosted PostgreSQL. Vercel remains an acceptable owner override. Keep embedded PostgreSQL for local tests. Jack supplies credentials via host settings when staging is authorized. Use separate credentials and storage for staging and production. |
| A2 | Player-facing brand is **Deep Pick**. Use the existing aurora palette and friendly sentence case. Build a standalone site. |
| A3 | GLM drafts 14 dated puzzles, five prompts each, with source notes and eligible answer banks. Jack or a delegated editor signs off before publication. Build drafts now without waiting for approval. |
| A4 | Use fixed editorial tiers. Run a small invited staging pilot using the existing unranked/demo workflow. Adjust obvious mis-rankings before publication. No separate pilot feature. |
| A5 | Retain the implemented, threshold-gated aggregate on the completed recap. At least 50 accepted ranked responses on that prompt and at least five picks of a displayed answer. No archive attempts or score changes. |
| A6 | A comparison is off by default. If the owner enables it, a viewer who completed the same puzzle can compare. Label each run Daily or Archive. No friends list. |
| A7 | Retain the existing privacy surface and deletion flow. GLM drafts an accurate notice. Jack approves controller/contact, processors and retention before public launch. See E29–34. |
| A8 | Keep theme tags. Editorially require five distinct subtopics when a primary category repeats. Do not add a subtopic schema field for v1. |
| A9 | Allocate once on first publication, starting at #1. Reserve a unique monotonic number per public daily. No recomputing existing numbers. Use an archive-only label for backfills as described above. |
| A10 | Keep Playwright mobile and desktop emulation and axe checks. Run the real-device checklist separately, including VoiceOver and a desktop screen reader. |
| A11 | Use private content reports and existing guest/coarse network controls. No CAPTCHA or auth for launch by default. Revisit if abuse is observed. |
| A12 | Public serverless operation needs a shared limiter **within this site's deployment**. Use PostgreSQL counters for v1. Keep the current configured thresholds unless staging demonstrates a legitimate request flow exceeding them. Have two instances count toward the same limit. |

## Section E — Extended question sweep

| ID | Decision |
|---|---|
| E1 | No settings page in v1. Remove the auto-confirm toggle. Local storage can still hold per-round drafts. System reduced motion applies. |
| E2 | Keep an explicit View results after the fifth reveal. Persist completion immediately on final resolve so refreshing opens saved results. |
| E3 | No replay of today's scored puzzle. At most one archive replay of eligible missed or expired dates. |
| E4 | Show the viewer's own total and Daily/Archive status in their archive. Keep everyone else's archive index spoiler-free. |
| E5 | Jack or delegated editor owns the theme calendar. Schedule at most one theme in each seven-day block for the initial 14 days. This is an editorial starting rule. |
| E6 | Keep a small theme label and optional subtitle. Same layout and palette. |
| E7 | Schedule holidays normally. Maintain a reviewed rolling 14-release-date buffer and keep the existing unavailable state as recovery for gaps. |
| E8 | No email or cross-device resume in v1. Cookie identity stays local to this site and browser. |
| E9 | Keep 500 maximum on every daily, including themed days. |
| E10 | Show only Deep Pick's state on the landing page. A single muted external link to Roughly Right, on home and results only, may be enabled when its live URL is configured. |
| E11 | Use `docs/EDITORIAL.md`. GLM drafts. Jack or delegate signs off actual boundaries and eligible answers for every live prompt. |
| E12 | Scope changing facts to a date, edition or season. Update unpublished material. Preserve released scores and numbers. Add a visible correction note to affected reviews with its date and details. |
| E13 | No zero-point accepted bank. In-scope valid answers get their authored tier. Reject or report out-of-scope cases under existing rules. |
| E14 | Regional spellings and equivalent names share an entity and tier. A term with a distinct meaning in the prompt gets its own entry or requires disambiguation. |
| E15 | Living and historical people can qualify. Use full display names and authored aliases. Accept surnames only when unique within scope. Keep apostrophe normalization. No bespoke global name parser. |
| E16 | Keep diacritic-insensitive matching, canonical spelling in results, and import-time collision checks. If accents distinguish two eligible entities, require other unambiguous wording or narrow the prompt. No per-entity opt-out flag in v1. |
| E17 | Keep the nine-category pool as editorial guidance and five distinct primary categories on ordinary days. Review new categories editorially. |
| E18 | Plain English and one or two short sentences per scope note. Display eligibility before answering. English-only in v1. |
| E19 | Jack or delegated editor reviews reports weekly. Triage a broken active puzzle the same day it is discovered. Use the existing CLI. No in-game replies. |
| E20 | One sourced fact per featured answer is enough. Explain rarity only if this adds something concrete and the claim is supportable. |
| E21 | Keep 25/45/65/85/100, with zero for misses. Historical results keep their version. No seasonal tuning in v1. |
| E22 | Yes. Show observed pick rate only after completion, visibly separate from assigned points, using A5 thresholds. |
| E23 | Default retention proposal: 90 days for granular events and 12 months for anonymous daily rollups. Add a scheduled daily rollup and cleanup. See E29 for owner approval before production. |
| E24 | Preserve collection counts through corrections using stable game-wide IDs. Allow audited duplicate merges with count deduplication. Defer split tooling and keep old scores intact. |
| E25 | Enforce a single unranked archive attempt per eligible date and browser. No repeat practice in the archive. |
| E26 | During 00:00–00:30 UTC, show “Continue yesterday’s puzzle” if it is still open. Keep today's puzzle primary. |
| E27 | Keep anonymous 429 counts by route and scope. No raw IP or guest ID in analytics output. |
| E28 | Exactly 25 seconds, server-authoritative, with no hidden grace. A response to a committed request survives a client timeout. Require Confirm before the deadline. |
| E29 | Publish a reviewed privacy/cookie notice before public launch, drafted by GLM and approved by Jack. Cover controller/contact, purpose, retention, processors and rights. Start from the existing factual page. Necessary session cookies can qualify for a consent exemption. Confirm actual use and keep optional trackers off. |
| E30 | No age gate in this guest-only v1 product plan. Jack confirms launch jurisdiction and child-directed obligations before public release. If that review requires age controls, pause that launch and scope them separately. |
| E31 | No generic “unverified results” disclaimer. Show the site-generated result, date, score and mode. |
| E32 | Include a concise terms/rules page at launch with permitted submissions, link sharing, misuse and contact. No forced acceptance flow for this iteration unless owner review requires one. |
| E33 | Keep guest “Delete my data”. Verify it removes linked play data and revokes shares before issuing a new identity. Cookie clearing starts fresh but does not delete server data. Offer a rights contact. |
| E34 | Exclude report free text from analytics. Keep it in restricted report tooling. Proposed deletion is 12 months after closure. Retain active guest progress and purge guest-linked records after 12 months of inactivity, subject to owner review before launch. |
| E35 | Separate Netlify project per A1. Design for ephemeral functions. Embedded DB stays local and does not start in a deployed runtime. |
| E36 | Use hosted daily backups or point-in-time recovery. Rehearse one restore to an isolated DB before launch and quarterly thereafter. Preserve git-backed content separately. |
| E37 | Yes. Dedicated staging credentials and database/schema, separate from production. Populate staging with labelled demo content. |
| E38 | One documented release command with dry-run validation, then publish approved dated content atomically and verify the status endpoint. Never call demo seeding in production. |
| E39 | Start with a five-minute uptime probe and structured logs for 5xx, unexpected resolve failures and rejected or missing editorial releases. Alert on two consecutive failures. Keep player submissions out of logs. |
| E40 | No fixed public date. Start with up to 20 invited testers on staging. Target release after the reviewed buffer, sign-off and QA. |
| E41 | Set a distinct `APP_SECRET` in host settings. Keep the previous key through the longest live candidate TTL plus rollout time, then remove it. Preserve the reported rotation support and test it. |
| E42 | **Deep Pick**, retain aurora/category accents and sentence case. No shared design system dependency on Roughly Right. |
| E43 | No sound effects in v1. |
| E44 | Sentence case and clear language. Ready copy: “Answer five questions. Rarer correct answers score more.” |
| E45 | Keep both the timer ring and seconds. Keep 25 seconds and verify realistic slower-keyboard and assistive-tech use. Report any usability issue before changing timing. |
| E46 | English-only v1. No dedicated RTL pass or translated content yet. |
| E47 | Keep the existing generated spoiler-free OG image and have GLM adjust the branding. No separate designer dependency. Test previews and exclude answers, prompts and user text. |
| E48 | Keep the existing how-to-play page and concise ready-screen copy. |
| E49 | Use “Today’s puzzle isn’t available yet”, “Time expired”, “Answer not recognised”, and “Couldn’t connect. Try again.” Keep Retry separate from committing or advancing a round. |
| E50 | Keep keyboard-only Start, Lock and Next via Enter in the relevant state. When a suggestion is visible the focused control determines Confirm or Edit. Avoid a global Enter that accepts suggestions. |
| E51 | Primary metric is D7 return among first-time completed guests. Initial pilot benchmark: 20% directionally, with no launch gate until the denominator reaches 100. Record completion and prompt misses for diagnosis. |
| E52 | Include a short theme name in share text when it cannot reveal an answer. |
| E53 | No private leaderboard commitment. Consider only after retention and comparison demand are measured. |
| E54 | No player-level referrer tracking or share-query attribution in v1. Aggregate share actions first-party. |
| E55 | No new streak milestone celebrations in v1. Keep streak calculations backfill-safe. |
| E56 | Separate guest cookie and archive data per deployment. Roughly Right has its own attempt schema. Deep Pick requires no sibling-driven migration. |
| E57 | Roughly Right uses its own numeric parser and named target fields. Keep Deep Pick's free-text input contract independent. |
| E58 | Keep separate importers and editorial pipelines. Common operational patterns may be copied. Neither deployment depends on the other. |

## Sections B, C, D and F — disposition

- **B1–B8:** B1 keep embedded local PostgreSQL and hosted stage/prod. B2 keep DTO placement. B3 replace per-process limiting for a public deployment. B4 keep current CSS. B5 retain the later aggregates. B6 image-free release is fine. B7 stale, as the separate game owns its routes. B8 retain the later optional local draft restoration.
- **C:** Keep the coverage ledger, reclassifying shared-site assumptions, auto-confirmation, collection identity and release numbering using the decisions above. Verify claimed feature coverage with the current tests and staging. Real-device sign-off stays open until run.
- **D:** Keep archive, draft persistence, OG cards, deletion, analytics, key rotation, accessibility, editorial guide and recovery pages where they pass. Reverse auto-confirmation in D+. Update D's old suggestion to implement Estimation on this site. Build the approved release path and draft content before public deployment.
- **F1–10:** Confirm the 30-minute window, independent next-day play, equal-tier earliest selection, single archive replay, preferred pending Daily Continue, opt-in comparisons, optional full answer list, CLI triage, optional draft persistence now implemented, and share fallback.
- **F11–20:** Keep tagged API outcomes and current internal routes, aggregate analytics, local or isolated staging preview, visible correction notes for published changes, report statuses and normal retry flow. Replace instance-local limiting for production. Keep threshold-gated stats. Images are optional.
- **F21–30:** Record rights for eventual assets. Show actual browser-local reset time. Keep lazy timeout, optional theme subtitle, editorial subtopics, maximum two fuzzy offers, minimum length and unique match rules, accessible touch controls, readable loading and completion even with five passes.
- **F31–40:** Keep released-date streak logic, one guest attempt, clear missing-date response, no stale daily recycling, DTO leak checks, transactional races, separate validated publishing, brief factual reveals, visible scope and direct start. Apply A9/E38 to publishing and E1/E50 to fuzzy behaviour.

## Verification and source notes

Run the repository's verification commands against a clean local build and a separate hosted staging database. Record the exact commit and report new failures. Run the [manual QA checklist](https://github.com/Jacklee504/deeppick/blob/main/docs/MANUAL_QA.md) on a real iPhone with VoiceOver, Android Chrome and keyboard-only desktop, including 320 px, explicit correction confirmation, rollover, share preview, deletion and revocation. Do not sign off skipped tests. Validate the accessibility baseline against [WCAG 2.2 contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).

Launch prep references: [Netlify Next.js support](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/), [Irish DPC cookie guidance](https://www.dataprotection.ie/en/dpc-guidance/guidance-cookies-and-other-tracking-technologies), [GDPR text, Articles 13 and 17](https://eur-lex.europa.eu/eli/reg/2016/679/oj). Hosting credentials, legal copy, final content and a public launch date remain owner decisions. They are not prerequisites to local implementation.
