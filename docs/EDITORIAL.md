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
- **Good sources.** Every published scored answer needs a reliable eligibility
  basis (handoff). Practical standard: at least one authoritative reference
  that a curator could use to check each tier assignment. Record it in
  `sources` per answer; put ambiguity rationale into source notes.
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
- Pilot distributions (once a pilot mode exists — QUESTIONS.md A.4) may inform
  future tier assignment but **never rescore** published puzzles.

## 3. Aliases, entities and names

- One canonical record per accepted entity; aliases map to exactly one entity
  (enforced by the importer's unique-normalised-key rule).
- **Diacritics are aliases by default** (kākāpō ≡ kakapo) — this is the shipped
  convention; an explicit per-entity opt-out would need schema support
  (open, E.16).
- **Collective terms** (e.g. "penguin") get their own canonical record and
  tier; species aliases map to the species, never silently to the group
  (handoff).
- **People's names** (open, E.15): use the name a source uses; add the most
  common single-name alias if unambiguous. Apostrophes are removed by
  normalisation; hyphenated surnames are alias-normalised to the full form.
- **Regional variants** (open, E.14): default is one entity with aliases
  (colour/color). Split into separate entities only when the regional
  difference is itself the point of the prompt.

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
  (`themeSubtitle`). It does not change timing, scoring, streaks or routes.
- A themed day may repeat a primary category **only** when each prompt has a
  distinct subtopic and all five are broad enough to play (enforced: repeated
  category requires a theme tag; subtopic distinctness is editorial).
- Theme calendar ownership and a maximum frequency (e.g. ≤2/week) are open —
  E.5.

## 6. Corrections and revisions

- Published scoring inputs are immutable (enforced). Factual copy corrections
  ship with an editorial note; confirmed scoring errors are recorded for a
  future revision, affected results labelled if needed, and historical
  comparisons preserved (handoff).
- Player reports ("Suggest a missing answer or correction") are reviewed via
  `npx tsx scripts/reports.ts list` and statused `new → reviewed → accepted |
  rejected` (enforced statuses). Triage cadence and reporter feedback are
  open — E.19.
- Where a scoring correction is relevant to a past game, communicate the
  published revision used (recap data already carries revision IDs; labelling
  UI is open — E.12).

## 7. Pre-publication checklist (per prompt)

1. Boundary stateable in player language? (scope note)
2. ≥5 answers, ≥3 tiers, ≥1 top find, ≥1 accessible common answer?
3. Every answer has a source you would defend publicly?
4. Aliases checked: every normalised key maps to exactly one entity?
5. Diacritic and regional variants covered as aliases?
6. Common-vs-deep-cut sampling done by hand?
7. Date/edition pinned if facts change over time?
8. Importer run with `"live": true` (or preview with fixtures)?

## 8. Buffer target

14 release dates, source-reviewed, per live game before public launch
(handoff launch-readiness target). The shipped demo bank is explicitly
**not** approved content (`LOCAL DEMO` markers) and exists for local
demonstration only.
