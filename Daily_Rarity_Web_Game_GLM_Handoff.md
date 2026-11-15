# Daily Rarity — web game implementation handoff for GLM

**Deliverable.** Build the general-knowledge Rarity game and any shared website functionality it needs. This document is self-contained. Follow it whether this is the first work in the repository or Estimation already exists. Build a playable web application. Treat the implementation defaults below as decisions for version one unless an existing project constraint requires an equivalent implementation. Record any deviation.

## Product brief

**Player promise.** Everyone plays the same five general-knowledge prompts each day. Give one correct answer to each. Correct answers always earn points, and a less obvious answer can earn more. A new player should be able to understand the game from the opening screen and start immediately on a phone.

Rarity is the flagship. It brings together Krillion’s open-ended prompts and satisfying deep cuts, Farflung’s immediate feedback and end-of-game discovery, and the quick typed rounds and concise sourced reveals seen in Plain. The standalone identity is a growing collection of the most interesting answers the player actually found. One day might combine wildlife, film, science, sport and food. A history or science theme can appear occasionally within the same daily game.

**Confirmed scope.** Five typed prompts, no swaps, no clues or bonus conditions in Rarity. Standard prompt rules and scope are always visible. One accepted answer per prompt, fixed rarity points, immediate feedback, answer review, a personal finds collection, one shared daily attempt, streak, archive and spoiler-free sharing. Theming can vary by day. Persistent real-time competition, account setup, third-party integrations and independent specialist games are outside the first build.

**Core measures.** Does a first-time guest finish a daily? Do guests return for another one? Which prompts cause unexpected misses or credible missing-answer reports? Can a player easily share their result without revealing answers? Instrument the minimal common events below, with those questions in mind.

## Shared website contract

### Product and ownership

Build responsive, mobile-first **browser games** that load from ordinary HTTPS links. Both live on **one website**, under one brand, with a shared landing page and navigation. Players can play as guests on phones, tablets and desktops. Use original branding, copy, questions, examples and visual assets. Reference games inform the experience. The labels **Rarity** and **Estimation** are working labels. Keep them configurable and use the route slugs `rarity` and `estimation`.

- `/` is the landing page. Give Rarity the primary position when both games are public. Each live game gets its own Play or Continue button and completion status. During partial rollout, show the playable game with a working entry point and omit the unreleased game from navigation.
- `/rarity` and `/estimation` are the two daily game routes. Each keeps its own attempt, completion, score, history and streak. Finishing one never consumes the other.
- `/rarity/archive` and `/estimation/archive` list released dates before the current daily date, with archive pages at `/{game}/archive/YYYY-MM-DD`. A completed date opens the existing recap. Skipped dates or previously unfinished ranked dates can be played once as unranked archive puzzles. A date with a ranked attempt still inside its finish window offers Continue first. An already completed archive run opens its recap. Archive results can be shared as archive scores and have their own population excluded from the ranked daily statistics.
- `/rarity/collection` is the guest’s Rarity collection. Results live at `/{game}/result/{publicToken}`, where the token is an opaque, randomly generated, unguessable identifier. A link is a view link. Possession grants access to the intended share view only.
- Reuse any existing repository, framework, component library, database and release conventions that support this contract. If starting greenfield, use **Next.js App Router with TypeScript, PostgreSQL, versioned SQL migrations and a small typed domain layer**. Keep scoring, attempts, puzzle release and presentation as distinct modules. Use a single shared application and database. Avoid provider-specific dependencies until hosting is chosen. The work includes a local run path, not production publication or infrastructure purchases.
- The two handoffs deliberately repeat this contract. Either can be sent to a fresh implementation agent. When the other game already exists, extend its shared components and data rather than creating a second layout, calendar, guest ID or storage system.

### Calendar, attempts and state

Treat these as implementation defaults. **Reset at 00:00 UTC globally.** Use the server clock for puzzle selection, countdowns, deadlines and authoritative score writes. Store dates as UTC calendar dates and timestamps as timezone-aware UTC. Show the next reset as a countdown with a readable time in the player’s browser timezone. Both games use the same date boundary and each has an independent sequence number starting at its first release.

The guest identity is an opaque random server-issued token in an HttpOnly, SameSite=Lax cookie, Secure in production. Keep the player’s history server-side for that browser. Guest play never requires registration. Clearing site data or using another browser starts a fresh identity. Account sign-in and cross-device sync are follow-up features. Public tokens and analytics never contain the guest cookie or raw guest ID.

- A **daily** attempt can be created only while its puzzle is the current daily. Atomically get or create it for the guest and puzzle. A started daily may finish for up to **30 minutes after its date ends**. It keeps its original UTC date, rules and prompt order. Starting the new daily is independent of finishing yesterday’s. On expiry, freeze the old ranked record as incomplete and offer a fresh unranked archive attempt. No new ranked attempts exist for prior dates.
- The maximum of one scored attempt applies **per guest, game and date**. Archive attempts have a distinct mode and never affect any daily streak. Enforce uniqueness in the database for `(guest_id, puzzle_id, mode)`. Repeated starts and double-clicks return the same attempt.
- Home loads status without creating an attempt. Start creates or resumes an attempt and returns its current state. Serve only the current prompt and its approved public fields. After the round resolves, show the reveal, then wait for Next. Opening, resolving and advancing are explicit operations. Saving a draft locally is optional. It is never required for scoring. A reload restores the last committed server state, including a resolved round waiting for Next.
- Each round has exactly one terminal outcome. Store the canonical submission, outcome, points, answer or benchmark revision and server timestamps through a transaction. Give irreversible requests a request ID. Exact retries return the original outcome. A conflicting request for an already-resolved round returns its saved state and cannot alter the answer. Verify attempt ownership and expected round ordinal on every mutation. Use a row lock or equivalent atomic compare and update to protect racing browser tabs.
- After the final round, finalize the attempt, score and completion date together and return the recap. A complete attempt with skips or zero scores still qualifies for a completion streak. Current streak counts consecutive **released daily dates completed**. If today is complete, start at today. Otherwise start at the most recent released date strictly before today. If that date is missing a completion, current streak is zero. Scan backward over released dates until the first missing completion. Dates with no published puzzle do not enter the sequence. Compute best streak over the entire released-date sequence. Compute from unique completed dates so late completion is credited to the correct day and cannot earn two days. Show current and best separately.
- If a puzzle is missing, unavailable or invalid at release, show a clear unavailable state with working archive and other game links. Use the real server UTC date. Do not recycle yesterday’s puzzle as today’s. Future content, its answers and unpublished hints must stay off the client payload and public pages. Render clear keep-playing, wait, unavailable, expired and retry states.

### Results, accessibility and presentation

- Daily recap shows game, date and puzzle number, total out of 500, five individually labelled outcomes and next reset. Include prompt-level answer review via expand controls. Use deliberate focus movement and short announcements for errors and results. Keep the UI compact and usable with one hand.
- **Share result** generates a plain-text, spoiler-free result with game, puzzle number, total and five marks with a text description. Use the device share sheet when available and a Copy result fallback. The share preview, API response, metadata and link unfurl must omit prompts, answers, individual guesses and solution facts. Support avoidable spoilers via a normal link flow, not a secrecy guarantee against a player who deliberately completes the round to see solutions.
- Show prompt-level friend comparisons on the share link only after the viewer finishes the same puzzle themselves. The default share link has comparison off. The owner explicitly enables comparison when creating its link. Require completion of the same puzzle ID in either mode. The share page labels each run as Daily or Archive when comparing different modes. Reveal only the displayed guess or canonical answer and outcome needed for comparison. Keep arbitrary rejected free text private. Keep guest identifiers private. The owner can revoke the public token. Invalid, revoked and unknown tokens return a neutral unavailable page. No public global leaderboard is required.
- Build distinct game identities inside one design system. Use type, contrast and motion for feedback. Every score tier or accuracy state also has a text label. Respect reduced motion. All controls work by touch, keyboard and screen reader, including submit, pass, results, sharing and optional hint disclosure. Use a visible focus state, appropriate form labels and adequately sized interactive targets. Maintain usable layout at 320 CSS px and in landscape, and never rely on hover. Keep photos optional at render time with meaningful alt text. Leave text, score and progression readable during loading.
- Expensive imagery is optional. Use licensed or original media and record the attribution and rights. Avoid brand imitation, third-party embeds for essential gameplay and interstitial steps before the first question.
- Track only the minimum useful site events internally: start, round resolved, completion, share action, content report and scheduled theme tag. Aggregate by date and game. Individual guest IDs and raw invalid entries do not enter public analytics. Once published participation is sufficient, expose the mode-specific aggregate described later. A published minimum applies consistently even where a thin slice is tempting to show.

### Data, server and content workflow

Implement the following as a logical contract regardless of framework naming.

| Record | Required fields and rules |
|---|---|
| Game | Stable slug, launch date or disabled status, UI copy and rules version. |
| Puzzle | Stable ID, game slug, UTC date, display number, optional theme tag, content revision, rules version, status and ordered list of exactly five prompt revision IDs. Unique per game and date. |
| Prompt revision | Stable prompt ID, immutable revision ID, category, prompt, public scope or unit where relevant, private scoring data, explanatory text and source records. Store media metadata where used. |
| Attempt | Stable ID, guest ID, puzzle ID, mode, state, current ordinal, started at, completed at, daily expiry when applicable and running or final score. |
| Attempt round | Attempt ID and ordinal unique, revision ID, opened at, optional deadline, outcome, submitted canonical value or applicable private normalized value, points and resolved at. |
| Share result | Opaque token, owner attempt, comparison flag, created at and optional revoked at. |
| Content report | Prompt revision, reason, proposed answer or correction, optional supporting URL, created at and workflow status. Private to editorial operators. Limit abuse without interrupting normal play. |

**Suggested server boundary.** Implement these operations as application actions or HTTP endpoints. Use the repository’s routing style. Keep ownership, idempotency and timing checks in the shared service. The response can use a tagged result object to make client recovery explicit.

| Operation | Inputs | Result and side effects |
|---|---|---|
| Get game status | Game, optional calendar date, guest cookie | Current UTC date, available puzzle and schedule metadata, attempt status and reset time. Read only. |
| Start or resume | Game, puzzle date and requested mode | One owned attempt and current presentation state. Initial Start arms the first round. Within the daily finish window, return the earlier ranked attempt for an older unfinished date rather than creating an archive sibling. |
| Resolve | Attempt ID, expected ordinal, request ID, tagged guess or pass | Validation feedback if recoverable, otherwise the stored outcome and reveal. A Rarity timeout can be finalised lazily when reading or mutating a round after its deadline. |
| Advance | Attempt ID, expected resolved ordinal and request ID | First successful advance opens the next prompt or returns the recap. A repeated request never advances twice or refreshes a deadline. |
| Get recap or archive | Owned attempt or game and date | A completed run’s scoped result or archive entry. Archive indexes expose dates and status, with review restricted to completed runs. |
| Create or revoke share | Owned completed attempt, comparison preference on create, token on revoke | Returns the spoiler-free link or revokes it. Write access always requires the owner's guest session. |

Keep completed and expired attempts read-only. If load or submit fails temporarily, show Retry and reload authoritative state before offering another irreversible action. A guest who attempts to start tomorrow's puzzle should see the same unavailable response as anyone else. The server must choose the appropriate date before relying on editorial metadata.

Prefer typed editorial files and a small importer for version one. Keep public prompt data and private answer keys in separate projections. The server reads private content from the database or server-only modules. The browser receives public prompts, its own committed reveal and permitted recap data through allowlisted DTOs. Keep answer keys out of static assets, HTML, open graph tags, client bundles, public source maps and browser preload data. Treat browser input as untrusted. Apply per-guest and coarse network rate limits to mutations, parameterize DB access and escape submitted text. Protect write routes against cross-origin submissions using the framework’s same-origin protections or an equivalent origin check.

Use source records with title, publisher and URL where available, and note date, scope, asset credit and usage rights as needed. Validate before scheduling, including duplicate IDs, malformed references, slot mix and logical integrity. Allow preview using local fixtures or restricted editorial access. Publish whole puzzles as atomic revisions. Keep scoring inputs immutable once the puzzle goes live. Correct factual copy with an editorial note. For a confirmed scoring error, record the correction for a future revision, label affected results if necessary and preserve historical comparisons. Make unpublished edits freely. Keep a 14-release-date source-reviewed buffer per live game as the initial editorial target. This is a launch-readiness target, not a limitation on local development.

### Implementation, verification and handoff to the owner

1. Inspect the repo. Use its existing setup and verify what is already present. Add only the shared pieces and requested game needed at this stage.
2. Implement an end-to-end guest loop first, including authoritative scoring, real persisted progress and result recap. Use deterministic fixtures and a test-only injectable clock. Then complete the archive, sharing, editorial imports and polish.
3. Add automated checks for scoring and content validation, persistence and API integration, and browser flows on mobile and desktop. Cover duplicated submissions, a refresh after submit, advancing twice, wrong guest, a rejected answer key exposure attempt, stale revisions, UTC rollover and same-date replay. Check accessible focus, touch target size, reduced motion and a 320 px layout.
4. Verify local boot from a clean setup, run migrations and seed commands, run formatting, type checks and tests, and execute a full mobile and desktop happy path. Provide commands to run locally, required environment variable names with example values, the file or command for adding and scheduling a puzzle, and evidence of what passed. Separate demonstration fixtures from approved live content. Record deviations and unresolved implementation questions.
5. Treat the game as ready when a guest can finish, revisit their results, share a spoiler-free score, play a missed puzzle and return to the correct next daily on both mobile and desktop. Ensure the sibling game’s registration and routes work if already present. The requested scope is two daily games, with occasional theme days inside the same routes. Independent sport, geography, science and history games are follow-up product decisions.

## Rarity game requirements

### Daily mix and player flow

Use exactly five prompts, each with one primary category. The normal daily uses five distinct primary categories. Rotate categories across days: nature, entertainment, sport, history, geography, science and technology, food and drink, language, and everyday knowledge. A themed day may repeat a primary category when each prompt has a distinct subtopic and all five are broad enough to play. A theme is a calendar tag and optional visible subtitle. It does not change timing, scoring, streaks or the route.

1. The ready screen shows the daily puzzle number, date and a brief instruction to type a valid answer that few players will think of. Start opens the first round. Show the prompt, scope, input and countdown together. Render the correct keyboard action for desktop and mobile.
2. Each armed round lasts **25 seconds**. Start the server deadline on the first successful open of that round, displayed alongside the prompt. Start or resume for an already-open round returns its existing deadline. The next timer begins only when Next successfully opens that round. The timer is paused between rounds and continues across refresh, navigating away, tab switches and loss of connectivity while a prompt is open.
3. **Lock answer** sends one explicit submission. The first accepted answer resolves the round. A submission received at or after the deadline resolves as Time expired. The server is authoritative. Pending input stays editable when possible, and submission controls must prevent accidental repeats. Preserve an in-flight committed result over any local timeout animation. The browser does not auto-submit unfinished typed text.
4. Blank or structurally invalid input is rejected with inline text and does not finish a round. For a well-formed but unrecognised answer, show “Answer not recognised. Check the spelling or try another.” The clock continues. Keep at most three unrecognised responses per round before the next nonempty well-formed entry is final. On that final entry, acceptance scores normally and rejection resolves as Unrecognised for zero. Avoid telling a player that a potentially valid missing answer is factually wrong. Rate limits must allow these ordinary attempts. If the player chooses Pass, resolve for zero immediately. Show Pass as a secondary action.
5. On resolve, replace the input with a short reveal containing the accepted canonical name where applicable, its rarity label and points, and one short explanation about that answer if available. For a miss, show one editor-selected accepted example. Update the accumulated score and show the corresponding visual reveal. After the fifth round, the persisted recap is available immediately and the player can continue to it from the final reveal.
6. Recap shows five outcomes, accumulated points, the player’s rarest answer and examples they missed. Use highest score, then earliest round as the rarest-answer tie-break. “Review answers” shows the prompt, the player’s accepted answer or outcome, a common example, a distinct deep cut when available, and a short supported fact. The full accepted list, if surfaced, sits behind another disclosure on the owner’s completed review and shows canonical names and tiers. Keep large lists readable through count, search or pagination. A result can be shared without revealing its answers. See the shared comparison rules above.

### Scoring and feedback

The server gives the same points for the same canonical answer on a given puzzle revision. Store explicit editorial tiers with the answer bank. Calculate scores on a fixed scale and keep popularity a separate post-game statistic.

| Outcome or tier | Points | Editorial meaning |
|---|---:|---|
| Miss, pass or timeout | 0 | No accepted answer was locked. |
| Common | 25 | A likely first answer for the intended audience. |
| Uncommon | 45 | Recognisable with some recall. |
| Rare | 65 | Often overlooked but familiar to players with an interest in the subject. |
| Deep cut | 85 | Unusual and satisfying to remember. |
| Top find | 100 | An especially rewarding valid answer that someone can plausibly recall. |

Maximum daily score is **500**. A prompt may have more than one canonical answer in a tier. Give each published prompt an accessible common answer, at least three scored tiers and at least one top find. Score aliases identically. Prefer an answer players enjoy remembering when assigning the top tier. Familiarity, apparent recall likelihood, pilot distributions and editorial checks can guide tiers. Do not derive the official score from early or late crowd votes. A plausible rare answer can score highly even if a daily audience learns to pick it often. Display observed pick rates distinctly from the assigned points.

**Optional audience aggregates in version one when enough people play.** Use terminal answers from completed daily runs, counted once per guest attempt and ordinal. The denominator is the number of accepted responses for that prompt in completed ranked runs. Wording is “X% of correct responses picked this.” A player with a pass or miss is excluded from that denominator. Show the observed most-picked answer only when the same thresholds are met. Require at least 50 accepted responses to the prompt, and at least five picks of a specific answer before showing its percentage. Resolve a tie for most-picked by canonical display name. Do not retroactively rescore anything. Until data qualifies, show the editor’s common example without labelling it as player popularity. Keep unranked runs out.

**Visual reward.** Add a card for each accepted answer in today’s result. Include answer name, category, tier and an optional visual or icon. A top find gets a brief, distinctive reveal that also works with reduced motion. Make feedback immediate in text and score even when images fail. The cumulative score can be shown alongside the five card slots. A miss has an outcome slot and no answer card in the collection.

**Persistent collection.** Add Deep cut and Top find answers the player unlocked in completed ranked or archive runs. Atomically record unlocks on completion, keyed by guest and stable answer entity ID, independent of spelling and prompt revision. A repeated entity adds to its find count at most once per completed prompt, retains the first date and strongest tier, and never creates a duplicate card. Store the source prompt and fact for the strongest occurrence. Preserve the first occurrence on equal tier. The page offers All plus category filtering, most recent unlock first and a simple empty state linking back to today’s game. This collection is private to the guest. General history shows dates and scores even when the player has no collection unlock.

### Answer matching and authoring

Use one canonical answer record per accepted entity. Provide a prompt-specific canonical name, stable entity ID reusable across puzzles, explicit alternatives, one tier, factual explanation where useful and references supporting eligibility. Common collective answers such as “penguin” must be handled deliberately. If the prompt accepts any kind of flightless bird and a collective term is accepted, assign it its own canonical record and tier. Aliases of a species must map to that species, with no alias silently equating an entire group to one arbitrary species.

**Lookup pipeline.**

1. Accept UTF-8 free text with a sensible length cap of 120 code points. Trim whitespace, apply Unicode NFKC and consistent case folding, remove diacritics for lookup, turn punctuation and hyphen separators into single spaces and collapse whitespace. Remove apostrophes within words. Preserve letters and digits. Use identical deterministic normalisation at import and at play. Store display labels with their intended typography.
2. Try an exact match against canonical labels and explicit aliases for that prompt. Require aliases to resolve to one entity. Fail the content import on distinct entities sharing a normalised lookup key unless the editor removes the ambiguity and requires a more specific answer.
3. For a key of at least five normalised characters, a single-edit match can show a confirmation only when every matched key maps to the same entity. Include an adjacent transposition as one edit. Apply this only after pressing Lock answer and only to near matches within the eligible answer list. Display “Did you mean [label]?” with confirm and edit actions. A suggestion does not score by itself. Confirm submits the server-provided short-lived candidate token, bound to guest, round and original input until the deadline. Edit returns to the input. If edit or timeout wins first, the suggestion cannot override the outcome. Up to two such prompts per round, then apply the ordinary unrecognised flow. Multiple candidates or short/ambiguous names ask the player to check spelling without revealing alternatives. Never show an answer list as they type.
4. Accept a confirmed candidate only before the server deadline. Where a normalised canonical or explicit alias is an exact hit, commit it immediately. Compare by stable ID only after lookup. Apply server scoring to canonical entry. The browser must not decide answer validity.

**Editorial workflow.** Choose prompts whose accepted universe has clear boundaries and good sources. Write accessible rules in player language, including date or edition when facts change. Build a broad bank from applicable sources. Sample common and obscure valid answers by hand. Avoid a rubric that rewards an ultra-obscure missable fact at the expense of legitimate answers. A count below five entries prompts an editorial review before publishing even if the tier checks pass. Put evidence and any ambiguity rationale into source notes. Do not use live LLM judgement during play. Editorial assistance may help compile candidates, but every published scored answer needs a reliable eligibility basis.

Every recap prompt offers “Suggest a missing answer or correction”. Accept the proposed answer, reason and optional source URL. Keep the report private. The editor checks it and can add it to later revisions. Clearly communicate the published revision used by past games wherever a scoring correction is relevant. The owner can review reports through the existing admin route or a documented CLI workflow.

### Example daily and match fixtures

Illustrative prompts and indicative common/deep cut pairs for product testing. Create a verified bank covering the full declared scope before publishing these to players. For fixtures, keep the placeholder bank obviously marked as incomplete and excluded from the live schedule.

| Category | Prompt | Illustrative common answer | Illustrative top find |
|---|---|---|---|
| Nature | Name a living bird that cannot fly. | Emu | Kākāpō |
| Film | Name a feature film whose story repeatedly resets to the same day for a character. | Groundhog Day | Happy Death Day |
| Sport | Name a senior men’s FIFA World Cup winning national team. | Brazil | Uruguay |
| Science | Name a chemical element named after a geographical place. | Californium | Hafnium |
| Food | Name a dish whose conventional version uses chickpeas as a principal ingredient. | Hummus | Chana masala |

The last example requires clear sourcing and a curator’s scope note to handle regional and ingredient variants. Prefer a more bounded prompt for an initial live run if the bank or scope cannot be reviewed comprehensively. Kākāpō is a useful acceptance fixture. Forms with and without macrons must score identically. As a separate matching fixture, when two allowed names are one edit away and the input is ambiguous, the server should return the generic correction message. Use synthetic fixtures for that test.

### Rarity-specific acceptance tests

- One day contains five ordered prompts. A typical day uses five different categories. A properly tagged themed day can use five different subtopics within one theme.
- The server returns the proper point tier for each alias, optional canonical typo confirmation, timeout, pass and unrecognised response. Confirming an outdated candidate cannot score. An unknown entry with remaining retries neither ends the round nor extends the clock.
- A clock crosses midnight while the player is in round four. Round five remains on the old puzzle inside its finish window. The new day is independently available. Refresh during round four restores its deadline. A second tab cannot submit another answer to a completed round.
- Exact scoring fixtures yield zero for a miss and 500 for five top finds. A match returns identical points before and after any observed popularity changes.
- The recap chooses the first top find on a tie, explains a plausible missed answer, populates collection unlocks only once and shows dates and counts after reload. Five misses still earn completion.
- Test today’s five ordinary prompt payloads and rendered client bundles for hidden keys. A public share preview leaks no prompt, free text or canonical answer. A comparison link that has been revoked or whose viewer has not completed the same date cannot reveal answers.
- The site works without media, without signing in, with reduced motion and with an input that needs punctuation, spaces or diacritics. Use a screen reader smoke test for edit, typo confirmation, time expiry and reveal focus.

### Scope after the first release

Observe return and completion by category and occasional themed day. A History rarity edition is the first specialist idea to test if demand and editorial capacity justify it. Keep geography and sport in the rotation until a distinct standalone direction emerges. The first release requires one Rarity daily alongside one Estimation daily, not multiple specialist dailies.

### Product references

- [Krillion’s FAQ](https://krillion.io/faq) describes curation, rarity and choosing a satisfying top find.
- [Farflung’s guide](https://farflung.game/how-to-play) documents progression, rare answers and the end-of-round reveal.
- [Plain’s guide](https://playplain.app/how-to-play) documents typed play and explainable results.
- [Wonderhop’s guide](https://wonderhop.io/how-to-play/en) describes its Abyss mode, a close competitor.
- [New Zealand Department of Conservation on kākāpō](https://www.doc.govt.nz/nature/native-animals/birds/birds-a-z/kakapo/) is a potential answer reference for the example.
