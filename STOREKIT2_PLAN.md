# StoreKit 2 Interim Plan (RevenueCat paused)

**Goal:** get through App Review by selling the two existing subscriptions straight through
StoreKit 2, with no RevenueCat in the binary. Bring RevenueCat back after approval without
moving the paywall, the Pro gates or the product IDs.

**Status:** plan only, no code written yet (2026-11-19).

---

## 0. Before starting: one thing to be clear about

RevenueCat is not what makes App Store prices show up. StoreKit 2 has the same rule Apple
applies to everyone: **a first subscription is not served until it is attached to an app
version that has been submitted for review.** The 2.1(b) "no prices" rejection had several
Apple-side causes (an unaccepted agreement, IAPs not attached). Those still have to be done
with StoreKit 2 (see §6). What StoreKit 2 removes is RevenueCat's credential and config layer
as a place things can fail, and that is the reason to switch.

---

## 1. What exists today (RevenueCat touchpoints)

The integration is well contained. Almost every screen depends on our own hooks, not on
RevenueCat directly.

| File | RevenueCat usage | Action |
|---|---|---|
| `lib/purchases.ts` | `Purchases.configure`, Test Store vs App Store key | **Replace** with `lib/storekit.ts` |
| `context/subscription-context.tsx` | logIn/logOut, getOfferings, customerInfo listener, purchasePackage, restorePurchases | **Rewrite internals**, keep `SubscriptionValue` shape |
| `app/paywall.tsx` | Imports `PurchasesPackage`, `PACKAGE_TYPE`, `checkTrialOrIntroductoryPriceEligibility` | **Rework** to use our own `Plan` type |
| `app/_layout.tsx` | Calls `configurePurchases()` at line ~285 | Swap to the StoreKit init |
| `constants/subscription.ts` | `ENTITLEMENT_ID`, `USE_TEST_STORE` | Replace with `PRO_PRODUCT_IDS`; keep `PAYWALL_ENABLED` |
| `app.config.js` (131-132) | `revenueCatIosKey`, `revenueCatTestStoreKey` | Remove from `extra` |
| `package.json` | `react-native-purchases`, `react-native-purchases-ui` | Uninstall; add StoreKit 2 lib |
| `hooks/use-is-premium.ts`, `hooks/use-pro-access.ts` | Read the context only | **No change** |
| 13 screens / components (insights, progress, food, ProLock, InsightCard, profile/subscription, use-daily-coaching) | Go through `useProAccess` / `useIsPremium` / `useSubscription` | **No change** if the context shape holds |
| `app/(tabs)/profile/subscription.tsx` | Opens `MANAGE_SUBSCRIPTION_URL` | Optional: native manage-subscriptions sheet |

Backend (`roundfit-backend`):

| File | Action |
|---|---|
| `middleware/requirePremium.ts` | Remove the RevenueCat fallback; trust the `subscriptions` row written from verified Apple transactions |
| `controllers/subscriptions.controller.ts` `verifyPurchaseHandler` | Repurpose: accept a StoreKit 2 signed transaction (JWS), verify it, upsert `subscriptions` |
| `services/revenuecat.ts`, `middleware/revenuecatWebhook.ts`, `/webhooks/revenuecat` | Leave in place, unused. Do not delete |
| New: `/webhooks/appstore` | App Store Server Notifications V2 (phase 2, see §4.3) |

**Main design rule:** `SubscriptionValue` (status, isPremium, isTrial, currentPeriodEnd,
daysLeft, offeringsUnavailable, offeringsError, reloadOfferings, purchase, restore, refresh) stays
the contract. Only `offerings: PurchasesOfferings` and `purchase(pkg: PurchasesPackage)` change
type, and only `app/paywall.tsx` uses them. Bringing RevenueCat back later is then one more
internal swap.

---

## 2. Library choice

**Recommended:** `expo-iap` (Expo module, StoreKit 2 on iOS, config plugin, from the
`react-native-iap` maintainers). It fits the Expo 54 / RN 0.81 setup without a Nitro
dependency. Fallback: `react-native-iap` v14 (also StoreKit 2, but needs
`react-native-nitro-modules`).

What to check when choosing the exact version (spike, about 1 hour):

- Fetch subscriptions with `subscriptionOfferDetails` / intro offer info
- `appAccountToken` supported on purchase
- Intro-offer eligibility (`isEligibleForIntroOffer` for subscription group)
- Current entitlements (`Transaction.currentEntitlements`) and the `Transaction.updates` listener
- Exposes the JWS (`jwsRepresentation`) for server verification
- `AppStore.sync()` for restore, `showManageSubscriptions`

Not chosen: writing our own Swift module. There are already three local modules
(`apple-llm`, `watch-bridge`, `workout-live-activity`), so it's possible, but it's more
risk than needed for a temporary bridge.

---

## 3. Client design

### 3.1 `constants/subscription.ts`

- `PRO_PRODUCT_IDS = { annual: 'co.roundfit.app.pro.annual', monthly: 'co.roundfit.app.pro.monthly' }`
- `PRO_SUBSCRIPTION_GROUP_ID` (from ASC, needed for the eligibility check)
- `PAYWALL_ENABLED` stays as is
- Remove `ENTITLEMENT_ID`, `USE_TEST_STORE` (keep them commented with a pointer to this doc, for the return)

### 3.2 `lib/storekit.ts` (replaces `lib/purchases.ts`)

- `initStore()`: init connection once (iOS only, same rules as `configurePurchases`)
- Start the `Transaction.updates` **listener at launch**. Apple requires this: renewals,
Ask to Buy approvals, refunds and purchases made outside the app arrive here. Every
verified transaction gets **finished** after its entitlement has been recorded.
- `isStoreReady()` replaces `isPurchasesConfigured()`

### 3.3 `SubscriptionProvider` internals

| Today (RevenueCat) | StoreKit 2 |
|---|---|
| `Purchases.logIn(uid)` | No login. Pass `appAccountToken = <user UUID>` on every purchase |
| `getOfferings()` | `fetchProducts([annual, monthly], type: subs)` → own `Plan[]` |
| `customerInfo.entitlements.active[...]` | `currentEntitlements` filtered to `PRO_PRODUCT_IDS`, not revoked, `expirationDate > now` |
| `periodType === 'TRIAL'` | `offerType === introductory` on the active transaction (or renewal info) |
| `addCustomerInfoUpdateListener` | `Transaction.updates` → re-derive entitlement |
| `purchasePackage(pkg)` | `requestPurchase(productId, appAccountToken)` → verify → finish |
| `restorePurchases()` | `AppStore.sync()` then re-read `currentEntitlements` |
| `logOut()` on sign-out | Clear local state only. Entitlement belongs to the Apple ID, not to our user |

Keep the same state machine: `loading | premium | locked | disabled`, and the same
`offeringsUnavailable` / `offeringsError` release valve. That's what stops a user getting stuck
behind a paywall that can't sell anything, and it's the screen App Review will open.

**Account mismatch:** StoreKit entitlements follow the Apple ID on the device. If user A
subscribes, signs out, and user B signs in on the same phone, StoreKit says "premium" for B.
For the interim:

- Client: unlock if the device holds a verified entitlement (Apple's model, and the simplest
that passes review).
- Server: the `subscriptions` row is keyed by `appAccountToken` → user. B's API calls get 403
for server-gated Pro routes until B's own purchase or a sync records it.
Decide: accept this edge case for v1 (recommended), or also gate the client on the server status.

`appAccountToken` **= billing identity.** It must be a UUID. This is the moment to close
SUBSCRIPTION_PLAN §12.2: add `users.billing_uid` (immutable UUID) and use it as the token,
instead of the mutable auth uid. If that's too much for the deadline, use the Supabase auth
uid (already a UUID) and record it as tech debt.

### 3.4 `app/paywall.tsx`

- Replace the `PurchasesPackage` / `PACKAGE_TYPE` lookups with `plans.annual` / `plans.monthly`
from the context.
- Price strings: use StoreKit `displayPrice`. `pricePerMonthString` (annual ÷ 12) and the
"SAVE x%" badge are computed by us from the numeric `price` and formatted with
`Intl.NumberFormat` using the product's currency code.
- Trial badge: `isEligibleForIntroOffer(groupId)`. Show "7-day free trial" only when eligible
(Apple 3.1.2: the trial copy must be true for this user).
- Keep the PostHog events (`paywall_viewed`, `purchase_started/completed/failed`,
`restore_*`, `paywall_offerings_failed`) with the same names so funnels continue.
- The paywall already renders our own `RoundFitPaywall` component (not `RevenueCatUI`), so
the 3.1.2 items (price, period, auto-renew text, Restore, Terms + Privacy links) are all in
our code. Check each one by eye on device.

### 3.5 Subscription screen

- "Manage subscription": use the native `showManageSubscriptions` sheet if the library
exposes it, keep the URL as fallback.

### 3.6 Remove RevenueCat from the binary

- Uninstall `react-native-purchases` and `react-native-purchases-ui`, `pod install`.
- Remove `revenueCatIosKey` / `revenueCatTestStoreKey` from `app.config.js` `extra`. EAS env
vars can stay (unused).
- Grep for leftover `react-native-purchases` imports. TypeScript will catch most of them.

---

## 4. Backend design

### 4.1 Verify endpoint (needed for v1)

`POST /api/subscriptions/verify` (reuse `verifyPurchaseHandler`), body `{ signedTransaction }`.

- Verify the JWS with `@apple/app-store-server-library` (`SignedDataVerifier`, Apple root
certs, bundle `co.roundfit.app`, environment Sandbox **and** Production. App Review buys in
Sandbox against the production build, so a Production-only verifier would reject the reviewer.
Try Production, fall back to Sandbox.)
- Check `bundleId`, `productId ∈ PRO_PRODUCT_IDS`, `appAccountToken` matches the calling user.
- Upsert `subscriptions` (`user_id, plan, status: trial|active, trial_end, current_period_end, original_transaction_id, environment`). Add `original_transaction_id` + `environment` columns
(migration). `original_transaction_id` is also the key RevenueCat and Apple use later.

Client calls it after purchase, after restore, and on cold start / foreground when it holds an
entitlement (cheap self-heal, replaces RevenueCat's "live check" fallback).

### 4.2 `requirePremium`

- Remove the `getSubscriptionStatus` (RevenueCat) fallback. Read the row only, keep `isActive`.
- Keep `PREMIUM_GATE_ENABLED` as the kill switch. If the backend work slips, the v1 fallback
is `PREMIUM_GATE_ENABLED=false` on Railway: the client gates stay, the server doesn't
enforce. That's acceptable for a review build, but weak protection for real revenue.

### 4.3 App Store Server Notifications V2 (phase 2, can follow approval)

`POST /webhooks/appstore` (outside `/api`, same reason as the RevenueCat webhook), verify the
signed payload, update the row on `DID_RENEW`, `EXPIRED`, `DID_FAIL_TO_RENEW`, `REFUND`,
`REVOKE`. Without it, renewals and cancellations only reach the server when the app next
opens and calls verify. That's acceptable for launch, because `current_period_end` makes a
lapsed row fail closed.

Set the URL in ASC → App Information → App Store Server Notifications (Production + Sandbox).
**Only one URL per environment.** When RevenueCat comes back it wants that slot, so plan to
point ASC at RevenueCat and use RevenueCat's own webhook to the backend (as configured today).

---

## 5. Testing

1. **Simulator:** add a StoreKit Configuration file (`RoundFit.storekit`, synced from ASC) to the

   **RoundFit** scheme's Run action. It only affects Xcode runs, not archives, but double-check
    the scheme before archiving (the RoundFitWatch scheme already has an uncommitted change).
    Cover purchase, trial eligibility, renewal (accelerated time), expiry, refund, Ask to Buy.
2. **Unit tests** (`__tests__/`, ts-jest): pure function `entitlementFromTransactions()` (active,

   expired, revoked, trial, wrong product), price/savings formatting.
    Backend: verify handler with fixture JWS (wrong bundle, wrong token, sandbox vs prod).
3. **Device + Sandbox Apple Account** on a TestFlight build: purchase annual (trial), purchase

   monthly, restore on a fresh install, sign out / sign in as another user, kill app mid-purchase,
    airplane mode on paywall (offerings-unavailable path).
4. Both paywall entry points (onboarding pre-signup, Settings) and both sign-up routes.

---

## 6. App Store Connect checklist (still required, regardless of RevenueCat)

- [x] Paid Applications Agreement active (banking + tax), latest DPLA accepted by Account Holder
- [x] Delete the empty duplicate `monthly` subscription (`MISSING_METADATA`) in the RoundFit Pro group
- [ ] Both subscriptions complete: localization, price, review screenshot, review notes
- [ ] **Attach both subscriptions to the new app version** on the version page before submitting
- [ ] Review notes: "Subscriptions are offered on the paywall after onboarding and in
  ```
  Profile → Subscription. Use a Sandbox account; a 7-day free trial applies to annual."
  ```
- [ ] Territory: still US + CA only. Confirm that's intended
- [ ] (Phase 2) Server Notifications V2 URL

---

## 7. Release mechanics

- Native dependency change → **new binary** required. Bump with `npm run version:bump` (not by
hand, see the watch / Live Activity drift issue) and **bump the hand-maintained**
`runtimeVersion`, or an OTA update built for the old RevenueCat runtime could land on the
new binary.
- Work on a branch `storekit2-interim`. Before removing anything, **tag the last RevenueCat
commit** (`revenuecat-v1`) so the return is a revert/cherry-pick, not a rewrite.
- Update `SUBMISSION_CHECKLIST.md`: strike the RevenueCat-dashboard items (publish paywall draft,
dashboard personalisation, Test Store key) as not applicable for this submission.

---

## 8. Bringing RevenueCat back (after approval)

1. Restore `react-native-purchases` from the `revenuecat-v1` tag behind the same

   `SubscriptionValue` contract.
2. **Existing StoreKit 2 subscribers:** call `Purchases.syncPurchases()` once on first launch of

   the RevenueCat build (guard with a stored flag) so RevenueCat imports their transactions under
    `appUserID = billing uid`. Optionally a server-side bulk import via RevenueCat's
    transaction import using `original_transaction_id` from our table.
3. Point ASC Server Notifications at RevenueCat; retire `/webhooks/appstore` or keep it as a

   secondary. Restore the RevenueCat fallback in `requirePremium`.
4. Products, prices, trial and group are unchanged, so nobody's subscription moves.

---

## 9. Order of work and rough size

| # | Step | Size |
|---|---|---|
| 1 | Tag `revenuecat-v1`, branch, spike `expo-iap` against the §2 checklist | 0.5 day |
| 2 | `lib/storekit.ts` + provider rewrite + paywall rework + unit tests | 1.5 days |
| 3 | Backend verify endpoint + migration + `requirePremium` change, deploy | 1 day |
| 4 | StoreKit config file, simulator pass, TestFlight sandbox pass | 1 day |
| 5 | ASC checklist (§6), version bump, submit | 0.5 day |
| 6 | (After approval) Server Notifications V2 | 0.5 day |

**Shortest path if time is tight:** steps 1, 2, 4, 5 with `PREMIUM_GATE_ENABLED=false`, and
step 3 straight after approval.

## Open decisions

1. `expo-iap` vs `react-native-iap` (recommended: `expo-iap`, after the spike)
2. `billing_uid` now or later as the `appAccountToken` (recommended: now, it's small and the

   return to RevenueCat depends on a stable id)
3. Server enforcement for v1: verify endpoint (recommended) vs `PREMIUM_GATE_ENABLED=false`
4. Shared-device edge case (§3.3): accept for v1 (recommended) or gate client on server status
