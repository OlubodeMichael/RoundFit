# StoreKit 2 Interim Plan (RevenueCat paused)

**Goal:** get through App Review by selling the two existing subscriptions straight through StoreKit 2, with no RevenueCat in the binary. Bring RevenueCat back after approval without moving the paywall, the Pro gates or the product IDs.

**App:** committed `9bec0e9`, merged into `main` (not pushed yet). RevenueCat snapshot tag: `revenuecat-v1`.

**Backend:** StoreKit work committed as `cc7faba` and pushed to `origin/main`. Railway deploy not yet confirmed.

**Last updated:** 2026-11-19

---

## Where things stand

| Area | Status |
|---|---|
| Frontend code | ✅ Done, tested, runs in the simulator. Committed `9bec0e9`, merged into `main`. |
| Prices in simulator | ✅ Confirmed (Xcode ⌘R with `RoundFit.storekit`) |
| Backend code | ✅ Committed `cc7faba`, pushed |
| Supabase migration | ✅ Applied |
| Railway | ⏳ Set `APPLE_APP_APPLE_ID`, confirm deploy |
| App Store Connect | ⏳ Review notes, attach IAPs, submit build 25 |
| Device / TestFlight testing | ⏳ Not started |

---

## How Apple serves the prices (read this first)

- **Sandbox** (your iPhone with a Sandbox account, TestFlight, App Review) serves subscriptions that are `READY_TO_SUBMIT`, as long as the Paid Apps agreement is active. No submission needed to test.
- **App Review** needs both subscriptions **attached to the app version** you submit.
- **Simulator** only shows prices when the app is launched **from Xcode (⌘R)**, which attaches the local `RoundFit.storekit` file. Launched from Cursor (`npx expo run:ios`), StoreKit asks Apple's servers and gets nothing back, so the paywall shows "Plans are unavailable (code PRODUCTS_EMPTY)". That is the expected fallback, not a bug.
- Subscriptions are on sale in **US + CA only**, so a Sandbox tester must be in one of those countries.

---

## 1. Completed

### Setup
- [x] Committed the open onboarding work, tagged `revenuecat-v1`, pushed, created branch `storekit2-interim`
- [x] Installed `expo-iap@5.0.1`, pinned exact. 5.1.0 and later target Expo 57; this app is Expo 54 (`expo-modules-core` 3.0.29).
- [x] `"expo-iap"` added to `plugins` in `app.config.js`

### Frontend
- [x] Paywall prices, per-month line ($7.49), SAVE 50% badge and trial line from StoreKit (`lib/storekit.ts`, `hooks/use-pro-plans.ts`, `utils/storekit-pricing.ts`)
- [x] `context/subscription-context.tsx` rewritten on `expo-iap`; same `SubscriptionValue` states, so the 13 Pro screens, `useProAccess`, `useIsPremium` and the router gate did not change
- [x] Transaction listener from launch (renewals, refunds, Ask to Buy, other-device purchases); transactions finished only after the entitlement is re-read
- [x] Purchase with `appAccountToken = user.id` when signed in, none on the pre-signup paywall; cancel and Ask to Buy resolve quietly
- [x] Entitlement logic in `utils/storekit-entitlement.ts` (pure, tested)
- [x] Restore, expiry re-check (foreground + timer), server sync to `POST /subscriptions/verify` after purchase, restore, sign-in, launch and foreground
- [x] Profile → Subscription opens Apple's manage-subscriptions sheet (URL fallback)
- [x] RevenueCat removed: both packages, `lib/purchases.ts`, `configurePurchases()`, `ENTITLEMENT_ID`, `USE_TEST_STORE`, config keys
- [x] `app/new-paywall.tsx` preview uses the shared pricing helpers
- [x] No new frontend env vars needed (StoreKit has no keys). `REVENUECAT_*` env vars left in `.env` / EAS, unused.

### iOS project
- [x] `pod install`: RevenueCat pods out, `ExpoIap 5.0.1` + `openiap 3.0.1` in
- [x] `ios/RoundFit.storekit` (annual $89.99 + 1-week trial, monthly $14.99, USA) added to the project with no target and set on the RoundFit scheme's Run action; confirmed in Xcode. Xcode stores the path as `../RoundFit.storekit`.
- [x] Fixed launch crash `Library not loaded: @rpath/React.framework/React`: the local `Pods/React-Core-prebuilt` had lost its device binary (since Oct 29), which made `pod install` drop the embed step. Reinstalled that pod; embed step restored.
- [x] Simulator build succeeded (`npx expo run:ios`, 0 errors) and the app runs
- [x] Prices confirmed on the paywall in the simulator via Xcode ⌘R

### Backend (`cc7faba`, pushed)
- [x] `POST /api/subscriptions/verify` verifies StoreKit signed transactions with `@apple/app-store-server-library@3.1.0` and Apple Root CA G2/G3 (`certs/apple/`); Production first, Sandbox fallback (App Review is Sandbox)
- [x] Ownership: token must name the caller; token-less (pre-signup) purchases bind to the first account; a second account gets 409
- [x] RevenueCat fallbacks only run with `REVENUECAT_ENABLED=true` (default off)
- [x] Migration `subscriptions_storekit.sql` written **and applied** in Supabase
- [x] Fixed stale `revenuecatResolve` test (failing since `e6b321b`)
- [x] Committed separately from the unrelated backend work, no Claude attribution

### Release prep
- [x] Build **25** via `npm run version:bump` (version stays 1.0.0)
- [x] `runtimeVersion` → `"1.0.0-storekit2"` so no old OTA reaches build 25
- [x] `SUBMISSION_CHECKLIST.md` note marks RevenueCat items not applicable

### App Store Connect
- [x] Paid Applications Agreement active, DPLA accepted
- [x] Empty duplicate `monthly` subscription deleted
- [x] Both subscriptions `READY_TO_SUBMIT`: annual US $89.99 / CA $119.99 with 1-week trial, monthly US $14.99 / CA $19.99

### Verification
- [x] App: `tsc` clean on every touched file (33 pre-existing errors in untouched files); 26 suites, 240 tests passing
- [x] Backend: `tsc` 0 errors; StoreKit-only commit verified in isolation, 71 tests passing

---

## 2. Frontend (to do)

- [x] Committed as `9bec0e9` on `storekit2-interim` (26 files, one commit with the native bump) and fast-forwarded into `main` 2026-11-19. No Claude attribution.
- [ ] Push `main` to `origin` (not pushed yet)

---

## 3. Backend (to do)

- [ ] **Railway:** add `APPLE_APP_APPLE_ID = 6799198035`. Without it only Sandbox purchases verify (fine for review, not for paying customers).
- [ ] **Railway:** leave `REVENUECAT_ENABLED` **unset** (only `true` turns RevenueCat back on)
- [ ] **Railway:** confirm the deploy of `cc7faba` succeeded; check logs do not say `APPLE_APP_APPLE_ID is not set`
- [ ] Check `certs/apple/*.cer` reach the server (start is `ts-node src/index.ts`; the verifier reads `../../certs/apple` from `src/services`)

### Not part of this work, do not deploy yet
The other 25 staged backend files (security hardening, calorie formula, editor/tooling files) stay **uncommitted**. Before they ship they need:
- `reserve_ai_call` database function (AI quotas) and `password_reset_challenges` table: no migrations in the repo for either
- `PASSWORD_RESET_SECRET` env var
- `recompute_calorie_budget_cited_formula.sql` run in its documented preview-then-commit steps (it changes stored calorie budgets)
- Decide whether `eval-results.json` and `.cursor/`, `.gemini/`, `.vscode/mcp.json`, `.agents/` belong in git

### Known caveat
`subscriptions.user_id` references `users(id)` but is written with the auth uid (as the RevenueCat path already did). Works only where `users.id` equals the auth uid. Check older accounts.

---

## 4. App Store Connect and release (to do)

- [ ] **Annual review note** is out of date (says reviewer signs in first; the paywall is before sign-up). Use: "Subscriptions are offered on the paywall after onboarding and in Profile → Subscription. Use a Sandbox account; a 7-day free trial applies to annual."
- [ ] Add a review note to the **monthly** subscription (currently empty)
- [ ] Confirm US + CA only is intended
- [ ] App Store Server Notifications: leave as is (keep a RevenueCat URL if one is there)
- [ ] Build and upload build 25 (`npm run eas:release:ios` bumps again; use a plain EAS build if 25 should be kept)
- [ ] **Attach both subscriptions to the 1.0.0 version**, then submit

---

## 5. Testing (to do)

### Simulator (Xcode ⌘R, uses `RoundFit.storekit`)
- [x] Prices and trial line render
- [ ] Purchase annual (trial) and monthly
- [ ] Renewal (accelerated time), expiry, refund, Ask to Buy, cancel mid-purchase
- [ ] Restore
- Note: local StoreKit-file purchases are signed by Xcode, not Apple, so the backend rejects them (400). Expected.

### Real iPhone + Sandbox account
Setup: App Store Connect → Users and Access → Sandbox → Test Accounts (country **US or CA**, unused email). On the iPhone: Developer Mode on, `npx expo run:ios --device`, then Settings → Developer → Sandbox Apple Account.
- [ ] Both paywall entry points: onboarding (pre-signup) and Settings
- [ ] Both sign-up routes; after a pre-signup purchase, sign up and confirm Pro API calls work
- [ ] Fresh install → restore
- [ ] Sign out, sign in as another user (shared-device case)
- [ ] Kill the app mid-purchase
- [ ] Airplane mode on the paywall (unavailable path, Try again)

---

## 6. Decisions

1. **`appAccountToken`:** profile id (`user.id`) for now; server accepts it or the auth uid. `billing_uid` (SUBSCRIPTION_PLAN §12.2) stays open as tech debt.
2. **Library:** `expo-iap@5.0.1`.
3. **Server enforcement:** the verify endpoint. `PREMIUM_GATE_ENABLED=false` is the emergency switch.
4. **Shared device:** user B on user A's phone shows Pro on the client; the server returns 409 for B. Accepted for v1.
5. **Env:** backend needs only `APPLE_APP_APPLE_ID`; `REVENUECAT_ENABLED` stays unset; frontend needs nothing new.
6. **Git:** no Claude co-author or attribution lines in commits.

---

## 7. After approval: bringing RevenueCat back

- [ ] App Store Server Notifications V2: `POST /webhooks/appstore` for renewals, expiry, refunds. Until then the server learns about them only when the app opens (lapsed rows fail closed). ASC allows one URL per environment, and RevenueCat will want it.
- [ ] Restore `react-native-purchases` from the `revenuecat-v1` tag behind the same `SubscriptionValue` contract
- [ ] StoreKit-era subscribers: call `Purchases.syncPurchases()` once on first launch of the RevenueCat build (guarded by a stored flag)
- [ ] Point ASC Server Notifications at RevenueCat
- [ ] Set `REVENUECAT_ENABLED=true`; route `/verify` back to `verifyPurchaseHandler`
- Products, prices, trial and group are unchanged, so nobody's subscription moves.

---

## 8. Reference

### Files (app)

| File | Change |
|---|---|
| `lib/storekit.ts` | New. Connection, product fetch, trial eligibility |
| `hooks/use-pro-plans.ts` | New. Plans state, used inside the provider |
| `utils/storekit-pricing.ts` | New. Per-month price, savings badge |
| `utils/storekit-entitlement.ts` | New. Entitlement from transactions |
| `context/subscription-context.tsx` | Rewritten on `expo-iap` |
| `app/paywall.tsx` | StoreKit prices and purchase |
| `app/new-paywall.tsx` | Shared pricing helpers |
| `app/(tabs)/profile/subscription.tsx` | Native manage sheet |
| `app/_layout.tsx` | `configurePurchases()` removed |
| `constants/subscription.ts` | `PRO_PRODUCT_IDS` added, RevenueCat constants removed |
| `app.config.js` | Plugin added, RC keys removed, `runtimeVersion`, build 25 |
| `lib/purchases.ts` | Deleted |
| `ios/RoundFit.storekit` | New, local testing only |
| `ios/Podfile.lock`, Info.plists, `project.pbxproj`, `RoundFit.xcscheme` | Pods, build 25, StoreKit file |

### Files (backend, `cc7faba`)

`package.json`, `pnpm-lock.yaml`, `certs/apple/*`, `src/controllers/appstore.controller.ts`, `src/controllers/subscriptions.controller.ts`, `src/middleware/requirePremium.ts`, `src/routes/subscriptions.ts`, `src/services/appStoreTransaction.ts`, `src/services/appStoreVerifier.ts`, `src/services/__tests__/appStoreTransaction.test.ts`, `src/services/__tests__/revenuecatResolve.test.ts`, `supabase/migrations/subscriptions_storekit.sql`

### RevenueCat → StoreKit 2 mapping

| RevenueCat | StoreKit 2 (`expo-iap`) |
|---|---|
| `Purchases.configure` | `initConnection()` via `connectStore()` |
| `Purchases.logIn(uid)` | No login; `appAccountToken` on purchase |
| `getOfferings()` | `fetchProducts({ skus, type: 'subs' })` → `ProPlan` |
| `checkTrialOrIntroductoryPriceEligibility` | `isEligibleForIntroOfferIOS(groupId)` |
| `customerInfo.entitlements.active[...]` | `getAvailablePurchases` → `entitlementFromTransactions` |
| `addCustomerInfoUpdateListener` | `purchaseUpdatedListener` |
| `purchasePackage(pkg)` | `requestPurchase(...)` → listener → `finishTransaction` |
| `restorePurchases()` | `restorePurchases()` + re-read |
| RevenueCat webhook → backend | App → `POST /api/subscriptions/verify` (signed transaction) |
| Manage URL | `showManageSubscriptionsIOS()` |
