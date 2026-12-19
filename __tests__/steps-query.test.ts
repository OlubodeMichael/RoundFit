import {
  isSettled,
  parseStepsCache,
  queryStepsWithFallback,
  updateStepsCache,
} from '@/utils/steps-query';

// Shape from @kingstinct/react-native-healthkit v14 (QueryStatisticsResponse).
const stats = (quantity: number) => ({
  sumQuantity: { unit: 'count', quantity },
  startDate: new Date(),
  endDate: new Date(),
  sources: [],
});

const day = new Date(2026, 11, 15); // Mon 15 Dec 2026

describe('queryStepsWithFallback', () => {
  it("reads Apple Health's nested daily total", async () => {
    const HK = { queryStatisticsForQuantity: jest.fn().mockResolvedValue(stats(8421.6)) };
    await expect(queryStepsWithFallback(HK, day)).resolves.toBe(8422);
  });

  it('always limits the query to that day', async () => {
    const q = jest.fn().mockResolvedValue(stats(100));
    await queryStepsWithFallback({ queryStatisticsForQuantity: q }, day);
    const opts = q.mock.calls[0][2];
    expect(opts.filter.date.startDate).toEqual(new Date(2026, 11, 15, 0, 0, 0, 0));
    expect(opts.filter.date.endDate).toEqual(new Date(2026, 11, 15, 23, 59, 59, 999));
  });

  it('takes a real 0 without falling back to summing samples', async () => {
    const samples = jest.fn().mockResolvedValue([{ quantity: 500 }, { quantity: 500 }]);
    const HK = {
      queryStatisticsForQuantity: jest.fn().mockResolvedValue(stats(0)),
      queryQuantitySamples: samples,
    };
    await expect(queryStepsWithFallback(HK, day)).resolves.toBe(0);
    expect(samples).not.toHaveBeenCalled();
  });

  it('tries the next variant when one throws', async () => {
    const q = jest.fn().mockRejectedValueOnce(new Error('bad unit')).mockResolvedValue(stats(42));
    await expect(queryStepsWithFallback({ queryStatisticsForQuantity: q }, day)).resolves.toBe(42);
    expect(q).toHaveBeenCalledTimes(2);
  });

  it('sums date-filtered samples only when statistics are unavailable', async () => {
    const samples = jest.fn().mockResolvedValue([{ quantity: 300 }, { quantity: 200 }]);
    await expect(queryStepsWithFallback({ queryQuantitySamples: samples }, day)).resolves.toBe(500);
    expect(samples.mock.calls[0][1].filter.date.startDate).toEqual(new Date(2026, 11, 15));
  });

  it('returns 0 with no HealthKit functions', async () => {
    await expect(queryStepsWithFallback({}, day)).resolves.toBe(0);
  });
});

describe('past-day cache', () => {
  const endOfMon = new Date(2026, 11, 15, 23, 59, 59, 999).getTime();
  const H = 60 * 60 * 1000;

  it('trusts a day read well after it ended', () => {
    expect(isSettled('2026-12-15', { steps: 9000, readAt: endOfMon + 7 * H })).toBe(true);
  });

  it('re-reads a day read during it or just after midnight', () => {
    expect(isSettled('2026-12-15', { steps: 9000, readAt: endOfMon - 2 * H })).toBe(false);
    expect(isSettled('2026-12-15', { steps: 9000, readAt: endOfMon + 1 * H })).toBe(false);
  });

  it('never trusts a cached 0 or a missing day', () => {
    expect(isSettled('2026-12-15', { steps: 0, readAt: endOfMon + 48 * H })).toBe(false);
    expect(isSettled('2026-12-15', undefined)).toBe(false);
  });

  it('stores reads, skips zeros and drops old days', () => {
    const now = new Date(2026, 11, 18, 20).getTime();
    const next = updateStepsCache(
      { '2026-01-01': { steps: 5, readAt: 1 } },
      [
        { date: '2026-12-15', steps: 9000 },
        { date: '2026-12-16', steps: 0 },
      ],
      now,
    );
    expect(next).toEqual({ '2026-12-15': { steps: 9000, readAt: now } });
  });

  it('a stored day is settled on the next open', () => {
    const now = new Date(2026, 11, 18, 20).getTime();
    const cache = parseStepsCache(
      JSON.stringify(updateStepsCache({}, [{ date: '2026-12-15', steps: 9000 }], now)),
    );
    expect(isSettled('2026-12-15', cache['2026-12-15'])).toBe(true);
  });

  it('ignores corrupt storage', () => {
    expect(parseStepsCache('not json')).toEqual({});
    expect(parseStepsCache('[1,2]')).toEqual({});
    expect(parseStepsCache('{"bad":{"steps":1,"readAt":1},"2026-12-15":{"steps":"x"}}')).toEqual({});
    expect(parseStepsCache(null)).toEqual({});
  });
});
