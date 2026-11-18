/**
 * Subscription / entitlement state — the client's view of RevenueCat.
 *
 * See `SUBSCRIPTION_PLAN.md` §5. RevenueCat is the source of truth; this provider
 * mirrors `customerInfo.entitlements.active[ENTITLEMENT_ID]` into React state and
 * exposes it to (a) `useIsPremium()` — every existing feature gate — and (b) the
 * hard-paywall router gate in `app/_layout.tsx`.
 *
 * Mount rules: INSIDE `AuthProvider` (needs the auth uid to `logIn`) and ABOVE
 * `InsightsProvider` / `BurnCoachProvider` (they consume `useIsPremium`).
 *
 * The trial is not a special path: during a 7-day free trial the entitlement is
 * active with `periodType === 'TRIAL'`, so `isPremium` is already `true`.
 */
import { configurePurchases, isPurchasesConfigured } from "@/lib/purchases";
import { ENTITLEMENT_ID } from "@/constants/subscription";
import { hasActiveUserSession, useAuth } from "@/context/auth-context";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus, Platform } from "react-native";
import Purchases, {
  type CustomerInfo,
  type PurchasesOfferings,
  type PurchasesPackage,
} from "react-native-purchases";

/**
 * `loading`  — configured, awaiting the first `customerInfo`.
 * `premium`  — entitlement active (paying OR trialling).
 * `locked`   — configured, no active entitlement.
 * `disabled` — SDK not configured (non-iOS, or no key yet). Never gates.
 */
export type SubscriptionStatus = "loading" | "premium" | "locked" | "disabled";

export interface SubscriptionValue {
  status: SubscriptionStatus;
  isPremium: boolean;
  /** Active entitlement is in its free-trial period. */
  isTrial: boolean;
  /** ISO date the current entitlement (trial or paid) ends, if known. */
  currentPeriodEnd: string | null;
  /** Whole days left until `currentPeriodEnd` (>= 0), or null. */
  daysLeft: number | null;
  offerings: PurchasesOfferings | null;
  /**
   * True once the offerings fetch has settled and produced no sellable package.
   *
   * This is the "the paywall has nothing to sell" signal, and it is deliberately
   * distinct from `status === "loading"`. `loadOfferings()` swallows its error,
   * so a hard `getOfferings()` failure and a still-in-flight fetch both leave
   * `offerings` null; only `ready` tells them apart.
   *
   * The hard paywall gate in `app/_layout.tsx` must not trap a user behind a
   * paywall in this state: there would be no purchase to make and no way into
   * the app. See SUBMISSION_CHECKLIST.md, "Harden the paywall against a failed
   * offerings load".
   */
  offeringsUnavailable: boolean;
  /**
   * Why the last offerings fetch produced nothing, for the paywall to show and
   * report. Null when the last fetch succeeded or has not run.
   */
  offeringsError: OfferingsError | null;
  /** Re-fetch offerings (paywall mount, Try again, return to foreground). */
  reloadOfferings: () => Promise<void>;
  /** Buy a package. Resolves true when the entitlement is active afterwards. */
  purchase: (pkg: PurchasesPackage) => Promise<boolean>;
  /** Restore prior purchases (required on the hard paywall by Apple). */
  restore: () => Promise<boolean>;
  /** Force a fresh `customerInfo` read from RevenueCat. */
  refresh: () => Promise<void>;
}

export interface OfferingsError {
  /** RevenueCat error code, e.g. "23" (CONFIGURATION_ERROR) or "PRODUCTS_EMPTY". */
  code: string;
  message: string;
  /** Underlying StoreKit / backend message, when the SDK provides one. */
  underlying: string | null;
  /** App Store country of the account on this device, e.g. "USA". */
  storefront: string | null;
}

async function currentStorefront(): Promise<string | null> {
  try {
    return (await Purchases.getStorefront())?.countryCode ?? null;
  } catch {
    return null;
  }
}

function describeOfferingsError(err: unknown): Omit<OfferingsError, "storefront"> {
  const e = (err ?? {}) as {
    code?: unknown;
    message?: unknown;
    underlyingErrorMessage?: unknown;
    readableErrorCode?: unknown;
  };
  return {
    code: String(e.readableErrorCode ?? e.code ?? "UNKNOWN"),
    message: typeof e.message === "string" ? e.message : String(err),
    underlying: typeof e.underlyingErrorMessage === "string" ? e.underlyingErrorMessage : null,
  };
}

const SubscriptionContext = createContext<SubscriptionValue | null>(null);

function entitlementFrom(info: CustomerInfo | null) {
  return info?.entitlements.active[ENTITLEMENT_ID] ?? null;
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { status: authStatus, user } = useAuth();

  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [offerings, setOfferings] = useState<PurchasesOfferings | null>(null);
  const [ready, setReady] = useState(false);
  const [offeringsError, setOfferingsError] = useState<OfferingsError | null>(null);
  const configuredRef = useRef(false);
  const offeringsRef = useRef<PurchasesOfferings | null>(null);
  offeringsRef.current = offerings;
  const loggedInUidRef = useRef<string | null>(null);

  // Configure once on mount. No-ops on non-iOS / missing key.
  useEffect(() => {
    configuredRef.current = configurePurchases();
  }, []);

  const loadOfferings = useCallback(async () => {
    if (!isPurchasesConfigured()) return;
    try {
      const result = await Purchases.getOfferings();
      setOfferings(result);
      if ((result.current?.availablePackages?.length ?? 0) > 0) {
        setOfferingsError(null);
      } else {
        setOfferingsError({
          code: "PRODUCTS_EMPTY",
          message: result.current
            ? "The current offering has no packages this device can buy."
            : "No current offering was returned.",
          underlying: null,
          storefront: await currentStorefront(),
        });
      }
    } catch (err) {
      // Kept in release builds on purpose: without it a TestFlight or App
      // Review failure is invisible. The paywall shows and reports it.
      console.warn("[subscription] getOfferings failed:", err);
      setOfferingsError({ ...describeOfferingsError(err), storefront: await currentStorefront() });
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!isPurchasesConfigured()) return;
    try {
      setCustomerInfo(await Purchases.getCustomerInfo());
    } catch (err) {
      if (__DEV__) console.warn("[subscription] getCustomerInfo failed:", err);
    }
  }, []);

  // Live updates — flips the app to locked the instant a trial expires mid-session.
  useEffect(() => {
    if (!configuredRef.current) return;
    const listener = (info: CustomerInfo) => setCustomerInfo(info);
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, []);

  // Identity: RevenueCat app_user_id follows the signed-in user.
  // NOTE: uses the auth uid today. SUBSCRIPTION_PLAN §12.2 requires switching to
  // an immutable `users.billing_uid` before launch so the billing identity never
  // moves when a profile migrates across auth providers.
  useEffect(() => {
    if (!configuredRef.current) {
      setReady(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        if (hasActiveUserSession(authStatus, user)) {
          if (loggedInUidRef.current !== user.id) {
            const { customerInfo: info } = await Purchases.logIn(user.id);
            loggedInUidRef.current = user.id;
            if (!cancelled) setCustomerInfo(info);
          }
          await loadOfferings();
        } else if (authStatus === "unauthenticated") {
          if (loggedInUidRef.current !== null) {
            await Purchases.logOut();
            loggedInUidRef.current = null;
          }
          if (!cancelled) setCustomerInfo(null);
        }
      } catch (err) {
        if (__DEV__) console.warn("[subscription] identity sync failed:", err);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authStatus, user, loadOfferings]);

  // Catch expiry that happened while backgrounded.
  useEffect(() => {
    if (!configuredRef.current) return;
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next !== "active") return;
      void refresh();
      // A fetch that failed earlier (store outage, agreement not yet active,
      // no network) is never retried otherwise, so retry it here.
      if (!offeringsRef.current?.current?.availablePackages?.length) void loadOfferings();
    });
    return () => sub.remove();
  }, [refresh, loadOfferings]);

  const purchase = useCallback(
    async (pkg: PurchasesPackage): Promise<boolean> => {
      const { customerInfo: info } = await Purchases.purchasePackage(pkg);
      setCustomerInfo(info);
      return !!entitlementFrom(info);
    },
    [],
  );

  const restore = useCallback(async (): Promise<boolean> => {
    const info = await Purchases.restorePurchases();
    setCustomerInfo(info);
    return !!entitlementFrom(info);
  }, []);

  const entitlement = entitlementFrom(customerInfo);
  const configured = configuredRef.current || isPurchasesConfigured();

  let status: SubscriptionStatus;
  if (!configured || Platform.OS !== "ios") status = "disabled";
  else if (!ready) status = "loading";
  else if (entitlement) status = "premium";
  else status = "locked";

  const currentPeriodEnd = entitlement?.expirationDate ?? null;

  // `status` is "loading" until `ready`, so reaching here with no packages means
  // the fetch settled empty rather than being mid-flight.
  const offeringsUnavailable =
    status !== "disabled" &&
    status !== "loading" &&
    (offerings?.current?.availablePackages?.length ?? 0) === 0;

  const value: SubscriptionValue = {
    status,
    isPremium: status === "premium",
    isTrial: entitlement?.periodType === "TRIAL",
    currentPeriodEnd,
    daysLeft: daysUntil(currentPeriodEnd),
    offerings,
    offeringsUnavailable,
    offeringsError,
    reloadOfferings: loadOfferings,
    purchase,
    restore,
    refresh,
  };

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

/** Throws if used outside the provider. */
export function useSubscription(): SubscriptionValue {
  const ctx = useContext(SubscriptionContext);
  if (!ctx) throw new Error("useSubscription must be used inside <SubscriptionProvider>");
  return ctx;
}

/** Non-throwing variant for code that may render outside the provider. */
export function useSubscriptionOptional(): SubscriptionValue | null {
  return useContext(SubscriptionContext);
}
