/**
 * One day's step total from HealthKit, for the week chart (hooks/use-steps).
 * Plain module (no React Native imports) so it can be unit-tested.
 */
import { getLocalDateString } from '@/utils/date';
import { extractCumulativeOrNull } from '@/utils/healthkit-stats';

type Dict = Record<string, unknown>;
type AsyncFn = (...args: unknown[]) => Promise<unknown>;

const STEP_ID = 'HKQuantityTypeIdentifierStepCount';

/** Returns midnight (local) for the given date */
function startOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

/** Returns 23:59:59.999 (local) for the given date */
function endOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

const isDev = (): boolean => typeof __DEV__ !== 'undefined' && __DEV__;

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function asDict(v: unknown): Dict | null {
  return v !== null && typeof v === 'object' ? (v as Dict) : null;
}

export function getAsyncFn(obj: Dict, name: string): AsyncFn | null {
  const candidate = obj[name];
  return typeof candidate === 'function' ? (candidate as AsyncFn) : null;
}

/**
 * HealthKit library versions return slightly different sample/stat shapes.
 * This parser intentionally checks multiple keys to avoid silently returning 0.
 */
function extractStepValue(result: unknown): number {
  if (Array.isArray(result)) {
    const sum = result.reduce((acc, item) => {
      const row = asDict(item);
      if (!row) return acc;

      const direct =
        asNumber(row.quantity) ??
        asNumber(row.value) ??
        asNumber(row.count) ??
        asNumber(row.qty);

      if (direct !== null) return acc + direct;

      const nested = asDict(row.quantity);
      const nestedNum =
        (nested && (asNumber(nested.count) ?? asNumber(nested.value) ?? asNumber(nested.quantity))) ?? null;

      return acc + (nestedNum ?? 0);
    }, 0);
    return Math.max(0, Math.round(sum));
  }

  const obj = asDict(result);
  if (!obj) return 0;

  const value =
    asNumber(obj.sumQuantity) ??
    asNumber(obj.cumulativeSum) ??
    asNumber(obj.value) ??
    asNumber(obj.quantity) ??
    asNumber(obj.count) ??
    asNumber(obj.sum);

  return Math.max(0, Math.round(value ?? 0));
}

/** Log raw HealthKit payloads (dev only). Truncate huge arrays. */
function logHealthKitRaw(
  source: 'queryQuantitySamples' | 'queryStatisticsForQuantity',
  day: Date,
  request: unknown,
  raw: unknown,
  err?: unknown,
): void {
  if (!isDev()) return;
  const dateStr = getLocalDateString(day);
  if (err !== undefined) {
    console.log('[RoundFit HealthKit RAW] error', {
      source,
      date: dateStr,
      request,
      error: err instanceof Error ? err.message : String(err),
    });
    return;
  }
  let payload: unknown = raw;
  if (Array.isArray(raw) && raw.length > 20) {
    payload = {
      length: raw.length,
      first20: raw.slice(0, 20),
    };
  }
  console.log('[RoundFit HealthKit RAW]', {
    source,
    date: dateStr,
    request,
    raw: payload,
  });
}

export async function queryStepsWithFallback(HK: Dict, day: Date): Promise<number> {
  const from = startOf(day);
  const to = endOf(day);
  // Every variant MUST carry `filter.date`: without it HealthKit sums the whole
  // history and returns a lifetime total (the ~11M steps bug).
  const filter = { date: { startDate: from, endDate: to } };

  // Deduplicated total (iPhone + Watch + apps), the same number the Health app
  // shows. The first variant that answers wins, including a real 0: falling
  // through on 0 is what used to reach the over-counting paths below.
  const queryStatisticsForQuantity = getAsyncFn(HK, 'queryStatisticsForQuantity');
  if (queryStatisticsForQuantity) {
    const statistics = ['cumulativeSum'] as const;
    for (const options of [{ unit: 'count', filter }, { unit: 'count()', filter }, { filter }] as Dict[]) {
      try {
        const res = await queryStatisticsForQuantity(STEP_ID, statistics, options);
        logHealthKitRaw('queryStatisticsForQuantity', day, { statistics, options }, res);
        // Shared parser (same as today's read in the health context): handles
        // the nested `{ sumQuantity: { quantity, unit } }` shape. null means an
        // unrecognised shape, so try the next variant; a number, even 0, wins.
        const value = extractCumulativeOrNull(res);
        if (value !== null) return value;
      } catch (e) {
        logHealthKitRaw('queryStatisticsForQuantity', day, { statistics, options }, undefined, e);
      }
    }
  }

  // Last resort, only when statistics are unavailable: sum raw samples. This can
  // over-count when several devices recorded the same steps.
  const queryQuantitySamples = getAsyncFn(HK, 'queryQuantitySamples');
  if (queryQuantitySamples) {
    for (const unit of ['count', 'count()']) {
      const options: Dict = { unit, ascending: true, limit: 0, filter };
      try {
        const res = await queryQuantitySamples(STEP_ID, options);
        logHealthKitRaw('queryQuantitySamples', day, { options }, res);
        if (res !== null && res !== undefined) return extractStepValue(res);
      } catch (e) {
        logHealthKitRaw('queryQuantitySamples', day, { options }, undefined, e);
      }
    }
  }

  return 0;
}


// ── Past-day cache ──────────────────────────────────────────────────────────
// A finished day's step total does not change, so it is read from HealthKit
// once and kept. Today (and a day that just ended, while a Watch may still be
// syncing) is always read fresh.

export const STEPS_CACHE_KEY = '@roundfit/steps_by_day_v1';

export interface CachedDay {
  steps: number;
  /** When it was read from HealthKit (ms). */
  readAt: number;
}

export type StepsCache = Record<string, CachedDay>;

/** A day is settled once it was read this long after it ended. */
const SETTLE_MS = 6 * 60 * 60 * 1000;
/** Entries older than this are dropped so the cache stays small. */
const KEEP_DAYS = 120;

function parseDay(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/**
 * Whether a cached day can be used without asking HealthKit again. A 0 is
 * never trusted (it can mean Health had not synced yet or access was off).
 */
export function isSettled(date: string, entry: CachedDay | undefined): boolean {
  if (!entry || !(entry.steps > 0)) return false;
  return entry.readAt >= endOf(parseDay(date)).getTime() + SETTLE_MS;
}

/** Cache with these reads added, dropping days older than KEEP_DAYS. */
export function updateStepsCache(
  cache: StepsCache,
  reads: { date: string; steps: number }[],
  now: number = Date.now(),
): StepsCache {
  const next: StepsCache = { ...cache };
  for (const r of reads) {
    if (r.steps > 0) next[r.date] = { steps: r.steps, readAt: now };
  }
  const cutoff = now - KEEP_DAYS * 24 * 60 * 60 * 1000;
  for (const date of Object.keys(next)) {
    if (parseDay(date).getTime() < cutoff) delete next[date];
  }
  return next;
}

export function parseStepsCache(raw: string | null): StepsCache {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: StepsCache = {};
    for (const [k, e] of Object.entries(v as Record<string, unknown>)) {
      const entry = e as Partial<CachedDay> | null;
      if (
        /^\d{4}-\d{2}-\d{2}$/.test(k) &&
        entry &&
        typeof entry.steps === 'number' &&
        typeof entry.readAt === 'number'
      ) {
        out[k] = { steps: entry.steps, readAt: entry.readAt };
      }
    }
    return out;
  } catch {
    return {};
  }
}
