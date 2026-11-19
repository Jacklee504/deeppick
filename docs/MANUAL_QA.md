# Manual QA checklist — Rarity (pre-launch)

The automated suites (unit, Playwright, axe-core, smoke, leak scan) cover the
mechanics. This checklist covers what only a human on real hardware can verify.
Run it against the demo daily on a dev deployment. **Nothing here needs a
product decision** — it is pure verification. Re-run whenever a release changes
the game surface, and fully before public launch.

How to use: check every box, note the date + device, file issues separately.
Skipped items must be listed with a reason, never silently omitted.

## 1. Devices

- [ ] iPhone (Safari, real device, latest iOS)
- [ ] iPhone (Chrome — note: still WebKit underneath, verify anyway)
- [ ] Android phone (Chrome, real device)
- [ ] Desktop Chrome, desktop Safari, desktop Firefox (latest)
- [ ] Small phone class: 320 px-wide viewport (or iPhone SE class)
- [ ] Tablet if tablet traffic is expected

## 2. Touch & ergonomics (real device, not emulation)

- [ ] All targets comfortably tappable one-handed; nothing sits in the
      accidental-touch zone during a 25 s round
- [ ] Typing in the answer input opens the keyboard; the input stays visible
      with the keyboard up (no scroll-into-void)
- [ ] Autocorrect/autofill of the OS does not fight the answer input
      (autocomplete attributes correct)
- [ ] Tap Lock → reveal → Next flow with no double-tap mishaps; taps register
      once (no 300 ms delay feel)
- [ ] Timer ring and countdown readable at arm's length in daylight
- [ ] Orientation change mid-round does not lose state or hide the input
- [ ] No horizontal scroll or clipped content at 320 px on any screen
      (automated too, verify visually)

## 3. Screen reader (VoiceOver on iOS + NVDA or VoiceOver on desktop)

- [ ] Landing page announces page title, game name and primary CTA sensibly
- [ ] Start button labelled; starting announces the first prompt and the
      category
- [ ] Answer input announces its label ("Your answer"); typed value readback
      works
- [ ] After locking, the reveal (outcome, points, tier) is announced —
      live region works without needing to hunt
- [ ] Typo suggestion flow ("Did you mean X?") is announced and confirmable
      from the keyboard and from the screen reader
- [ ] Pass and Time expired announcements are clear
- [ ] Recap is navigable: total, per-round marks, streaks, share controls
      reachable and labelled
- [ ] Share link flow announces success/failure ("Share link created.")
- [ ] Skip-to-content (or equivalent) works; header links are not a trap
- [ ] Nothing focuses into the countdown-only elements or decorative aurora

## 4. Reduced motion & visual comfort

- [ ] With OS "reduce motion" ON: no aurora animation, no count-up sweep, no
      ring pulse — everything static but complete (automated playthrough
      covers mechanics; verify the feel)
- [ ] Dark theme comfortable in a dark room and in sunlight
- [ ] Focus visible on every interactive element when tabbing (keyboard run)
- [ ] No text smaller than readable on a 320 px screen
- [ ] 320 px header: brand on its own row, all four section links visible
      and tappable, no sideways page scroll
- [ ] 320 px ready screen: feature pills sit two-up without wrapping, the
      start button stays on one line
- [ ] Collection at 320 px: category filters scroll in one row (no stack)
- [ ] 404 page (any bad URL) shows the mascot card and returns to today

## 5. Keyboard-only desktop pass

- [ ] Tab order: header → main → controls, no skipped or trapped focus
- [ ] Enter starts a ready game (documented behaviour)
- [ ] Enter locks the answer; Enter advances the reveal
- [ ] Pass reachable and activatable without a mouse
- [ ] Typo-suggestion Confirm/Edit reachable via keyboard before the 25 s
      deadline in a realistic tempo; Enter accepts the focused control (no
      global Enter accepts suggestions)
- [ ] Focus returns to the input after each advance

## 6. Session & real-world conditions

- [ ] Mid-round reload (pull-to-refresh on mobile) restores the round and any
      typed draft; server deadline still enforced
- [ ] Airplane mode mid-round: clear error or graceful expiry, no silent hang;
      recovery after reconnect works (retry state)
- [ ] Lock screen / app switch mid-round returns to a correct remaining time
- [ ] Closing the tab during the 30-min finish window: Continue works from
      landing and archive
- [ ] Open an archive date while today's daily is mid-round: the archive
      screen shows *that* date's number, never resumes today's attempt
- [ ] Free guest finishes an archive date, reopens it: Play shows the recap
      (no error); a member additionally sees "Practice again"
- [ ] /plus with an active entitlement shows "You're a member" and links,
      never a purchase button
- [ ] 00:00–00:30 UTC (E26): with yesterday's daily unfinished, the ready
      screen offers "Continue yesterday's puzzle" and it resumes the ranked
      attempt; today's puzzle stays primary
- [ ] Cookie cleared/cleared-storage device behaves as a fresh guest
- [ ] "Delete my data" on /privacy: confirm flow, then fresh identity next
      visit; share links created before deletion stop resolving
- [ ] Lock screen for 40+ s mid-round, unlock: the reveal for the timed-out
      round appears by itself (wake resync), typed text is not clobbered
- [ ] Ready screen left open across 00:00 UTC: the new daily appears without a
      manual reload (tab visible at reset, and again after a background spell)
- [ ] Server unreachable on first load shows "Couldn't connect" with Retry —
      not the "no puzzle today" copy — and Retry recovers after reconnect
- [ ] Flaky connection (throttle to offline for ~0.5 s mid-lock): the answer
      still locks via the silent retry, no lost round

## 7. Sharing

- [ ] Share link unfurls in iMessage, WhatsApp and X/Twitter with the
      spoiler-free card (no prompt text, no answers in the preview)
- [ ] Opening your own link shows the owner view; opening from another device
      shows the viewer view with comparison only if that viewer completed it
- [ ] Revoke works; revoked link shows the neutral "unavailable" state
- [ ] Copy-to-clipboard fallback works where Web Share is unavailable

## 8. Content sanity (per release)

- [ ] Scope notes readable in ≤2 sentences at game tempo
- [ ] No answer label, alias, tier or explanation appears in any page source,
      OG payload, or network response before resolution (leak scan covers this
      automatically — spot-check one round manually anyway)
- [ ] Demo/archive dates in the archive index show correct dates, numbers and
      theme tag; today's puzzle is playable and shows as today; your own
      completed daily shows "· N/500" in the archive row (E4)
- [ ] /terms and /privacy reachable from the landing page; privacy notice
      `[OWNER]` items have been filled in before any public release
- [ ] Themed day share text includes the theme name (E52) without revealing
      an answer
- [ ] `npm run verify` green immediately before tagging the release

## 9. Freemium gate (Deep Pick+, round 10)

- [ ] Without `STRIPE_SECRET_KEY` / `STRIPE_PLUS_PRICE_ID`: `/plus` shows
      "Billing opens at launch"; `POST /api/plus/checkout` answers 503
      `unconfigured`; `/plus/success` without a session shows a recoverable
      message; `/rarity/stats` shows the upsell card
- [ ] Free guest: archive date playable exactly once; replaying after
      completion reopens the recap (no "Practice again" button — a Plus
      pointer appears instead); daily replay after completion is impossible
- [ ] Plus guest (grant via owner CLI): archive recap shows **Practice
      again**; replaying creates a fresh unranked attempt; streaks and the
      archive row's "N/500" are untouched by replays
- [ ] Plus guest: `/rarity/stats` renders days played, tier balance and
      recent days; archive practice never appears in the numbers
- [ ] `tsx scripts/grant-plus.ts <id> --revoke` removes access immediately
      (stats and Practice again revert to the free view)
- [ ] With Stripe test keys configured: checkout redirects to Stripe
      hosted page, cancel returns to `/plus`, success credits the right
      guest exactly once (reload `/plus/success` — no double grant)

## Sign-off

| Pass | Date | Devices | Screen reader | Issues filed | Signed off by |
|------|------|---------|---------------|--------------|---------------|
| 1 | | | | | |
