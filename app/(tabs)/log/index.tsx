import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LogRingsCard } from '@/components/log/today/LogRingsCard';
import { LogTile } from '@/components/log/today/LogTile';
import { getCardAccent } from '@/components/ui/gradient-card-theme';
import { isCycleTrackingEnabled, useCycle } from '@/context/cycle-context';
import { useFood } from '@/hooks/use-food';
import { usePendingWorkoutImports } from '@/hooks/use-pending-workout-imports';
import { ScreenHeader, usePalette, useScreenPadding } from '@/lib/log-theme';
import { useToast } from '@/components/ui/Toast';
import { useWeight } from '@/hooks/use-weight';
import { useWater } from '@/hooks/use-water';
import { useProfile } from '@/hooks/use-profile';
import { useUnits } from '@/hooks/use-units';
import { useHealth } from '@/hooks/use-health';
import { useRecovery } from '@/hooks/use-recovery';
import { buildCycleLogCardCopy } from '@/utils/cycle-log-card-copy';
import { formatSleepDuration } from '@/utils/sleep-quality';
import { CYCLE_ENABLED } from '@/constants/features';

const FOOD = '#F97316';
const SLEEP_GOAL_H = 8;

function capital(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export default function DailyLogScreen() {
  const P = usePalette();
  const router = useRouter();
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';
  const C = {
    water: getCardAccent('water', P.isDark).iconBg,
    sleep: getCardAccent('insight', P.isDark).iconBg,
    workout: getCardAccent('workouts', P.isDark).iconBg,
    weight: getCardAccent('weight', P.isDark).iconBg,
    cycle: getCardAccent('body', P.isDark).iconBg,
  };
  const pad = useScreenPadding();
  const insets = useSafeAreaInsets();
  const toast = useToast();

  const { meals, mealGoal, totalCalories, refreshLogs } = useFood();
  const pendingWorkouts = usePendingWorkoutImports();
  const { latest } = useWeight();
  const { totalMl, goalMl, refresh: refreshWater, ensureLoaded } = useWater();
  const { profile } = useProfile();
  const { weightUnit, toDisplayWeight } = useUnits();
  const health = useHealth();
  const recovery = useRecovery();
  const { current: cycleCurrent, history: cycleHistory, refresh: refreshCycle } = useCycle();
  const showCycleLog = CYCLE_ENABLED && isCycleTrackingEnabled(profile?.sex);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void ensureLoaded();
      if (showCycleLog) void refreshCycle();
    }, [ensureLoaded, refreshCycle, showCycleLog]),
  );

  // Treat 0 / null as "no sleep" and prefer whichever source has a real value, so a
  // manual log (recovery) isn't shadowed by a HealthKit row that has sleep_hours = 0.
  const hkSleepHours  = health.today?.sleep_hours ?? 0;
  const recSleepHours = recovery.today?.sleep_hours ?? 0;
  const sleepHours =
    hkSleepHours  > 0 ? hkSleepHours
    : recSleepHours > 0 ? recSleepHours
    : null;
  const sleepQuality = recovery.today?.sleep_quality ?? null;
  const sleepFromHK = hkSleepHours > 0;

  const eatenPct = Math.min(totalCalories / Math.max(mealGoal, 1), 1);
  const latestWeightKg = latest?.weight_kg ?? profile?.weightKg ?? null;
  const latestWeight = latestWeightKg === null ? null : toDisplayWeight(latestWeightKg);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshLogs(),
        refreshWater({ force: true }),
        pendingWorkouts.refresh(true),
        showCycleLog ? refreshCycle() : Promise.resolve(),
      ]);
    } catch {
      toast.error('Could not refresh', 'Please try again.');
    } finally {
      setRefreshing(false);
    }
  };

  const dateEyebrow = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }),
    [],
  );

  const sleepCaption =
    sleepHours === null
      ? 'Not logged yet'
      : [
          sleepQuality ? `${capital(sleepQuality)} quality` : null,
          sleepFromHK ? 'Apple Health' : 'Logged',
        ]
          .filter(Boolean)
          .join(' · ');

  const cycleLogCard = useMemo(
    () => buildCycleLogCardCopy(cycleCurrent, cycleHistory),
    [cycleCurrent, cycleHistory],
  );

  return (
    <View style={[styles.root, { backgroundColor: P.bg }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: pad.paddingTop,
          paddingBottom: insets.bottom + 96,
        }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={P.text}
            colors={[P.calories]}
            progressBackgroundColor={P.card}
          />
        }
      >
        <ScreenHeader
          showBack={false}
          eyebrow={dateEyebrow}
          title="Today"
          accent={P.calories}
        />

        <View style={styles.section}>
          <LogRingsCard
            rings={[
              {
                key: 'food',
                label: 'Food',
                value: `${totalCalories.toLocaleString()} kcal`,
                progress: eatenPct,
                color: FOOD,
                onPress: () => router.push('/(tabs)/log/food'),
              },
              {
                key: 'water',
                label: 'Water',
                value: `${(totalMl / 1000).toFixed(totalMl >= 10000 ? 0 : 1)} L`,
                progress: totalMl / Math.max(goalMl, 1),
                color: C.water,
                onPress: () => router.push('/(tabs)/log/water'),
              },
              {
                key: 'sleep',
                label: 'Sleep',
                value: sleepHours !== null ? formatSleepDuration(sleepHours) : 'Not logged',
                progress: (sleepHours ?? 0) / SLEEP_GOAL_H,
                color: C.sleep,
                onPress: () => router.push('/(tabs)/log/sleep'),
              },
            ]}
          />
        </View>

        <Text style={[styles.sectionTitle, { color: secondary }]}>Log something</Text>

        <View style={styles.grid}>
          <LogTile
            wide
            icon="restaurant"
            title="Food"
            color={FOOD}
            value={totalCalories.toLocaleString()}
            unit="kcal"
            caption={
              meals.length === 0
                ? `No meals yet · ${mealGoal.toLocaleString()} kcal goal`
                : `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} · ${Math.max(mealGoal - totalCalories, 0).toLocaleString()} kcal left`
            }
            progress={eatenPct}
            onPress={() => router.push('/(tabs)/log/food')}
          />

          <View style={styles.row}>
            <LogTile
              icon="barbell"
              title="Workout"
              color={C.workout}
              value={String(pendingWorkouts.todayDurationMinutes)}
              unit="min"
              caption={
                pendingWorkouts.todaySessionCount === 0
                  ? 'No sessions yet'
                  : `${Math.round(pendingWorkouts.todayCaloriesBurned).toLocaleString()} kcal burned`
              }
              onPress={() => router.push('/(tabs)/log/workout')}
            />
            <LogTile
              icon="moon"
              title="Sleep"
              color={C.sleep}
              value={sleepHours !== null ? formatSleepDuration(sleepHours) : '—'}
              caption={sleepCaption}
              onPress={() => router.push('/(tabs)/log/sleep')}
            />
          </View>

          <View style={styles.row}>
            <LogTile
              icon="body"
              title="Weight"
              color={C.weight}
              value={latestWeight === null ? '—' : latestWeight.toFixed(1)}
              unit={weightUnit}
              caption={latestWeight === null ? 'Not logged yet' : 'Latest reading'}
              onPress={() => router.push('/(tabs)/log/weight')}
            />
            <LogTile
              icon="water"
              title="Water"
              color={C.water}
              value={totalMl.toLocaleString()}
              unit="ml"
              caption={
                totalMl === 0
                  ? 'Not logged yet'
                  : `${Math.round((totalMl / Math.max(goalMl, 1)) * 100)}% of goal`
              }
              onPress={() => router.push('/(tabs)/log/water')}
            />
          </View>

          {showCycleLog && (
            <LogTile
              wide
              icon="flower-outline"
              title="Cycle"
              color={C.cycle}
              value={cycleLogCard.value}
              unit={cycleLogCard.valueUnit}
              caption={cycleLogCard.caption}
              progress={cycleLogCard.progress}
              onPress={() => router.push('/(tabs)/log/cycle')}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  section: {
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '500',
    paddingHorizontal: 24,
    marginBottom: 10,
  },
  grid: {
    paddingHorizontal: 16,
    gap: 10,
  },
  row: { flexDirection: 'row', gap: 10 },
});
