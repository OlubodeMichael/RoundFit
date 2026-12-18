/**
 * Subscription / entitlement state: the client's view of StoreKit 2.
 *
 * Interim while RevenueCat is paused (STOREKIT2_PLAN.md §2.3). The value shape is
 * kept close to the RevenueCat version so `useIsPremium()`, `useProAccess()` and the
 * router gate in `app/_layout.tsx` did not change; only `offerings` / `purchase(pkg)`
 * became `plans` / `purchase(plan)`, and only `app/paywall.tsx` uses those.
 *
 * Where the truth lives:
 *  - **Entitlement** comes from StoreKit on the device (`getAvailablePurchases`, the
 *    current entitlements). It follows the Apple ID, not our user.
 *  - **The server** learns about it through `POST /api/subscriptions/verify`, which
 *    checks Apple's signature. Sent after every purchase / restore and on launch and
 *    foreground while entitled, so a missed call heals itself.
 *
 * Mount rules: INSIDE `AuthProvider` (needs the auth uid for `appAccountToken`) and
 * ABOVE `InsightsProvider` / `BurnCoachProvider` (they consume `useIsPremium`).
 *
 * The trial is not a special path: during the 7-day free trial the subscription is
 * active, so `isPremium` is already `true`; `isTrial` only changes copy.
 */
import {
  ErrorCode,
  finishTransaction,
  getAvailablePurchases,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  restorePurchases,
  type Purchase,
  type PurchaseIOS,
} from "expo-iap";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus, Platform } from "react-native";

import { PRO_PRODUCT_IDS } from "@/constants/subscription";
import { hasActiveUserSession, useAuth } from "@/context/auth-context";
import { useProPlans, type ProPlansError, type ProPlansStatus } from "@/hooks/use-pro-plans";
import { connectStore, type ProPlan, type ProPlans } from "@/lib/storekit";
import { apiFetch } from "@/utils/api";
import { refreshFreeUses, resetFreeUses } from "@/utils/free-uses";
import {
  daysUntil,
  entitlementFromTransactions,
  type Entitlement,
  type EntitlementTransaction,
} from "@/utils/storekit-entitlement";

/**
 * `loading`  connecting, awaiting the first entitlement read.
 * `premium`  entitlement active (paying OR trialling).
 * `locked`   connected, no active entitlement.
 * `disabled` StoreKit unavailable (non-iOS, or the connection failed). Never gates.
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
  /** The two Pro plans, priced live by the App Store. */
  plans: ProPlans;
  plansStatus: ProPlansStatus;
  /** This Apple Account can still take the annual plan's free trial. */
  annualTrialEligible: boolean;
  /**
   * True once the plans fetch has settled and produced nothing to sell.
   *
   * The hard paywall gate in `app/_layout.tsx` and `useProAccess` must not trap a
   * user behind a paywall in this state: there would be no purchase to make and no
   * way into the app.
   */
  offeringsUnavailable: boolean;
  /** Why the last plans fetch produced nothing, for the paywall to show and report. */
  offeringsError: OfferingsError | null;
  /** Re-fetch plans (paywall Try again). Foreground retries happen automatically. */
  reloadOfferings: () => Promise<void>;
  /**
   * Buy a plan. Resolves true when the entitlement is active afterwards, false when
   * the user cancelled. Rejects on a store error.
   */
  purchase: (plan: ProPlan) => Promise<boolean>;
  /** Restore prior purchases (required on the hard paywall by Apple). */
  restore: () => Promise<boolean>;
  /** Re-read the entitlement from StoreKit. */
  refresh: () => Promise<void>;
}

/** Why the plans fetch produced nothing, including what the store reported. */
export type OfferingsError = ProPlansError;

const PRO_IDS: readonly string[] = Object.values(PRO_PRODUCT_IDS);

/** A purchase this provider started and is waiting on the listener to finish. */
interface PendingPurchase {
  productId: string;
  resolve: (entitled: boolean) => void;
  reject: (err: Error) => void;
}

function toEntitlementTransaction(p: Purchase): EntitlementTransaction | null {
  if (Platform.OS !== "ios") return null;
  const ios = p as PurchaseIOS;
  return {
    productId: ios.productId,
    transactionId: ios.transactionId ?? ios.id,
    expirationDate: ios.expirationDateIOS ?? null,
    revocationDate: ios.revocationDateIOS ?? null,
    offerType: ios.offerIOS?.type ?? null,
    offerPaymentMode: ios.offerIOS?.paymentMode ?? null,
    signedTransaction: ios.purchaseToken ?? null,
    originalTransactionId: ios.originalTransactionIdentifierIOS ?? null,
    environment: ios.environmentIOS ?? null,
  };
}

function isProPurchase(p: Purchase): boolean {
  return PRO_IDS.includes(p.productId);
}

/**
 * Tell the backend about the entitlement so server-gated Pro routes open. Best
 * effort: a failure here never blocks the user, the next launch/foreground retries.
 */
async function syncWithServer(signedTransaction: string | null): Promise<void> {
  if (!signedTransaction) return;
  try {
    const res = await apiFetch("/subscriptions/verify", {
      method: "POST",
      body: JSON.stringify({ signedTransaction }),
    });
    if (!res.ok) console.warn("[subscription] server verify failed:", res.status, res.body?.error);
  } catch (err) {
    console.warn("[subscription] server verify failed:", err);
  }
}

const SubscriptionContext = createContext<SubscriptionValue | null>(null);

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { status: authStatus, user } = useAuth();
  const proPlans = useProPlans();

  const [connected, setConnected] = useState<boolean | null>(
    Platform.OS === "ios" ? null : false,
  );
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);
  const [ready, setReady] = useState(false);

  const pendingRef = useRef<PendingPurchase | null>(null);
  const signedIn = hasActiveUserSession(authStatus, user);
  const signedInRef = useRef(signedIn);
  signedInRef.current = signedIn;
  // Last signed transaction sent to the server, so foreground syncs are not repeated.
  const lastSyncedRef = useRef<string | null>(null);

  const sync = useCallback(async (ent: Entitlement | null, force = false) => {
    if (!ent?.signedTransaction || !signedInRef.current) return;
    if (!force && lastSyncedRef.current === ent.signedTransaction) return;
    lastSyncedRef.current = ent.signedTransaction;
    await syncWithServer(ent.signedTransaction);
  }, []);

  /** Re-read current entitlements from StoreKit. Returns the active one, or null. */
  const readEntitlement = useCallback(async (): Promise<Entitlement | null> => {
    const purchases = await getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
    const txns = (purchases ?? [])
      .map(toEntitlementTransaction)
      .filter((t): t is EntitlementTransaction => t !== null);
    const ent = entitlementFromTransactions(txns, PRO_IDS);
    setEntitlement(ent);
    return ent;
  }, []);

  const refresh = useCallback(async () => {
    if (!connected) return;
    try {
      const ent = await readEntitlement();
      void sync(ent);
    } catch (err) {
      if (__DEV__) console.warn("[subscription] reading entitlements failed:", err);
    }
  }, [connected, readEntitlement, sync]);

  // Connect once, then read the entitlement.
  useEffect(() => {
    if (Platform.OS !== "ios") {
      setReady(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const ok = await connectStore();
        if (cancelled) return;
        setConnected(ok);
        if (ok) await readEntitlement();
      } catch (err) {
        console.warn("[subscription] StoreKit connection failed:", err);
        if (!cancelled) setConnected(false);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [readEntitlement]);

  // Transaction.updates. Every verified Pro transaction lands here: our own
  // purchases, renewals, Ask to Buy approvals, refunds, offer-code redemptions and
  // purchases made on another device. Apple requires this to run from launch, and
  // a transaction is only finished after its entitlement has been recorded.
  useEffect(() => {
    if (!connected) return;
    const updated = purchaseUpdatedListener((purchase) => {
      void (async () => {
        if (!isProPurchase(purchase)) return;
        const pending = pendingRef.current;
        try {
          if (purchase.purchaseState === "pending") {
            // Ask to Buy / deferred: nothing is granted yet. Release the paywall; the
            // approved transaction arrives through this listener later.
            if (pending && pending.productId === purchase.productId) {
              pendingRef.current = null;
              pending.resolve(false);
            }
            return;
          }
          const ent = await readEntitlement();
          await finishTransaction({ purchase, isConsumable: false });
          void sync(ent, true);
          if (pending && pending.productId === purchase.productId) {
            pendingRef.current = null;
            pending.resolve(!!ent);
          }
        } catch (err) {
          if (pending && pending.productId === purchase.productId) {
            pendingRef.current = null;
            pending.reject(err instanceof Error ? err : new Error(String(err)));
          }
        }
      })();
    });
    const failed = purchaseErrorListener((error) => {
      const pending = pendingRef.current;
      if (!pending) return;
      if (error.productId && error.productId !== pending.productId) return;
      pendingRef.current = null;
      if (error.code === ErrorCode.UserCancelled) pending.resolve(false);
      else pending.reject(Object.assign(new Error(error.message), { code: error.code }));
    });
    return () => {
      updated.remove();
      failed.remove();
    };
  }, [connected, readEntitlement, sync]);

  // A new sign-in sends the current entitlement to the server for that account.
  useEffect(() => {
    if (!signedIn) {
      lastSyncedRef.current = null;
      return;
    }
    void sync(entitlement);
  }, [signedIn, user?.id, entitlement, sync]);

  // Free Pro uses (utils/free-uses): read for each signed-in account, re-read on
  // foreground, forgotten on sign-out so the next account starts clean.
  useEffect(() => {
    resetFreeUses();
    if (!signedIn) return;
    void refreshFreeUses();
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next === "active") void refreshFreeUses();
    });
    return () => sub.remove();
  }, [signedIn, user?.id]);

  // Catch expiry, refunds and renewals that happened while backgrounded.
  useEffect(() => {
    if (!connected) return;
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next === "active") void refresh();
    });
    return () => sub.remove();
  }, [connected, refresh]);

  // StoreKit drops an expired entitlement only when asked; re-check at the moment
  // the current one ends so a trial expiring mid-session locks without a relaunch.
  useEffect(() => {
    if (!entitlement) return;
    const ms = entitlement.expiresAt - Date.now();
    if (ms <= 0 || ms > 2 ** 31 - 1) return;
    const timer = setTimeout(() => void refresh(), ms + 1000);
    return () => clearTimeout(timer);
  }, [entitlement, refresh]);

  const purchase = useCallback(
    async (plan: ProPlan): Promise<boolean> => {
      if (!connected) throw new Error("The App Store is not available right now.");
      if (pendingRef.current) throw new Error("A purchase is already in progress.");

      const result = new Promise<boolean>((resolve, reject) => {
        pendingRef.current = { productId: plan.productId, resolve, reject };
      });

      try {
        await requestPurchase({
          type: "subs",
          request: {
            apple: {
              sku: plan.productId,
              // Ties the transaction to this account on Apple's side and lets the
              // server check that the caller owns it. Must be a UUID: the profile id
              // is one. Null on the onboarding paywall, which comes before sign-up;
              // the server then binds the purchase to the first account that sends
              // it. SUBSCRIPTION_PLAN §12.2 (billing_uid) is still open.
              appAccountToken: signedInRef.current ? user?.id ?? null : null,
            },
          },
        });
      } catch (err) {
        // A synchronous store rejection: the listener will not fire for it, so the
        // pending promise is dropped (never settled, so no unhandled rejection).
        pendingRef.current = null;
        const code = (err as { code?: unknown })?.code;
        if (code === ErrorCode.UserCancelled) return false;
        throw err;
      }

      return result;
    },
    [connected, user?.id],
  );

  const restore = useCallback(async (): Promise<boolean> => {
    if (!connected) throw new Error("The App Store is not available right now.");
    await restorePurchases();
    const ent = await readEntitlement();
    await sync(ent, true);
    return !!ent;
  }, [connected, readEntitlement, sync]);

  let status: SubscriptionStatus;
  if (Platform.OS !== "ios" || connected === false) status = "disabled";
  else if (!ready || connected === null) status = "loading";
  else if (entitlement) status = "premium";
  else status = "locked";

  const currentPeriodEnd = entitlement ? new Date(entitlement.expiresAt).toISOString() : null;

  const offeringsUnavailable =
    status !== "disabled" &&
    status !== "loading" &&
    (proPlans.status === "unavailable" || proPlans.status === "disabled");

  const value: SubscriptionValue = {
    status,
    isPremium: status === "premium",
    isTrial: entitlement?.isTrial ?? false,
    currentPeriodEnd,
    daysLeft: daysUntil(entitlement?.expiresAt ?? null),
    plans: proPlans.plans,
    plansStatus: proPlans.status,
    annualTrialEligible: proPlans.annualTrialEligible,
    offeringsUnavailable,
    offeringsError: proPlans.error,
    reloadOfferings: proPlans.reload,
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
