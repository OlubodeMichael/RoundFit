# App Tour / Coach Marks Plan

Status: **Phases 0 to 2 built (2026-12-18), not yet tried on a device.** Target: v1.1 (design release).

## 0. Build notes (what was built, 2026-12-18)

**Redesigned at the user's request: a guided walkthrough with Next, not tap-to-do.**
Sections 4 (principle 2), 5 and 7 below are superseded by this section.

1. **Welcome card** (first Home view): "Welcome to RoundFit", **Show me around** / Skip.
2. **Home walkthrough** (`HOME_TOUR` in `lib/tour/hints.ts`), paged with **Next** and a
   "3 of 11" counter. A spotlight glides over each part of Home and the mascot says what it
   is for: calorie budget, today's activity, today's focus, readiness, daily insight,
   water, meals, workouts. Then each tab (Home, Insights, Progress, Profile), the red
   record button (start a live workout) and the Log button. Home scrolls itself to each
   card. Cards that aren't there for this user (e.g. Readiness before any data) are
   skipped and left out of the count. Nothing underneath can be tapped during the walkthrough.
3. **Ends on Profile:** the walkthrough's last step (15) moves to Profile and spotlights
   "Replay app tour". Skip at any point (including on the welcome card) jumps to that step.
4. **Page hints:** the first time Progress or Profile is opened, one card explains it
   (Got it / Skip tips). At most one per session.

Everyone gets it, whatever the account age (no existing users yet). Profile > Personalization >
"Replay app tour" and the dev "Reset tour" replay it all.

- **No library:** custom `react-native-svg` mask with a Reanimated cut-out.
  `react-native-spotlight-tour` was stale and needs a `react-dom` peer.
- **Files:** `lib/tour/{hints,select,tour-store,targets}.ts`, `context/tour-context.tsx`,
  `components/tour/{TourOverlay,MascotTooltip,WelcomeIntro,TourTarget}.tsx`,
  `utils/overlay-registry.ts`. Rules tested in `__tests__/tour-select.test.ts`.
- **Never over a popup:** `useRegisterOverlay` (AppModal, badge review, announcement,
  photo analysis, food camera). A popup mid-walkthrough pauses it, and it resumes at the same step.
- **Events:** `tour_hint_shown`, `tour_step_shown` (step, target), `tour_hint_completed`,
  `tour_skipped` (step), `tour_skipped_all`.
- **Ship in a native build, not an OTA:** it runs in the first session, which an OTA
  can't reach on a new install.
- Dev: Profile > Sheet gallery > App tour > Reset tour.

## 1. Problem

New users finish onboarding, land on Home, and don't know where things are. The
app has five tabs (Home, Insights, Log as the centre FAB, Progress, Profile), and
most of the value sits one or two taps deep: food logging modes (photo, barcode,
search, manual), the Log hub rings, daily insight, weekly report, badges.

## 2. Goal and success metric

Get a new user to their **first logged meal** and their **first look at
Insights** without confusion.

Measure in PostHog:
- `% of new users who log food within 24h of signup` (primary)
- `% who open Insights in their first 3 days`
- Hint funnel: `hint_shown` → `hint_completed` vs `hint_skipped`, per hint

Capture a baseline from the current build before shipping so there is something
to compare against.

## 3. Recommendation

| Piece | Choice | Why |
|---|---|---|
| Spotlight + tooltip mechanics | **react-native-spotlight-tour** | Cuts a hole in a dimmed overlay around a real element, steps through a sequence, and leaves tooltip rendering to us. Depends on `react-native-svg`, which we already ship. |
| Motion (pulse rings, tooltip entrance, arrow bounce) | **Reanimated 4** (already installed) | No new dependency, and it matches the motion used in the v1.1 sheets. |
| The guide character | **Existing `LivingMascot`** (`components/mascot/LivingMascot.tsx`) | We already have a sprite mascot with `wave` / `celebrate` / `idle` actions. Having it "say" the tooltip fits the playful v1.1 direction, and we don't need Lottie or Rive. |

Not recommended right now:
- **Lottie / Rive**: they need a native build and new assets. Revisit only if the
  mascot sprites can't do something we need (e.g. a hand-swipe gesture).
- **react-native-copilot / rn-tourguide**: they work, but their opinionated
  default UI would need overriding anyway, and they're maintained less actively.

Fallback if the library doesn't work with our custom tab bar or Expo SDK 54: build
our own spotlight with `react-native-svg` (a `Mask` with a rounded-rect cut-out)
plus Reanimated. It's about a day of work, because we only need `measureInWindow` plus
an overlay.

## 4. Principles

1. **Teach each feature where it's used, not in one long tour.** No 7-step tour on first launch.
   Each tab shows its own 1 to 3 hints the first time it's opened.
2. **Teach by doing.** When a hint points at a button, the user completes it by
   tapping that button, not by pressing a "Next" button.
3. **One hint on screen at a time**, and never on top of a sheet, modal, paywall,
   keyboard, or an active workout session.
4. **Always skippable.** "Skip tips" in every tooltip turns off all remaining hints. They can be re-enabled from Profile > Help.
5. **Respect Reduce Motion** via the existing `useReduceMotion` hook: replace the
   pulse and bounce animations with a static highlight.
6. Copy follows the house rules: short, friendly, no em dashes.

## 5. Hint inventory (v1)

| # | Screen | Target | Trigger | Copy (draft) | Completes when |
|---|---|---|---|---|---|
| H1 | Home | Welcome intro (no target, centred card, 4 pages with **Next**) | First Home view after onboarding, ~600ms after the cards finish animating in | "Welcome to RoundFit", then 3 intro steps: Log in seconds, Know where you stand, See what works (copy in `WELCOME_STEPS`, `lib/tour/hints.ts`). Last page: **"Log my first meal"** and "I'll explore on my own". "Skip" on the earlier pages | "Log my first meal" starts H2. "Skip" / "Explore" ends the chain (per-tab hints stay on) |
| H2 | Tab bar | Log FAB | Straight after H1; or on next session start if the chain was interrupted and no food is logged yet | "Everything you track starts here. Tap it." | User taps the FAB |
| H3 | Log hub | Food card | Chained from H2 | "Tap Food to add a meal." | User taps Food |
| H4 | Food log | Photo / scan entry | Chained from H3 | "Snap your plate and I'll do the maths. Barcode and typing work too." | User picks any entry mode, or dismisses |
| H5 | Home | `CalorieBudgetCard` | Next Home view after the first meal is saved | "Nice! This is what's left for today. It drops as you log." | Tap anywhere (info hint) |
| H6 | Tab bar | Insights tab | Day 2+, Insights never opened | "A fresh read on your day lands here every morning." | User taps Insights |
| H7 | Progress | Weight / trends | First Progress view | "Your trends build up here. Give it a week." | Tap anywhere |
| H8 | Profile | Badges row | First Profile view | "Badges you earn live here. Want to see what's next?" | Tap anywhere |

If the user logs food any other way before the chain finishes (e.g. via the Home
MealsCard), the chain ends quietly and H5 fires as normal.

H1 to H4 make up the **first-meal path**, which is the only chained sequence. Everything
else is a standalone hint, triggered independently.

When the first meal is logged, the mascot plays `celebrate` once, which ties into
the Rewards badge if one unlocks.

## 6. Architecture

### 6.1 Files

```
lib/tour/hints.ts          // hint registry: id, screen, copy, trigger predicate, completion type
lib/tour/tour-store.ts     // persistence (seen / completed / skippedAll), keyed by user id
context/tour-context.tsx   // gatekeeper: decides which single hint (if any) may show now
components/tour/
  TourOverlay.tsx          // wraps SpotlightTourProvider, custom tooltip renderer
  MascotTooltip.tsx        // LivingMascot + speech bubble + Skip tips
  TourTarget.tsx           // thin wrapper around the library's AttachStep, takes a hint id
```

The provider mounts in `app/(tabs)/_layout.tsx`, so it covers all tabs and the
custom tab bar, but not onboarding, auth or the paywall.

### 6.2 Persistence

- AsyncStorage key `@roundfit/tour/v1/<userId>`: `{ seen: string[], completed: string[], skippedAll: boolean }`.
- Keyed per user so that a sign-out followed by a different sign-in doesn't inherit state.
- Optional (phase 3): mirror to the backend `users` row so hints don't reappear
  after a reinstall. Remember: update via `resolveProfileForAuthUser`, not
  `.eq('id', user.id)`.

### 6.3 Gatekeeper rules (tour-context)

A hint may show only if **all** of these hold:
- onboarding is complete and the user is on a `(tabs)` route
- no `AppModal` / sheet / paywall is open (expose an `isOverlayOpen` signal from
  `components/ui/AppModal.tsx`)
- no active workout session
- the keyboard is hidden
- `skippedAll` is false and the hint isn't already completed
- the target has been measured and is on screen (scroll it into view first if it's in a
  `ScrollView`, or skip it until the next visit)
- at most 1 standalone hint per app session (the first-meal chain is exempt)

### 6.4 Analytics (PostHog)

`tour_hint_shown`, `tour_hint_completed`, `tour_hint_dismissed`,
`tour_skipped_all`, each with `{ hint_id, screen, days_since_signup }`.

### 6.5 Dev tooling

Add "Reset tour" and "Force hint ▸" entries to `app/(tabs)/profile/dev-sheets.tsx`.

## 7. Existing users (superseded: everyone gets the full tour, see §0)

v1.0 users already know the app. Rules:
- Accounts created **before the v1.1 release** see only the standalone hints for
  anything genuinely new in v1.1, and never H1 to H4.
- New accounts get everything.

This uses `created_at` from the profile, compared against a hard-coded release date
constant.

## 8. Phases

**Phase 0: spike (half a day)**
- Install `react-native-spotlight-tour` on a branch and confirm it works with Expo
  SDK 54 / New Architecture, the custom floating tab bar FAB, and dark mode.
- Check its current maintenance status and open issues.
- Go / no-go. On no-go, switch to the custom SVG mask fallback (section 3).

**Phase 1: first-meal path (2 to 3 days)**
- Registry, store, gatekeeper, overlay, `MascotTooltip`.
- H1 to H4 + celebrate moment.
- PostHog events, dev reset.

**Phase 2: standalone hints (1 to 2 days)**
- H5 to H8.
- "Show tips again" toggle in Profile > Help.

**Phase 3: polish and measure**
- Backend persistence (optional).
- Read the funnel after about 2 weeks and cut or rewrite any hint with a high skip rate.

Ships in a **native build** only if Phase 0 adds a native dependency.
`react-native-spotlight-tour` is JS-only on top of `react-native-svg`, so it may be
OTA-eligible. Confirm in Phase 0 before relying on that.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Custom tab bar buttons are hard to measure | Wrap the tab buttons in `TourTarget` inside `(tabs)/_layout.tsx` directly; fall back to `measureInWindow`. |
| Target is below the fold in a ScrollView | Scroll to the target before showing, or defer to the next visit. |
| Hint collides with a sheet / check-in modal / badge modal | Gatekeeper `isOverlayOpen` check, plus retrying on the next focus. |
| Users find hints annoying | One standalone hint per session, global Skip, and measure skip rate per hint. |
| Mascot sprite frames are heavy in the overlay | Reuse the already-loaded sprites; use a static frame under Reduce Motion. |

## 10. Decisions (formerly open questions)

1. **Keep a short welcome (H1), with one clear button.** Right after a long
   onboarding, a spotlight that suddenly pulses the FAB with no context feels
   jarring. A single mascot card gives a moment to get oriented and one obvious next step.
   The "explore on my own" link respects confident users. It only turns off the
   chain, not the per-tab hints, because people who say they don't need help often still
   get lost later.
2. **The tour runs after the paywall.** The paywall lives outside `(tabs)` and the
   tour provider only mounts inside `(tabs)`, so this happens by default. It also means
   the first-meal moment lands when the user can actually use the app, and with
   the Free Uses Bucket a photo log still works for free users.
3. **No backend persistence in v1.1.** AsyncStorage per user is enough. A
   reinstall in the first week is rare, and the existing-user rule (section 7)
   already stops older accounts from seeing the first-meal chain again. Revisit
   only if PostHog shows `tour_hint_shown` firing twice for the same user.
4. **The copy in section 5 is final for v1**: short, second person, the
   mascot speaking, no em dashes. Tune it from the per-hint skip rates after launch,
   not before.

### Why these choices work (UX rationale)

- **Activation beats education.** The one thing that predicts retention in
  food/fitness apps is completing the core action early. Every hint in the
  chain moves toward logging the first meal. Nothing explains features in the abstract.
- **Hints in context are remembered; front-loaded tours are not.** Users skip
  multi-step intro tours and forget what they saw. A hint shown the moment someone
  opens a tab for the first time answers the question they have right then.
- **Doing beats reading.** Making the user tap the real button builds the
  muscle memory of where it is, which is the navigation problem we're solving.
- **Restraint keeps trust.** One standalone hint per session and a global skip
  stop the tips from feeling like nagging.
