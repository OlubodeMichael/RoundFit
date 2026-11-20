/**
 * StoreKit 2 access through `expo-iap`, the interim replacement for RevenueCat.
 * See STOREKIT2_PLAN.md.
 *
 * Scope today: connect to the App Store and read the two Pro products (prices,
 * currency, trial) so the paywall shows real App Store prices. Purchase, restore
 * and entitlement still go through `context/subscription-context.tsx` and move here
 * in the next step.
 *
 * iOS only. Every function resolves to an empty / false result elsewhere.
 */
import {
  fetchProducts,
  initConnection,
  isEligibleForIntroOfferIOS,
  type ProductSubscriptionIOS,
} from "expo-iap";
import { Platform } from "react-native";

import { PRO_PRODUCT_IDS } from "@/constants/subscription";

export type ProPlanKind = keyof typeof PRO_PRODUCT_IDS;

/** One Pro plan as the paywall needs it. Independent of the store library. */
export interface ProPlan {
  kind: ProPlanKind;
  productId: string;
  /** Localised price from Apple, e.g. "$89.99". Always show this one. */
  displayPrice: string;
  /** Numeric price, for derived figures only (per-month, savings). */
  price: number | null;
  /** ISO 4217 code of the storefront, e.g. "USD". */
  currency: string;
  /** App Store subscription group, needed for the trial-eligibility check. */
  subscriptionGroupId: string | null;
  /** The product is configured with a free-trial introductory offer. */
  hasFreeTrial: boolean;
}

export type ProPlans = Record<ProPlanKind, ProPlan | null>;

let connection: Promise<boolean> | null = null;

/**
 * Open the StoreKit connection once. Concurrent callers share the same attempt; a
 * failed attempt is forgotten so the next call (Try again, foreground) retries.
 */
export function connectStore(): Promise<boolean> {
  if (Platform.OS !== "ios") return Promise.resolve(false);
  if (!connection) {
    connection = initConnection()
      .then((ok) => {
        if (!ok) connection = null;
        return ok;
      })
      .catch((err) => {
        connection = null;
        throw err;
      });
  }
  return connection;
}

function toPlan(kind: ProPlanKind, product: ProductSubscriptionIOS): ProPlan {
  return {
    kind,
    productId: product.id,
    displayPrice: product.displayPrice,
    price: typeof product.price === "number" ? product.price : null,
    currency: product.currency,
    subscriptionGroupId: product.subscriptionGroupIdIOS ?? null,
    hasFreeTrial: product.introductoryPricePaymentModeIOS === "free-trial",
  };
}

/**
 * Read both Pro products from the App Store. A plan Apple does not return (not
 * attached to a submitted version yet, wrong storefront) comes back as null rather
 * than throwing; the caller decides what "nothing to sell" looks like.
 */
export async function fetchProPlans(): Promise<ProPlans> {
  const empty: ProPlans = { annual: null, monthly: null };
  if (!(await connectStore())) return empty;

  const products = await fetchProducts({
    skus: [PRO_PRODUCT_IDS.annual, PRO_PRODUCT_IDS.monthly],
    type: "subs",
  });

  const byId = new Map<string, ProductSubscriptionIOS>();
  for (const product of products ?? []) {
    if (product.platform === "ios" && product.type === "subs") {
      byId.set(product.id, product as ProductSubscriptionIOS);
    }
  }

  const annual = byId.get(PRO_PRODUCT_IDS.annual);
  const monthly = byId.get(PRO_PRODUCT_IDS.monthly);
  return {
    annual: annual ? toPlan("annual", annual) : null,
    monthly: monthly ? toPlan("monthly", monthly) : null,
  };
}

/**
 * Whether this Apple Account can still take the plan's free trial. Apple grants one
 * introductory offer per subscription group, so anyone who has trialled or
 * subscribed before is not eligible, and the paywall must not promise it (3.1.2).
 * Fails closed: any error means "do not advertise the trial".
 */
export async function isTrialEligible(plan: ProPlan | null): Promise<boolean> {
  if (!plan?.hasFreeTrial || !plan.subscriptionGroupId) return false;
  if (!(await connectStore())) return false;
  try {
    return await isEligibleForIntroOfferIOS(plan.subscriptionGroupId);
  } catch {
    return false;
  }
}
