/**
 * Subscription / hard-paywall configuration.
 *
 * See `SUBSCRIPTION_PLAN.md` and, while RevenueCat is paused, `STOREKIT2_PLAN.md`.
 * StoreKit 2 on the device is the source of truth for entitlement; the server
 * learns it through `POST /api/subscriptions/verify`.
 */

/*
 * RevenueCat constants (`ENTITLEMENT_ID = "Roundfit Pro"`, `USE_TEST_STORE`) were
 * removed while RevenueCat is paused. Restore them from the `revenuecat-v1` tag;
 * see STOREKIT2_PLAN.md §7. The entitlement key is case-sensitive: capital R,
 * lowercase f, one space.
 */

/**
 * Master switch for the whole paid tier.
 *
 * ON. RoundFit gates **individual Pro surfaces**, not the app. There is no hard
 * launch gate: everyone can log food, workouts, sleep and water, see today's
 * numbers, and keep a streak. Pro buys the AI and analysis layer on top.
 *
 * Pro surfaces, each asking `useProAccess()` and rendering `ProLock` when locked:
 *  - AI daily insight, AI weekly insight (`app/(tabs)/insights/*`)
 *  - Progress detail: recovery, stress, weight trends (`app/(tabs)/progress/*`)
 *  - Food AI photo, barcode scan, food search (`app/(tabs)/log/food/*`)
 *  - LLM coaching phrasing (`hooks/use-daily-coaching.ts`, silent downgrade to
 *    the deterministic template rather than a lock)
 *
 * The backend enforces the same set through `requirePremium`, so a modified
 * client gains nothing but a 403. See SUBSCRIPTION_PLAN.md §3.
 *
 * Setting this to `false` opens every surface to everyone, which is the fastest
 * way to neutralise the paid tier without unpicking call sites.
 *
 * Requires both subscriptions to be attached to a submitted app version (Apple
 * does not serve a first subscription before that) and the hosted legal pages.
 */
export const PAYWALL_ENABLED = true;

/**
 * App Store product identifiers for the two Pro plans, read directly through
 * StoreKit 2 while RevenueCat is paused. See STOREKIT2_PLAN.md. These are the same
 * products RevenueCat sells, so nothing moves when it comes back.
 */
export const PRO_PRODUCT_IDS = {
  annual: "co.roundfit.app.pro.annual",
  monthly: "co.roundfit.app.pro.monthly",
} as const;

/** Source key of a `paywall_viewed` / analytics event, per SUBSCRIPTION_PLAN §9. */
export type PaywallSource = "onboarding" | "settings" | "trial_expired";
