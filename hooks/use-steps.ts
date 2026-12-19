import { useState, useEffect, useCallback } from 'react';
import { Platform } from 'react-native';

import { useHealth } from '@/context/health-context';
import { isExpoGoEnvironment } from '@/utils/healthkit';
import { getLocalDateString } from '@/utils/date';
import {
  STEPS_CACHE_KEY,
  getAsyncFn,
  isSettled,
  parseStepsCache,
  queryStepsWithFallback,
  updateStepsCache,
} from '@/utils/steps-query';

export interface DaySteps {
  /** Short label: "Mon", "Tue", … */
  label: string;
  /** ISO date string for the day (midnight local time) */
  date: string;
  steps: number;
  /** true if this day is today */
  isToday: boolean;
}

export interface StepsData {
  days: DaySteps[];
  /** Today's step count */
  todaySteps: number;
  /** Sum across the whole week */
  weekTotal: number;
  isLoading: boolean;
  /** Whether Health data is available and connected */
  isConnected: boolean;
  /** Re-run the query */
  refetch: () => void;
}

const HEALTH_KEY = '@roundfit/health_connected';
const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Dict = Record<string, unknown>;

/** Returns midnight (local) for the given date */
function startOf(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

/** Parses "YYYY-MM-DD" as a local date (not UTC). */
function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** Returns the Monday … Sunday week that contains `anchor`. */
function getWeekDays(anchor: Date): Date[] {
  const dayOfWeek = anchor.getDay(); // 0 = Sun
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((dayOfWeek + 6) % 7));
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    days.push(d);
  }
  return days;
}

/**
 * Daily steps for one Monday-first week from HealthKit.
 * @param anchorDate "YYYY-MM-DD" of any day in the week to read; defaults to this week.
 */
export function useSteps(anchorDate?: string): StepsData {
  const [days, setDays] = useState<DaySteps[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  // The connected flag below is written by the health context after its first
  // successful sync. Re-run when that happens, or a card mounted before the
  // first sync (e.g. right after sign-in) stays empty for the whole session.
  const { isConnected: healthConnected } = useHealth();

  // Drop the old week straight away when the user jumps to another one.
  const weekKey = getLocalDateString(getWeekDays(anchorDate ? parseLocalDate(anchorDate) : new Date())[0]);
  useEffect(() => {
    setDays([]);
  }, [weekKey]);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    if (isExpoGoEnvironment()) return;

    let cancelled = false;

    (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const AsyncStorage = require('@react-native-async-storage/async-storage').default as {
        getItem: (k: string) => Promise<string | null>;
        setItem: (k: string, v: string) => Promise<void>;
      };
      try {
        const val = await AsyncStorage.getItem(HEALTH_KEY);
        if (val !== 'true') return;
      } catch {
        return;
      }

      let HK: Dict;
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        HK = require('@kingstinct/react-native-healthkit') as Dict;
        const isHealthDataAvailable = getAsyncFn(HK, 'isHealthDataAvailable');
        if (!isHealthDataAvailable) return;
        const available = await isHealthDataAvailable();
        if (available !== true || cancelled) return;
      } catch {
        return;
      }

      setIsConnected(true);
      setIsLoading(true);

      try {
        const weekDays = getWeekDays(anchorDate ? parseLocalDate(anchorDate) : new Date());
        const today = startOf(new Date()).getTime();

        // Finished days come from the cache; only today and unsettled days
        // are read from HealthKit.
        const cache = parseStepsCache(await AsyncStorage.getItem(STEPS_CACHE_KEY).catch(() => null));
        const fresh: { date: string; steps: number }[] = [];

        const results = await Promise.all(
          weekDays.map(async (d): Promise<DaySteps> => {
            const date = getLocalDateString(d);
            const isFuture = startOf(d).getTime() > today;
            let steps = 0;
            if (!isFuture) {
              const cached = cache[date];
              if (isSettled(date, cached)) {
                steps = cached!.steps;
              } else {
                steps = await queryStepsWithFallback(HK, d);
                fresh.push({ date, steps });
              }
            }
            return {
              label: DAY_LABELS[d.getDay()],
              date,
              steps,
              isToday: startOf(d).getTime() === today,
            };
          }),
        );

        if (__DEV__ && !cancelled) {
          const todayCount = results.find((r) => r.isToday)?.steps ?? 0;
          const weekSum = results.reduce((sum, d) => sum + d.steps, 0);
          console.log('[RoundFit Steps]', {
            todaySteps: todayCount,
            weekTotal: weekSum,
            byDay: results.map((d) => ({ date: d.date, label: d.label, steps: d.steps, isToday: d.isToday })),
          });
        }

        if (!cancelled) setDays(results);

        // Past days only: today is never final.
        const todayStr = getLocalDateString(new Date());
        const toKeep = fresh.filter((f) => f.date < todayStr);
        if (toKeep.length > 0) {
          AsyncStorage.setItem(STEPS_CACHE_KEY, JSON.stringify(updateStepsCache(cache, toKeep))).catch(
            () => {},
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tick, healthConnected, anchorDate]);

  const todaySteps = days.find((d) => d.isToday)?.steps ?? 0;
  const weekTotal = days.reduce((s, d) => s + d.steps, 0);

  return { days, todaySteps, weekTotal, isLoading, isConnected, refetch };
}
