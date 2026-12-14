import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { isExpoGoEnvironment } from '@/utils/healthkit';

const HEALTH_KEY = '@roundfit/health_connected';
const STEP_ID = 'HKQuantityTypeIdentifierStepCount';

export interface HourlySteps {
  /** 24 buckets, index = local hour (0 = midnight). */
  hours: number[];
  total: number;
  /** Current local hour, so callers can mark the live bucket and future hours. */
  currentHour: number;
  isConnected: boolean;
  isLoading: boolean;
  refetch: () => void;
}

const EMPTY = Array.from({ length: 24 }, () => 0);

/**
 * Today's steps per hour from HealthKit.
 *
 * Uses a statistics *collection* query (hour buckets anchored at local
 * midnight): like `queryStatisticsForQuantity`, it de-duplicates iPhone +
 * Watch samples, so the buckets sum to what the Health app shows. The date
 * filter is required: without it cumulative queries return lifetime totals.
 */
export function useHourlySteps(): HourlySteps {
  const [hours, setHours] = useState<number[]>(EMPTY);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [tick, setTick] = useState(0);
  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (Platform.OS !== 'ios' || isExpoGoEnvironment()) return;
    let cancelled = false;

    (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
          getItem: (k: string) => Promise<string | null>;
        };
        if ((await AsyncStorage.getItem(HEALTH_KEY)) !== 'true') return;

        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const HK = require('@kingstinct/react-native-healthkit') as {
          isHealthDataAvailable?: () => Promise<boolean>;
          queryStatisticsCollectionForQuantity?: (
            id: string,
            stats: readonly string[],
            anchor: Date,
            interval: { hour: number },
            options: { unit: string; filter: { date: { startDate: Date; endDate: Date } } },
          ) => Promise<readonly { sumQuantity?: { quantity: number }; startDate?: Date | string }[]>;
        };
        if (!HK.queryStatisticsCollectionForQuantity) return;
        if (HK.isHealthDataAvailable && !(await HK.isHealthDataAvailable())) return;
        if (cancelled) return;

        setIsConnected(true);
        setIsLoading(true);

        const now = new Date();
        const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const rows = await HK.queryStatisticsCollectionForQuantity(
          STEP_ID,
          ['cumulativeSum'],
          midnight,
          { hour: 1 },
          { unit: 'count', filter: { date: { startDate: midnight, endDate: now } } },
        );

        const next = [...EMPTY];
        for (const row of rows) {
          if (!row.startDate) continue;
          const start = new Date(row.startDate);
          if (start < midnight) continue;
          const h = start.getHours();
          next[h] += Math.round(row.sumQuantity?.quantity ?? 0);
        }
        if (!cancelled) setHours(next);
      } catch (err) {
        if (__DEV__) console.warn('[hourly steps] query failed:', err);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tick]);

  return {
    hours,
    total: hours.reduce((a, b) => a + b, 0),
    currentHour: new Date().getHours(),
    isConnected,
    isLoading,
    refetch,
  };
}
