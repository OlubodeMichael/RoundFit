import { useMemo, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useSheetColors } from '@/components/ui/sheet-kit';
import { useUnits } from '@/hooks/use-units';
import { AppModal } from '@/components/ui/AppModal';
import { getBurnCatalogEntries } from '@/config/workout-catalog';
import {
  catalogEntryToBurnActivity,
  computeDurationMinutes,
  formatDurationLabel,
  type BurnActivityShape,
} from '@/utils/burn-prescription';

/** @deprecated Use `WorkoutCatalogEntry` from `@/config/workout-catalog` instead. */
export type BurnActivity = BurnActivityShape;

export {
  computeDurationMinutes,
  formatDurationLabel,
} from '@/utils/burn-prescription';

/** @deprecated Use `getBurnCatalogEntries()` instead. */
export const BURN_ACTIVITIES: BurnActivity[] = getBurnCatalogEntries().map(catalogEntryToBurnActivity);

export function formatActivityPrescription(activity: BurnActivity, minutes: number) {
  return `${activity.verb} ${formatDurationLabel(minutes)}`;
}

// ─── BurnActivityPicker ─────────────────────────────────────────────────────
/** @deprecated Use `WorkoutLauncher` with `intent="burn"` instead. */

export type BurnActivityPickerProps = {
  visible:        boolean;
  onClose:        () => void;
  caloriesToBurn: number;
  weightKg:       number;
  currentId?:     string;
  activities?:    BurnActivity[];
  onSelect:       (activity: BurnActivity, durationMinutes: number) => void;
};

// Curved list geometry: rows bend away toward the top and bottom edges.
const ROW_H = 64;
const ROW_GAP = 8;
const STEP = ROW_H + ROW_GAP;
const LIST_H = STEP * 5;
const EDGE_PAD = Math.round(LIST_H * 0.22 - ROW_H / 2);

function intensity(met: number): { label: string; level: 1 | 2 | 3 } {
  if (met >= 8) return { label: 'Vigorous', level: 3 };
  if (met >= 5) return { label: 'Moderate', level: 2 };
  return { label: 'Light', level: 1 };
}

export function BurnActivityPicker({
  visible,
  onClose,
  caloriesToBurn,
  weightKg,
  currentId,
  activities = BURN_ACTIVITIES,
  onSelect,
}: BurnActivityPickerProps) {
  const C = useSheetColors();
  const units = useUnits();
  const scrollY = useRef(new Animated.Value(0)).current;

  // Fastest first: the quickest way to burn it off is the most useful answer.
  const rows = useMemo(
    () => activities
      .map(a => ({ ...a, minutes: computeDurationMinutes(a.met, weightKg, caloriesToBurn) }))
      .sort((a, b) => (a.minutes || Infinity) - (b.minutes || Infinity)),
    [activities, caloriesToBurn, weightKg],
  );
  const longest = Math.max(1, ...rows.map(r => r.minutes));

  const calLabel = Math.round(caloriesToBurn).toLocaleString();
  const weightLabel = weightKg
    ? `${Math.round(units.toDisplayWeight(weightKg))} ${units.weightUnit}`
    : null;

  return (
    <AppModal visible={visible} onClose={onClose} title="Burn it off" sheetHeight="auto" openAnimation="spring">
      {/* ── Summary ─────────────────────────────────────────────────────── */}
      <View style={s.header}>
        <Text style={[s.eyebrow, { color: C.secondary }]}>To burn</Text>
        <View style={s.valueRow}>
          <Text style={[s.heroNum, { color: C.label }]}>{calLabel}</Text>
          <Text style={[s.heroUnit, { color: C.secondary }]}>kcal</Text>
        </View>
        {weightLabel && (
          <View style={[s.pill, { backgroundColor: C.track }]}>
            <Ionicons name="scale-outline" size={15} color={C.secondary} />
            <Text style={[s.pillText, { color: C.label }]}>Timed for {weightLabel}</Text>
          </View>
        )}
      </View>

      {/* ── Curved activity list ─────────────────────────────────────────── */}
      <Animated.ScrollView
        style={s.list}
        contentContainerStyle={s.listContent}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true })}
      >
        {rows.map((a, i) => {
          const active   = a.id === currentId;
          const disabled = a.minutes === 0;
          const level    = intensity(a.met);

          // Where this row's centre sits in the viewport for a given scroll.
          const centre = EDGE_PAD + i * STEP + ROW_H / 2;
          const input = [centre - LIST_H, centre - LIST_H * 0.78, centre - LIST_H * 0.22, centre];
          const curve = {
            opacity: scrollY.interpolate({ inputRange: input, outputRange: [0.35, 1, 1, 0.35], extrapolate: 'clamp' }),
            transform: [
              { perspective: 800 },
              { rotateX: scrollY.interpolate({ inputRange: input, outputRange: ['-32deg', '0deg', '0deg', '32deg'], extrapolate: 'clamp' }) },
              { scale: scrollY.interpolate({ inputRange: input, outputRange: [0.86, 1, 1, 0.86], extrapolate: 'clamp' }) },
            ],
          };

          return (
            <Animated.View key={a.id} style={curve}>
              <Pressable
                disabled={disabled}
                onPress={() => {
                  void Haptics.selectionAsync();
                  onSelect(a, a.minutes);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled }}
                accessibilityLabel={`${a.label}, ${level.label} intensity, ${a.minutes} minutes`}
                style={({ pressed }) => [
                  s.row,
                  { backgroundColor: C.track, borderColor: active ? C.accent : 'transparent' },
                  pressed && !disabled && s.rowPressed,
                  disabled && s.rowDisabled,
                ]}
              >
                <View style={[s.iconTile, { backgroundColor: C.raised }]}>
                  <Ionicons name={a.icon} size={19} color={C.label} />
                </View>

                <View style={s.rowMeta}>
                  <View style={s.labelRow}>
                    <Text style={[s.rowLabel, { color: C.label }]} numberOfLines={1}>{a.label}</Text>
                    {i === 0 && !disabled && (
                      <View style={[s.fastPill, { backgroundColor: `${C.accent}24` }]}>
                        <Text style={[s.fastText, { color: C.accent }]}>Fastest</Text>
                      </View>
                    )}
                  </View>
                  <View style={s.intensityRow}>
                    {[1, 2, 3].map(n => (
                      <View
                        key={n}
                        style={[s.intensityBar, { height: 4 + n * 3, backgroundColor: n <= level.level ? C.label : C.hair }]}
                      />
                    ))}
                    <Text style={[s.intensityText, { color: C.secondary }]}>
                      {active ? 'Current pick' : level.label}
                    </Text>
                  </View>
                </View>

                <View style={s.timeCol}>
                  <Text style={[s.rowMins, { color: C.label }]}>
                    {a.minutes}
                    <Text style={[s.rowMinsUnit, { color: C.secondary }]}> min</Text>
                  </Text>
                  <View style={[s.timeTrack, { backgroundColor: C.hair }]}>
                    <View style={[s.timeFill, { width: `${(a.minutes / longest) * 100}%`, backgroundColor: C.label }]} />
                  </View>
                </View>
              </Pressable>
            </Animated.View>
          );
        })}
      </Animated.ScrollView>
    </AppModal>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  header: { paddingHorizontal: 22, paddingBottom: 10 },
  eyebrow: { fontSize: 15, fontWeight: '500' },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 2 },
  heroNum: {
    fontSize: 64,
    fontWeight: '600',
    letterSpacing: -2.2,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  heroUnit: { fontSize: 22, fontWeight: '500', marginLeft: 4, marginBottom: 10 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    marginTop: 8,
  },
  pillText: { fontSize: 15, fontWeight: '500', fontVariant: ['tabular-nums'] },

  list: { height: LIST_H, flexGrow: 0 },
  listContent: { paddingHorizontal: 20, paddingVertical: EDGE_PAD, gap: ROW_GAP },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: ROW_H,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 2,
  },
  rowPressed: { transform: [{ scale: 0.98 }], opacity: 0.85 },
  rowDisabled: { opacity: 0.4 },
  iconTile: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  rowMeta: { flex: 1, gap: 5 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { flexShrink: 1, fontSize: 17, fontWeight: '500', letterSpacing: -0.4 },
  fastPill: { height: 20, paddingHorizontal: 8, borderRadius: 10, justifyContent: 'center' },
  fastText: { fontSize: 11, fontWeight: '700', letterSpacing: 0.3 },
  intensityRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  intensityBar: { width: 4, borderRadius: 2 },
  intensityText: { fontSize: 13, fontWeight: '500', marginLeft: 4 },
  timeCol: { alignItems: 'flex-end', gap: 6, width: 72 },
  rowMins: { fontSize: 20, fontWeight: '600', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  rowMinsUnit: { fontSize: 13, fontWeight: '600', letterSpacing: 0 },
  timeTrack: { width: '100%', height: 4, borderRadius: 2, overflow: 'hidden' },
  timeFill: { height: '100%', borderRadius: 2 },
});
