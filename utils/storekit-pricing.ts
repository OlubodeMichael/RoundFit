/**
 * Pure price formatting for the paywall. No StoreKit or React Native imports, so it
 * runs under the ts-jest harness.
 *
 * StoreKit gives us a localised `displayPrice` for each product. The two derived
 * strings, the annual plan's per-month price and the "SAVE x%" badge, are not
 * provided by Apple, so they are computed here from the numeric price.
 */

/** Format an amount in the product's own currency, or null if it cannot be. */
export function formatPrice(
  amount: number,
  currency: string,
  locale?: string,
): string | null {
  if (!Number.isFinite(amount) || amount < 0 || !currency) return null;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return null;
  }
}

/**
 * The annual price spread over 12 months, for the "$7.50/mo" line. Rounds down to
 * the cent so the figure shown is never higher than what the user actually pays.
 */
export function annualPerMonth(
  annualPrice: number | null | undefined,
  currency: string,
  locale?: string,
): string | null {
  if (annualPrice == null || annualPrice <= 0) return null;
  const perMonth = Math.floor((annualPrice / 12) * 100) / 100;
  return formatPrice(perMonth, currency, locale);
}

/**
 * "SAVE 50%" style badge comparing the annual plan to 12 months of the monthly plan.
 * Null when either price is unknown, or when the annual plan saves nothing. The two
 * products are assumed to be in the same currency (they share a storefront).
 */
export function savingsBadge(
  annualPrice: number | null | undefined,
  monthlyPrice: number | null | undefined,
): string | null {
  if (annualPrice == null || monthlyPrice == null || monthlyPrice <= 0) return null;
  const percent = Math.round((1 - annualPrice / (monthlyPrice * 12)) * 100);
  return percent > 0 ? `SAVE ${percent}%` : null;
}
