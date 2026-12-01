# Editorial style guide — Rarity (DRAFT for owner sign-off)

This captures the editorial rules the handoff states, plus the conventions
the shipped importer enforces and the choices still marked open in
`QUESTIONS.md` (section E, editorial & content). **Nothing here is final until
the editorial owner signs off** — this document exists so that sign-off has
something concrete to approve, amend or reject.

## 1. Choosing prompts

- **Clear boundaries.** The accepted universe must be stateable in one or two
  sentences a player can read in the scope note during a 25-second round.
  If you cannot define the boundary in player language, do not publish the
  prompt (handoff: "clear boundaries and good sources").
- **Eligibility.** Every published scored answer needs a reliable reference
  that establishes why it fits the prompt's scope. Record the title, publisher
  and URL in `sources`. Record familiarity separately in `review.rarityReason`.
- **Date the prompt.** Where facts change over time (world champions,
  filmographies, "current" anything), the prompt text or scope note must pin
  the edition (e.g. "as of the 2022 final"). Do not rewrite published prompts'
  meaning silently — corrections go through the revision workflow below.
- **Avoid ultra-obscure traps.** The bank must reward legitimate knowledge,
  not reward remembering a trivia footnote nobody can reach (handoff: "avoid
  a rubric that rewards an ultra-obscure missable fact at the expense of
  legitimate answers").

## 2. Building the answer bank

- Minimum **5 entries per prompt** for live content — below that the importer
  rejects publication pending review (enforced).
- Every prompt needs (enforced): an accessible **common** answer, **≥3 scored
  tiers** represented, and **≥1 top find**.
- Tier meanings (fixed points — see §3):

| Tier | Points | Assign when… |
|---|---:|---|
| Common | 25 | Most of the intended audience gives this first. |
| Uncommon | 45 | Recognisable with a little recall. |
| Rare | 65 | Familiar mainly to people with an interest in the subject. |
| Deep cut | 85 | Unusual and satisfying to remember. |
| Top find | 100 | Plausibly recallable, and the answer a player is happiest to have found. |

- **Prefer an answer players enjoy remembering** when assigning the top tier
  (handoff). Between two equally obscure candidates, the delightful one wins.
- **Sample by hand.** Write common and obscure candidates yourself before
  publishing; do not rely on recall alone to sanity-check tier spread.
- Set `_meta.answerReviewVersion` to `1` for new batches. The importer and
  release checks then require sources and a rarity rationale on each answer.
  Record concerns in `review.concerns` using `ambiguous`, `regional_familiarity`
  or `weak_evidence`, or use an empty list after checking each concern.
  Flagged answers require a `review.resolution`. Explain the evidence,
  wording, disambiguation or tier change that resolved the concern. Remove
  candidates with unresolved eligibility. Existing packs without a version
  can still be checked and retain their original revision IDs.
- Record the intended audience when familiarity depends on geography or
  culture. Use manual examples or pilot results to support tier choices.
  Model-generated suggestions require the same evidence and editorial review.
- Pilot distributions (A4, decided): fixed editorial tiers; a small invited
  staging pilot runs through the existing unranked/demo workflow. Obvious
  mis-rankings are adjusted **before publication**. Distributions may inform
  future tier assignment but **never rescore** published puzzles.

## 3. Aliases, entities and names

- One canonical record per accepted entity; aliases map to exactly one entity
  (enforced by the importer's unique-normalised-key rule).
- **Diacritics are aliases by default** (kākāpō ≡ kakapo) — this is the shipped
  convention; see §3 for the decided policy (no per-entity opt-out in v1).
- **Collective terms** (e.g. "penguin") get their own canonical record and
  tier; species aliases map to the species, never silently to the group
  (handoff).
- **People's names** (E15, decided): living and historical people both
  qualify. Use the **full display name** the source uses, with authored
  aliases. Accept a **surname alone only when it is unique within the
  prompt's scope**. Keep apostrophe normalisation; no bespoke global name
  parser.
- **Regional variants** (E14, decided): regional spellings and equivalent
  names share one entity and one tier. A term with a **distinct meaning in
  the prompt** gets its own entry or the prompt requires disambiguation.
- **Diacritics** (E16, decided): accent-insensitive matching stays; canonical
  spelling appears in results; import-time collision checks stay. There is no
  per-entity opt-out in v1 — if accents alone distinguish two eligible
  entities, require other unambiguous wording or narrow the prompt.
- **No zero-point accepted bank** (E13): every in-scope valid answer scores
  its authored tier; out-of-scope entries go through the existing
  reject/report rules.

## 4. Scope notes

- One to two sentences, player language, no jargon without explanation.
- State exclusions explicitly (the handoff's example: "Television series,
  episodes, animation and short films excluded").
- State how regional/ingredient variants are judged (the handoff's hummus
  example: "Hummus variants must keep chickpeas principal").
- Voice: second person, neutral, no marketing. Sentence case. Same style as
  the shipped demo content.

## 5. Themed days

- A theme is a calendar tag (`themeTag`) plus optional subtitle
  (`themeSubtitle`). It does not change timing, scoring, streaks or routes
  (E6), and the 500-point maximum applies to themed days too (E9).
- A themed day may repeat a primary category **only** when each prompt has a
  distinct subtopic (E8: editorial requirement; no subtopic schema field in
  v1), and all five are broad enough to play (enforced: repeated category
  requires a theme tag).
- **Calendar ownership**: Jack or the delegated editor owns the theme calendar.
  Starting rule for the first 14 release dates: **at most one themed day in
  any seven-day block** (E5). Holidays are scheduled normally (E7).

## 6. Corrections and revisions

- Published scoring inputs are immutable (enforced). Factual copy corrections
  ship with an editorial note; confirmed scoring errors are recorded for a
  future revision, affected results labelled if needed, and historical
  comparisons preserved (handoff).
- **Changing facts** (E12): scope the prompt to a date, edition or season
  rather than rewriting meaning silently. Unpublished material is simply
  updated. Released scores and numbers are never recomputed; add a **visible,
  dated correction note** on the affected recap (puzzle-level
  `correctionNote`/`correctionDate` — rendered on the recap when present).
- Review player reports **weekly** and triage a broken active puzzle the day
  it is found. Run `npx tsx scripts/reports.ts list` for the published prompt,
  scope, revision, entered term, matched answer when supplied, and supporting
  evidence. Set `reviewed` while gathering evidence. Set `accepted` once the
  report's claim is confirmed, or `rejected` once it is ruled out.
- For a confirmed rejection, check whether the intended entity already exists.
  Add an alias if it does, or add a canonical record with eligibility evidence
  and a rarity rationale if it qualifies as a new entity. For a wrong match,
  correct the alias or require a more specific term. If the wording caused the
  error, revise the prompt or scope. Apply corrections to the next unpublished
  revision of that prompt. The importer gives changed scoring inputs and review
  metadata a new revision ID.
- Run `npx tsx scripts/reports.ts quality` to see confirmed cases and resolved
  totals separately for rejection reports and wrong-match reports. These are
  rates among player reports. For an estimate beyond reports, use a sample
  from an editorial playtest. Review a sample of rejected terms for
  eligibility and a separate sample of accepted inputs for whether the
  intended entity was returned. Run `npx tsx scripts/reports.ts audit <sample.json>`
  on a private, local JSON file with separate arrays such as
  `{"rejections":[{"qualifies":true}],"acceptedMatches":[{"correctEntity":true}]}`.
  The command prints both counts and rates. Track whether the remedy is answer
  coverage, alias mapping, prompt wording, or rarity review.
- Where a scoring correction is relevant to a past game, communicate the
  published revision used (recap data carries revision IDs).

## 7. Pre-publication checklist (per prompt)

1. Boundary stateable in player language? (scope note)
2. ≥5 answers, ≥3 tiers, ≥1 top find, ≥1 accessible common answer?
3. Every answer has eligibility evidence, a separate rarity rationale, and a resolution for each flagged concern?
4. Aliases checked: every normalised key maps to exactly one entity?
5. Diacritic and regional variants covered as aliases?
6. Common-vs-deep-cut sampling done by hand?
7. Date/edition pinned if facts change over time?
8. Importer run with `"live": true` and `"answerReviewVersion": 1` (or preview with fixtures)?

## 8. Buffer target

14 release dates, source-reviewed, per live game before public launch
(handoff launch-readiness target). The shipped demo bank is explicitly
**not** approved content (`LOCAL DEMO` markers) and exists for local
demonstration only.
