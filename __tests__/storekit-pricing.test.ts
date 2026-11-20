import { annualPerMonth, formatPrice, savingsBadge } from '../utils/storekit-pricing';

describe('formatPrice', () => {
  it('formats in the product currency', () => {
    expect(formatPrice(14.99, 'USD', 'en-US')).toBe('$14.99');
    expect(formatPrice(119.99, 'CAD', 'en-CA')).toBe('$119.99');
  });

  it('returns null for unusable input', () => {
    expect(formatPrice(Number.NaN, 'USD')).toBeNull();
    expect(formatPrice(-1, 'USD')).toBeNull();
    expect(formatPrice(1, '')).toBeNull();
    expect(formatPrice(1, 'NOT_A_CURRENCY')).toBeNull();
  });
});

describe('annualPerMonth', () => {
  it('spreads the live annual price over 12 months, rounding down', () => {
    // $89.99 / 12 = 7.499..., never shown as $7.50.
    expect(annualPerMonth(89.99, 'USD', 'en-US')).toBe('$7.49');
  });

  it('is null without a positive price', () => {
    expect(annualPerMonth(null, 'USD')).toBeNull();
    expect(annualPerMonth(0, 'USD')).toBeNull();
  });
});

describe('savingsBadge', () => {
  it('compares annual to 12 months of monthly', () => {
    // 1 - 89.99 / (14.99 * 12) = 0.4997 -> 50%.
    expect(savingsBadge(89.99, 14.99)).toBe('SAVE 50%');
    expect(savingsBadge(119.99, 19.99)).toBe('SAVE 50%');
  });

  it('is null when there is no saving or a price is missing', () => {
    expect(savingsBadge(200, 10)).toBeNull();
    expect(savingsBadge(null, 14.99)).toBeNull();
    expect(savingsBadge(89.99, undefined)).toBeNull();
    expect(savingsBadge(89.99, 0)).toBeNull();
  });
});
