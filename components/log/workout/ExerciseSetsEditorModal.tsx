import Ionicons from '@expo/vector-icons/Ionicons';
import { posthog } from '@/lib/posthog';
import * as Haptics from 'expo-haptics';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Platform,
  UIManager,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, useSheetColors, type SheetColors } from '@/components/ui/sheet-kit';
import { LB_PER_KG } from '@/utils/body-units';

export type SetWeightUnit = 'kg' | 'lb';

export interface ExerciseSetDraft {
  id: string;
  reps: string;
  weight: string;
  /** Unit `weight` was entered in. Missing = the user's profile unit. */
  unit?: SetWeightUnit;
}

interface ExerciseSetsEditorModalProps {
  visible: boolean;
  exercise: string;
  sets: ExerciseSetDraft[];
  weightUnit: SetWeightUnit;
  onChange: (sets: ExerciseSetDraft[]) => void;
  onClose: () => void;
}

let nextSetId = 0;

export function createExerciseSetDraft(): ExerciseSetDraft {
  nextSetId += 1;
  return { id: `set-${Date.now()}-${nextSetId}`, reps: '', weight: '' };
}

// ── Wheel options ──────────────────────────────────────────────────────────

const ITEM_H = 46;
const RULE_H = 3;
const VISIBLE = 7; // rows shown; the middle one is selected
const WHEEL_H = ITEM_H * VISIBLE;
const PAD = ITEM_H * Math.floor(VISIBLE / 2);

/**
 * 3D drum: each row is a face of a cylinder. A row d steps from the selection
 * is rotated d * STEP_DEG around the x axis and pulled toward the centre so it
 * sits where the cylinder's surface projects (R * sin), like the iOS picker.
 */
const STEP_DEG = 18;
const DRUM_R = ITEM_H / ((STEP_DEG * Math.PI) / 180);
const DRUM_STEPS = [-3, -2, -1, 0, 1, 2, 3];
const DRUM_ANGLE = DRUM_STEPS.map((d) => `${d * STEP_DEG}deg`); // rows above tilt their top edge away
const DRUM_SHIFT = DRUM_STEPS.map((d) => {
  // d > 0: item is above the selection (scrolled past), so it moves down toward centre.
  const flat = d * ITEM_H;
  const projected = DRUM_R * Math.sin((d * STEP_DEG * Math.PI) / 180);
  return flat - projected;
});
const DRUM_OPACITY = [0.18, 0.3, 0.48, 1, 0.48, 0.3, 0.18];
/** Selected value reads big; neighbours step down like the reference drum. */
const DRUM_SCALE = [0.62, 0.7, 0.8, 1, 0.8, 0.7, 0.62];
const MAX_REPS = 100;
const REP_VALUES = Array.from({ length: MAX_REPS }, (_, i) => i + 1);
const REP_OPTIONS = REP_VALUES.map(String);

/** Plate-friendly steps: 0.5 kg up to 300 kg, 1 lb up to 660 lb. Index 0 = bodyweight. */
const WEIGHT_STEP: Record<SetWeightUnit, number> = { kg: 0.5, lb: 1 };
const WEIGHT_MAX: Record<SetWeightUnit, number> = { kg: 300, lb: 660 };

function weightValues(unit: SetWeightUnit): number[] {
  const step = WEIGHT_STEP[unit];
  const count = Math.round(WEIGHT_MAX[unit] / step) + 1;
  return Array.from({ length: count }, (_, i) => Math.round(i * step * 10) / 10);
}

function formatWeight(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

const DEFAULT_REPS = 10;
/** Empty Olympic bar: the fallback start for any lift not listed below. */
const DEFAULT_WEIGHT: Record<SetWeightUnit, number> = { kg: 20, lb: 45 };

/**
 * Typical starting loads so the wheel opens near a real working weight instead
 * of the bottom of the range. Matched by keyword, first hit wins.
 */
const STARTING_WEIGHTS: { match: RegExp; lb: number; kg: number }[] = [
  { match: /deadlift/i,                lb: 135, kg: 60 },
  { match: /squat/i,                   lb: 135, kg: 60 },
  { match: /bench/i,                   lb: 135, kg: 60 },
  { match: /overhead|shoulder press|military/i, lb: 95, kg: 40 },
  { match: /row/i,                     lb: 95,  kg: 40 },
];

function startingWeight(exercise: string, unit: SetWeightUnit): number {
  const hit = STARTING_WEIGHTS.find((w) => w.match.test(exercise));
  return hit ? hit[unit] : DEFAULT_WEIGHT[unit];
}

function nearestIndex(values: number[], target: number): number {
  let best = 0;
  let bestDiff = Infinity;
  values.forEach((v, i) => {
    const d = Math.abs(v - target);
    if (d < bestDiff) { bestDiff = d; best = i; }
  });
  return best;
}

/** Convert a weight string between kg and lb, snapped to that unit's wheel step. */
function convertWeight(value: string, from: SetWeightUnit, to: SetWeightUnit): string {
  if (from === to || value.trim() === '') return value;
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return value;
  const converted = to === 'lb' ? n * LB_PER_KG : n / LB_PER_KG;
  const step = WEIGHT_STEP[to];
  return formatWeight(Math.round(converted / step) * step);
}

if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

/** Chips slide into place when a set is added or removed. */
const CHIP_LAYOUT = LayoutAnimation.create(260, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity);

// ── Component ──────────────────────────────────────────────────────────────

export function ExerciseSetsEditorModal({
  visible,
  exercise,
  sets,
  weightUnit,
  onChange,
  onClose,
}: ExerciseSetsEditorModalProps) {
  const C = useSheetColors();
  // Defaults to the profile unit; a per-exercise switch is stored on the sets.
  const activeUnit: SetWeightUnit = sets[0]?.unit ?? weightUnit;
  const weights = useMemo(() => weightValues(activeUnit), [activeUnit]);
  const weightOptions = useMemo(
    () => weights.map((w) => (w === 0 ? 'Body' : formatWeight(w))),
    [weights],
  );

  const [selectedId, setSelectedId] = useState<string | null>(sets[0]?.id ?? null);
  const selectedIndex = Math.max(0, sets.findIndex((s) => s.id === selectedId));
  const selected = sets[selectedIndex];

  const chipScrollRef = useRef<ScrollView>(null);
  // Wheels slide in from the side of the set you came from.
  const panelAnim = useRef(new Animated.Value(1)).current;
  const panelDir = useRef(1);
  const prevSelectedIndex = useRef(selectedIndex);
  useEffect(() => {
    panelDir.current = selectedIndex >= prevSelectedIndex.current ? 1 : -1;
    prevSelectedIndex.current = selectedIndex;
    panelAnim.setValue(0);
    Animated.spring(panelAnim, {
      toValue: 1,
      damping: 18,
      stiffness: 220,
      mass: 0.8,
      useNativeDriver: true,
    }).start();
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset the selection to the first set each time the sheet opens.
  useEffect(() => {
    if (visible) setSelectedId(sets[0]?.id ?? null);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Empty fields fall back to the previous set, then to sensible defaults.
  const prevSet = sets[selectedIndex - 1];
  const effReps = selected?.reps || prevSet?.reps || String(DEFAULT_REPS);
  const effWeight = selected?.weight || prevSet?.weight || String(startingWeight(exercise, activeUnit));

  // A set that has never been touched gets those values written the moment it
  // is shown, so the wheels and the chip always agree.
  useEffect(() => {
    if (!visible || !selected) return;
    if (selected.reps !== '' && selected.weight !== '') return;
    patch(selected.id, { reps: effReps, weight: effWeight, unit: activeUnit });
  }, [visible, selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  function patch(id: string, next: Partial<ExerciseSetDraft>) {
    onChange(sets.map((s) => (s.id === id ? { ...s, ...next } : s)));
  }

  const repsIndex = nearestIndex(REP_VALUES, parseInt(effReps, 10) || DEFAULT_REPS);
  const weightIndex = nearestIndex(weights, parseFloat(effWeight) || 0);

  const setUnit = (next: SetWeightUnit) => {
    if (next === activeUnit) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    posthog.capture('set_unit_changed', { exercise, unit: next });
    onChange(sets.map((s) => ({
      ...s,
      weight: convertWeight(s.weight, s.unit ?? weightUnit, next),
      unit: next,
    })));
  };

  const addSet = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    LayoutAnimation.configureNext(CHIP_LAYOUT);
    posthog.capture('set_added', { exercise, set_count: sets.length + 1 });
    const last = sets[sets.length - 1];
    // Copy the previous set: most sets repeat the same reps and load.
    const draft: ExerciseSetDraft = {
      ...createExerciseSetDraft(),
      reps: last?.reps ?? '',
      weight: last?.weight ?? '',
      unit: activeUnit,
    };
    onChange([...sets, draft]);
    setSelectedId(draft.id);
    setTimeout(() => chipScrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const removeSelected = () => {
    if (!selected || sets.length === 1) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    LayoutAnimation.configureNext(CHIP_LAYOUT);
    posthog.capture('set_removed', { exercise, set_count: sets.length - 1 });
    const remaining = sets.filter((s) => s.id !== selected.id);
    onChange(remaining);
    setSelectedId(remaining[Math.max(0, selectedIndex - 1)]?.id ?? null);
  };

  const handleDone = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  const repMilestone = (i: number) => (i + 1) % 5 === 0;
  const weightMilestone = (i: number) => weights[i] % (activeUnit === 'lb' ? 5 : 2.5) === 0;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title={exercise}
      sheetHeight="auto"
      openAnimation="spring"
      dismissGestureArea="handle"
    >
      <View style={styles.body}>
        {/* Set chips */}
        <ScrollView
          ref={chipScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={styles.chipScroll}
        >
          {sets.map((s, i) => (
            <SetChip
              key={s.id}
              index={i}
              set={s}
              unit={activeUnit}
              active={s.id === selected?.id}
              onPress={() => { void Haptics.selectionAsync(); setSelectedId(s.id); }}
              C={C}
            />
          ))}
          <Pressable
            onPress={addSet}
            accessibilityRole="button"
            accessibilityLabel="Add set"
            style={({ pressed }) => [styles.addChip, { borderColor: C.hair }, pressed && styles.addChipPressed]}
          >
            <Ionicons name="add" size={18} color={C.label} />
            <Text style={[styles.addChipText, { color: C.label }]}>Add set</Text>
          </Pressable>
        </ScrollView>

        {/* Wheels */}
        {selected && (
          <View style={[styles.panel, { backgroundColor: C.track }]}>
            <View style={styles.colHeaders}>
              <View style={styles.colHeader}>
                <Text style={[styles.colTitle, { color: C.secondary }]}>Reps</Text>
              </View>
              <View style={styles.colHeader}>
                <Text style={[styles.colTitle, { color: C.secondary }]}>Weight</Text>
                <UnitToggle value={activeUnit} onChange={setUnit} C={C} />
              </View>
            </View>

            <Animated.View
              style={[
                styles.wheels,
                {
                  opacity: panelAnim.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }),
                  transform: [{
                    translateX: panelAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [panelDir.current * 24, 0],
                    }),
                  }],
                },
              ]}
            >
              <View style={styles.wheelCol}>
                <Wheel
                  key={`reps-${selected.id}`}
                  options={REP_OPTIONS}
                  index={repsIndex}
                  onChange={(i) => patch(selected.id, { reps: REP_OPTIONS[i], unit: activeUnit })}
                  C={C}
                  label="Reps"
                  isMilestone={repMilestone}
                />
              </View>
              <View style={styles.wheelCol}>
                <Wheel
                  key={`weight-${selected.id}-${activeUnit}`}
                  options={weightOptions}
                  index={weightIndex}
                  onChange={(i) => patch(selected.id, { weight: formatWeight(weights[i]), unit: activeUnit })}
                  C={C}
                  label={`Weight in ${activeUnit}`}
                  isMilestone={weightMilestone}
                />
              </View>
            </Animated.View>
          </View>
        )}

        <Text style={[styles.hint, { color: C.secondary }]}>
          Scroll to set reps and weight. Pick Body for bodyweight moves.
        </Text>

        <View style={styles.footer}>
          {sets.length > 1 && (
            <Pressable
              onPress={removeSelected}
              accessibilityRole="button"
              accessibilityLabel={`Delete set ${selectedIndex + 1}`}
              style={({ pressed }) => [styles.deleteBtn, { backgroundColor: C.track }, pressed && { opacity: 0.6 }]}
            >
              <Ionicons name="trash" size={20} color={C.danger} />
            </Pressable>
          )}
          <SheetButton label="Done" onPress={handleDone} style={styles.done} />
        </View>
      </View>
    </AppModal>
  );
}

// ── Wheel ──────────────────────────────────────────────────────────────────

/**
 * Lightweight snapping wheel. Starts at `index` via contentOffset and seeds the
 * animated scroll value with the same offset, so rows render correctly before
 * the first scroll (react-native-wheely stayed blank until touched).
 */
const Wheel = memo(function Wheel({
  options, index, onChange, C, label, isMilestone,
}: {
  options: string[];
  index: number;
  onChange: (index: number) => void;
  C: SheetColors;
  label: string;
  /** Rows that get a firmer "notch" haptic (every 5 reps, every 5 lb...). */
  isMilestone?: (index: number) => boolean;
}) {
  const rulePulse = useRef(new Animated.Value(1)).current;
  const scrollY = useRef(new Animated.Value(index * ITEM_H)).current;
  const lastIdx = useRef(index);
  const committed = useRef(index);

  const clampIdx = (y: number) => Math.min(options.length - 1, Math.max(0, Math.round(y / ITEM_H)));

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const i = clampIdx(e.nativeEvent.contentOffset.y);
      if (i !== lastIdx.current) {
        lastIdx.current = i;
        if (isMilestone?.(i)) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        else void Haptics.selectionAsync();
      }
    },
  });

  const commit = (y: number) => {
    const i = clampIdx(y);
    if (i !== committed.current) {
      committed.current = i;
      onChange(i);
      // The value has landed: a soft tap and a pulse of the selection rules.
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
      rulePulse.setValue(1);
      Animated.sequence([
        Animated.timing(rulePulse, { toValue: 1.35, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(rulePulse, { toValue: 1, damping: 10, stiffness: 260, useNativeDriver: true }),
      ]).start();
    }
  };

  return (
    <View style={styles.wheel} accessibilityLabel={`${label}, ${options[index]}`} accessibilityRole="adjustable">
      <Animated.FlatList
        data={options}
        keyExtractor={(item, i) => `${i}`}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        // Render around the selected row on open (a plain contentOffset left
        // far rows, e.g. 168 lb, unrendered until the first scroll).
        initialScrollIndex={index}
        contentContainerStyle={{ paddingVertical: PAD }}
        getItemLayout={(_, i) => ({ length: ITEM_H, offset: ITEM_H * i, index: i })}
        initialNumToRender={9}
        windowSize={5}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onMomentumScrollEnd={(e) => commit(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={(e) => {
          // A slow release with no momentum never fires onMomentumScrollEnd.
          if (Math.abs(e.nativeEvent.velocity?.y ?? 0) < 0.05) commit(e.nativeEvent.contentOffset.y);
        }}
        renderItem={({ item, index: i }) => {
          // scrollY - center = how many rows this item sits above (+) or below (-) the selection.
          const center = i * ITEM_H;
          const input = DRUM_STEPS.map((d) => center + d * ITEM_H);
          return (
            <Animated.View
              style={[
                styles.wheelItem,
                {
                  opacity: scrollY.interpolate({ inputRange: input, outputRange: DRUM_OPACITY, extrapolate: 'clamp' }),
                  transform: [
                    { perspective: 700 },
                    { translateY: scrollY.interpolate({ inputRange: input, outputRange: DRUM_SHIFT, extrapolate: 'clamp' }) },
                    { rotateX: scrollY.interpolate({ inputRange: input, outputRange: DRUM_ANGLE, extrapolate: 'clamp' }) },
                    { scale: scrollY.interpolate({ inputRange: input, outputRange: DRUM_SCALE, extrapolate: 'clamp' }) },
                  ],
                },
              ]}
            >
              <Text style={[styles.wheelText, { color: C.label }]}>{item}</Text>
            </Animated.View>
          );
        }}
      />
      {/* Selection frame: an accent rule above and below the chosen value. */}
      <Animated.View
        pointerEvents="none"
        style={[styles.rule, { top: PAD, backgroundColor: C.accent, transform: [{ scaleX: rulePulse }] }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.rule, { top: PAD + ITEM_H - RULE_H, backgroundColor: C.accent, transform: [{ scaleX: rulePulse }] }]}
      />
    </View>
  );
});

// ── Pieces ─────────────────────────────────────────────────────────────────

function SetChip({
  index, set, unit, active, onPress, C,
}: {
  index: number;
  set: ExerciseSetDraft;
  unit: SetWeightUnit;
  active: boolean;
  onPress: () => void;
  C: SheetColors;
}) {
  const w = parseFloat(set.weight);
  const load = !Number.isFinite(w) ? '-' : w === 0 ? 'Body' : `${formatWeight(w)} ${unit}`;
  const summary = set.reps ? `${set.reps} × ${load}` : 'New';

  // Pops in when created, squishes on press, bumps when it becomes the active set.
  const appear = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(appear, { toValue: 1, damping: 14, stiffness: 240, mass: 0.7, useNativeDriver: true }).start();
  }, [appear]);
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) {
      press.setValue(0.9);
      Animated.spring(press, { toValue: 1, damping: 9, stiffness: 300, useNativeDriver: true }).start();
    }
    wasActive.current = active;
  }, [active, press]);
  const springPress = (to: number) =>
    Animated.spring(press, { toValue: to, damping: 15, stiffness: 400, useNativeDriver: true }).start();

  return (
    <Animated.View
      style={{
        opacity: appear,
        transform: [
          { scale: Animated.multiply(press, appear.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] })) },
        ],
      }}
    >
      <Pressable
        onPress={onPress}
        onPressIn={() => springPress(0.94)}
        onPressOut={() => springPress(1)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`Set ${index + 1}, ${set.reps || 0} reps, ${load === 'Body' ? 'bodyweight' : load}`}
        style={[styles.chip, { backgroundColor: active ? C.btn : C.track }]}
      >
        <Text style={[styles.chipIndex, { color: active ? C.btnText : C.secondary }]}>Set {index + 1}</Text>
        <Text
          style={[styles.chipValue, { color: active ? C.btnText : C.label }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
        >
          {summary}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function UnitToggle({
  value, onChange, C,
}: { value: SetWeightUnit; onChange: (u: SetWeightUnit) => void; C: SheetColors }) {
  const pos = useRef(new Animated.Value(value === 'lb' ? 1 : 0)).current;
  useEffect(() => {
    Animated.spring(pos, {
      toValue: value === 'lb' ? 1 : 0,
      damping: 16,
      stiffness: 260,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [value, pos]);

  return (
    <View style={[styles.unitSeg, { backgroundColor: C.hair }]} accessibilityRole="tablist">
      <Animated.View
        pointerEvents="none"
        style={[
          styles.unitThumb,
          { backgroundColor: C.raised },
          { transform: [{ translateX: pos.interpolate({ inputRange: [0, 1], outputRange: [0, UNIT_W + 2] }) }] },
        ]}
      />
      {(['kg', 'lb'] as const).map((u) => {
        const active = value === u;
        return (
          <Pressable
            key={u}
            onPress={() => onChange(u)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={u === 'kg' ? 'Kilograms' : 'Pounds'}
            hitSlop={{ top: 6, bottom: 6 }}
            style={styles.unitPill}
          >
            <Text style={[styles.unitText, { color: active ? C.label : C.secondary }]}>{u}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const UNIT_W = 48;
const UNIT_H = 34;

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, gap: 12 },

  chipScroll: { flexGrow: 0, marginHorizontal: -20 },
  chips: { gap: 8, paddingHorizontal: 20 },
  // Fixed width so chips don't jump as values change (79.5 vs 80).
  chip: { width: 136, height: 52, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center' },
  chipIndex: { fontSize: 12, fontWeight: '500' },
  chipValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  addChip: {
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addChipText: { fontSize: 15, fontWeight: '600' },
  addChipPressed: { opacity: 0.6, transform: [{ scale: 0.96 }] },

  panel: { borderRadius: 20, paddingHorizontal: 8, paddingTop: 12, paddingBottom: 8 },
  colHeaders: { flexDirection: 'row', marginBottom: 4 },
  colHeader: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 40 },
  colTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3 },

  unitSeg: { flexDirection: 'row', borderRadius: 11, padding: 2, gap: 2 },
  unitPill: { width: UNIT_W, height: UNIT_H, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  unitThumb: {
    position: 'absolute', left: 2, top: 2, width: UNIT_W, height: UNIT_H, borderRadius: 9,
    shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  unitText: { fontSize: 16, fontWeight: '700' },

  wheels: { flexDirection: 'row', height: WHEEL_H },
  wheelCol: { flex: 1 },
  wheel: { height: WHEEL_H, overflow: 'hidden' },
  wheelItem: { height: ITEM_H, alignItems: 'center', justifyContent: 'center' },
  wheelText: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  rule: { position: 'absolute', left: '22%', right: '22%', height: RULE_H, borderRadius: RULE_H },

  hint: { fontSize: 13, lineHeight: 18, paddingHorizontal: 4, marginTop: -4 },

  footer: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 4 },
  deleteBtn: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  done: { flex: 1 },
});
