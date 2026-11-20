/**
 * Pure entitlement logic for StoreKit 2 transactions. No StoreKit or React Native
 * imports, so it runs under the ts-jest harness.
 *
 * The provider maps `expo-iap` purchases into `EntitlementTransaction` and asks this
 * module one question: does any of them grant Pro right now?
 */

/** The fields of a StoreKit transaction that decide entitlement. */
export interface EntitlementTransaction {
  productId: string;
  transactionId: string;
  /** ms since epoch. Null only for non-expiring products, which Pro never is. */
  expirationDate: number | null;
  /** ms since epoch. Set when Apple refunded or revoked the transaction. */
  revocationDate: number | null;
  /** StoreKit offer type, e.g. "introductory". */
  offerType?: string | null;
  /** StoreKit offer payment mode, e.g. "free-trial" / "freeTrial". */
  offerPaymentMode?: string | null;
  /** Signed transaction (JWS), for server verification. */
  signedTransaction?: string | null;
  originalTransactionId?: string | null;
  environment?: string | null;
}

export interface Entitlement {
  productId: string;
  transactionId: string;
  /** ms since epoch. */
  expiresAt: number;
  isTrial: boolean;
  signedTransaction: string | null;
}

/** StoreKit spells these differently across versions; compare loosely. */
function normalise(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z]/g, "");
}

/** The transaction is in a free-trial introductory offer. */
export function isFreeTrial(txn: EntitlementTransaction): boolean {
  return (
    normalise(txn.offerType).startsWith("intro") &&
    normalise(txn.offerPaymentMode) === "freetrial"
  );
}

/**
 * The active Pro entitlement, or null.
 *
 * Active means: one of `productIds`, not revoked, and expiring in the future. A Pro
 * transaction with no expiry is treated as inactive (fails closed): subscriptions
 * always carry one, so a missing date means the data is not what we expect.
 * When several qualify (an upgrade mid-period), the one expiring last wins.
 */
export function entitlementFromTransactions(
  transactions: readonly EntitlementTransaction[],
  productIds: readonly string[],
  now: number = Date.now(),
): Entitlement | null {
  let best: Entitlement | null = null;
  for (const txn of transactions) {
    if (!productIds.includes(txn.productId)) continue;
    if (txn.revocationDate != null) continue;
    if (txn.expirationDate == null || txn.expirationDate <= now) continue;
    if (best && best.expiresAt >= txn.expirationDate) continue;
    best = {
      productId: txn.productId,
      transactionId: txn.transactionId,
      expiresAt: txn.expirationDate,
      isTrial: isFreeTrial(txn),
      signedTransaction: txn.signedTransaction ?? null,
    };
  }
  return best;
}

/** Whole days until `expiresAt` (>= 0), or null. */
export function daysUntil(expiresAt: number | null, now: number = Date.now()): number | null {
  if (expiresAt == null || Number.isNaN(expiresAt)) return null;
  return Math.max(0, Math.ceil((expiresAt - now) / 86_400_000));
}
