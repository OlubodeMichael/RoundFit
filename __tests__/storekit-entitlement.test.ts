import {
  daysUntil,
  entitlementFromTransactions,
  isFreeTrial,
  type EntitlementTransaction,
} from '../utils/storekit-entitlement';

const NOW = Date.UTC(2026, 10, 19);
const DAY = 86_400_000;
const PRO = ['co.roundfit.app.pro.annual', 'co.roundfit.app.pro.monthly'];

function txn(overrides: Partial<EntitlementTransaction> = {}): EntitlementTransaction {
  return {
    productId: 'co.roundfit.app.pro.monthly',
    transactionId: 't1',
    expirationDate: NOW + 10 * DAY,
    revocationDate: null,
    ...overrides,
  };
}

describe('entitlementFromTransactions', () => {
  it('grants Pro for an active Pro subscription', () => {
    const ent = entitlementFromTransactions([txn()], PRO, NOW);
    expect(ent).toMatchObject({ productId: 'co.roundfit.app.pro.monthly', isTrial: false });
  });

  it('ignores expired, revoked, non-Pro and expiry-less transactions', () => {
    expect(entitlementFromTransactions([txn({ expirationDate: NOW - 1 })], PRO, NOW)).toBeNull();
    expect(entitlementFromTransactions([txn({ expirationDate: NOW })], PRO, NOW)).toBeNull();
    expect(entitlementFromTransactions([txn({ revocationDate: NOW - DAY })], PRO, NOW)).toBeNull();
    expect(entitlementFromTransactions([txn({ productId: 'other' })], PRO, NOW)).toBeNull();
    expect(entitlementFromTransactions([txn({ expirationDate: null })], PRO, NOW)).toBeNull();
    expect(entitlementFromTransactions([], PRO, NOW)).toBeNull();
  });

  it('picks the transaction that expires last', () => {
    const ent = entitlementFromTransactions(
      [
        txn({ transactionId: 'monthly', expirationDate: NOW + 5 * DAY }),
        txn({
          transactionId: 'annual',
          productId: 'co.roundfit.app.pro.annual',
          expirationDate: NOW + 300 * DAY,
        }),
      ],
      PRO,
      NOW,
    );
    expect(ent?.transactionId).toBe('annual');
  });

  it('flags a free-trial introductory offer as a trial', () => {
    const ent = entitlementFromTransactions(
      [txn({ offerType: 'introductory', offerPaymentMode: 'free-trial' })],
      PRO,
      NOW,
    );
    expect(ent?.isTrial).toBe(true);
  });
});

describe('isFreeTrial', () => {
  it('accepts StoreKit spelling variants', () => {
    expect(isFreeTrial(txn({ offerType: 'introductory', offerPaymentMode: 'freeTrial' }))).toBe(true);
    expect(isFreeTrial(txn({ offerType: 'INTRODUCTORY', offerPaymentMode: 'FREE_TRIAL' }))).toBe(true);
  });

  it('rejects paid intro offers and promotional offers', () => {
    expect(isFreeTrial(txn({ offerType: 'introductory', offerPaymentMode: 'pay-up-front' }))).toBe(false);
    expect(isFreeTrial(txn({ offerType: 'promotional', offerPaymentMode: 'free-trial' }))).toBe(false);
    expect(isFreeTrial(txn())).toBe(false);
  });
});

describe('daysUntil', () => {
  it('rounds up and never goes negative', () => {
    expect(daysUntil(NOW + 1.2 * DAY, NOW)).toBe(2);
    expect(daysUntil(NOW - DAY, NOW)).toBe(0);
    expect(daysUntil(null, NOW)).toBeNull();
  });
});
