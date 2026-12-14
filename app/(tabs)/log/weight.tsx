import React, { useEffect, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { PrimaryButton, usePalette } from '@/lib/log-theme';
import { GradientCard } from '@/components/ui/GradientCard';
import { useToast } from '@/components/ui/Toast';
import { useWeight } from '@/hooks/use-weight';
import { useProfile } from '@/hooks/use-profile';
import { useUnits } from '@/hooks/use-units';
import { WeightTrendChart } from '@/components/weight/WeightTrendChart';
import { WeighInSheet } from '@/components/weight/WeighInSheet';
import type { WeightEntry } from '@/context/weight-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePostHog } from 'posthog-react-native';

type Unit = 'lb' | 'kg';

// ── Screen ───────────────────────────────────────────────────────────────────
export default function WeightLogScreen() {
  const P       = usePalette();
  const router  = useRouter();
  const insets  = useSafeAreaInsets();
  const toast   = useToast();
  const posthog = usePostHog();
  const { entries, latest, logWeight, refresh } = useWeight();
  const { profile, updateProfile } = useProfile();
  const { weightUnit, toDisplayWeight, toKg } = useUnits();

  const unit: Unit = weightUnit;
  const [sheetOpen, setSheetOpen] = useState(false);

  // Onboarding weight, kept as the chart's first point. Logging overwrites the
  // profile weight, so it is saved locally right before the first weigh-in.
  const baselineKey = profile?.id ? `@roundfit/weight_baseline:${profile.id}` : null;
  const [baseline, setBaseline] = useState<WeightEntry | null>(null);
  useEffect(() => {
    if (!baselineKey) return;
    let cancelled = false;
    void AsyncStorage.getItem(baselineKey).then((raw) => {
      if (cancelled || !raw) return;
      try {
        setBaseline(JSON.parse(raw) as WeightEntry);
      } catch {
        // ignore a corrupt value
      }
    });
    return () => {
      cancelled = true;
    };
  }, [baselineKey]);

  // Before any log, show the onboarding weight as the first dot.
  const chartBaseline: WeightEntry | null =
    baseline ??
    (entries.length === 0 && profile?.weightKg
      ? { id: 'onboarding-baseline', weight_kg: profile.weightKg, logged_at: profile.createdAt ?? new Date().toISOString() }
      : null);

  // Up / down trend from where they started (onboarding weight) to now.
  const oldestEntry = entries.length ? entries[entries.length - 1] : null;
  const startEntry =
    chartBaseline && (!oldestEntry || chartBaseline.logged_at < oldestEntry.logged_at)
      ? chartBaseline
      : oldestEntry;
  const trend = (() => {
    if (!latest || !startEntry || startEntry === latest) return null;
    const d = toDisplayWeight(latest.weight_kg) - toDisplayWeight(startEntry.weight_kg);
    const flatBand = unit === 'lb' ? 0.5 : 0.2;
    const dir: 'down' | 'up' | 'flat' = Math.abs(d) < flatBand ? 'flat' : d < 0 ? 'down' : 'up';
    // Colour is relative to the goal: down is good when losing, up when building.
    const goal = profile?.goal;
    const good =
      (goal === 'lose_weight' && dir === 'down') ||
      (goal === 'build_muscle' && dir === 'up') ||
      ((goal === 'maintain' || goal === 'boost_energy') && dir === 'flat');
    const bad =
      (goal === 'lose_weight' && dir === 'up') || (goal === 'build_muscle' && dir === 'down');
    return {
      dir,
      text:
        dir === 'flat'
          ? 'Holding steady since you started'
          : `Trending ${dir} · ${Math.abs(d).toFixed(1)} ${unit} since you started`,
      color: good ? P.protein : bad ? P.calories : P.textDim,
    };
  })();

  const saveBaselineIfFirst = async () => {
    if (!baselineKey || baseline || entries.length > 0 || !profile?.weightKg) return;
    const b: WeightEntry = {
      id: 'onboarding-baseline',
      weight_kg: profile.weightKg,
      logged_at: profile.createdAt ?? new Date().toISOString(),
    };
    setBaseline(b);
    try {
      await AsyncStorage.setItem(baselineKey, JSON.stringify(b));
    } catch {
      // chart just won't show the baseline next launch
    }
  };

  // Latest logged weight, else the onboarding/profile weight.
  const currentKg = latest?.weight_kg ?? profile?.weightKg ?? null;
  const currentLabel = latest ? 'Current weight' : 'Starting weight';
  const since = latest
    ? new Date(latest.logged_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : null;

  useEffect(() => { void refresh({ limit: 366 }); }, [refresh]);

  const handleLog = async (value: number, u: Unit): Promise<boolean> => {
    if (!Number.isFinite(value) || value <= 0) {
      toast.warning('Invalid weight', 'Pick a weight above zero.');
      return false;
    }
    const kg = toKg(value, u);
    const prevKg = latest?.weight_kg ?? null;
    try {
      await saveBaselineIfFirst();
      await logWeight(kg, u === 'lb' ? 'imperial' : 'metric');
      await updateProfile({ weightKg: kg });
      posthog.capture('weight_logged', {
        value_kg: kg,
        unit: u,
        delta_kg: prevKg !== null ? kg - prevKg : null,
      });
      // The sheet shows its own "Saved" state and closes itself.
      return true;
    } catch (err) {
      toast.error('Could not save', 'Please try again.');
      const e = err instanceof Error ? err : new Error(String(err));
      posthog.capture('$exception', {
        $exception_list: [{ type: e.name, value: e.message, stacktrace: { type: 'raw', frames: e.stack ?? '' } }],
        $exception_source: 'weight_logged',
      });
      return false;
    }
  };

  const acc = P.weight;

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      {/* ── Header ──────────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={10}
          style={[styles.backBtn, { backgroundColor: P.card, borderColor: P.cardEdge }]}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={20} color={P.text} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={[styles.eyebrow, { color: P.textFaint }]}>BODY METRICS</Text>
          <Text style={[styles.title, { color: P.text }]}>
            Weight<Text style={{ color: acc }}>.</Text>
          </Text>
        </View>

      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Graph card ──────────────────────────────────────────── */}
        <GradientCard
          variant="weight"
          palette={P}
          delay={60}
          corner="top-right"
          style={{ marginTop: 4 }}
          contentStyle={{ padding: 24, borderRadius: 24 }}
        >
          <View style={styles.currentBlock}>
            <Text style={[styles.currentLabel, { color: P.textDim }]}>{currentLabel}</Text>
            <Text style={[styles.currentValue, { color: P.text }]}>
              {currentKg !== null ? toDisplayWeight(currentKg).toFixed(1) : '0.0'}
              <Text style={[styles.currentUnit, { color: P.textFaint }]}> {unit}</Text>
            </Text>
            <Text style={[styles.currentMeta, { color: P.textFaint }]}>
              {since ? `Logged ${since}` : 'From your profile. Log a weigh-in to start your trend.'}
            </Text>
            {trend ? (
              <View style={[styles.trendPill, { backgroundColor: `${trend.color}1F` }]}>
                <Ionicons
                  name={trend.dir === 'down' ? 'trending-down' : trend.dir === 'up' ? 'trending-up' : 'remove'}
                  size={15}
                  color={trend.color}
                />
                <Text style={[styles.trendText, { color: trend.color }]}>{trend.text}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.cardLabelRow}>
            <View style={[styles.labelPuck, { backgroundColor: acc + '22' }]}>
              <Ionicons name="trending-up-outline" size={13} color={acc} />
            </View>
            <Text style={[styles.cardLabel, { color: P.textFaint }]}>WEIGHT TREND</Text>
          </View>

          <WeightTrendChart entries={entries} accent={acc} palette={P} baseline={chartBaseline} unit={unit} />
        </GradientCard>

        <View style={{ marginTop: 16 }}>
          <PrimaryButton
            label="Log today's weight"
            icon="add"
            onPress={() => setSheetOpen(true)}
            accent={acc}
          />
        </View>
      </ScrollView>

      <WeighInSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onLog={handleLog}
        unit={unit}
        entries={entries}
        fallbackKg={profile?.weightKg ?? null}
        start={chartBaseline ?? (entries.length ? entries[entries.length - 1] : null)}
      />
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingBottom: 16,
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.8, marginBottom: 2 },
  title:   { fontSize: 24, fontWeight: '800', letterSpacing: -0.6 },


  currentBlock: { marginBottom: 20 },
  currentLabel: { fontSize: 13, fontWeight: '600' },
  currentValue: {
    fontFamily: 'BarlowCondensed_800ExtraBold',
    fontSize: 52,
    lineHeight: 58,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  currentUnit: { fontFamily: undefined, fontSize: 18, fontWeight: '600', letterSpacing: 0 },
  currentMeta: { fontSize: 13, fontWeight: '500' },
  trendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    marginTop: 10,
  },
  trendText: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  cardLabelRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16,
  },
  labelPuck: {
    width: 24, height: 24, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center',
  },
  cardLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1.6, flex: 1 },




});
