import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { calculateMacros, minimumCalorieBudget, type NutritionInput } from '@/utils/nutrition';

const BG = '#F2F2F7';
const CARD = '#FFFFFF';
const LABEL = '#000000';
const SECONDARY = '#6E6E73';
const SEPARATOR = 'rgba(60,60,67,0.18)';
const TINT = '#000000';

const CALORIE_STEP = 50;
const CALORIE_MAX = 5000;
const PROTEIN_STEP = 5;
const PROTEIN_MIN = 40;
const PROTEIN_MAX = 300;

export interface EditableTargets {
  calorieBudget: number;
  proteinTarget: number;
}

interface Props {
  visible: boolean;
  input: NutritionInput;
  current: EditableTargets;
  recommended: EditableTargets;
  onCancel: () => void;
  onSave: (targets: EditableTargets) => void;
}

function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

/** iOS-style bottom sheet for editing the calorie and protein targets. */
export function EditTargetsSheet({ visible, input, current, recommended, onCancel, onSave }: Props) {
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  const [draft, setDraft] = useState<EditableTargets>(current);

  const backdrop = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(600)).current;

  const calorieMin = minimumCalorieBudget(input.sex);

  useEffect(() => {
    if (visible) {
      setDraft(current);
      setMounted(true);
      backdrop.setValue(0);
      sheetY.setValue(600);
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(sheetY, { toValue: 0, damping: 22, stiffness: 220, mass: 0.9, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(sheetY, { toValue: 600, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      ]).start(() => setMounted(false));
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const macros = useMemo(
    () => calculateMacros(input, draft.calorieBudget, draft.proteinTarget),
    [input, draft.calorieBudget, draft.proteinTarget],
  );

  const isRecommended =
    draft.calorieBudget === recommended.calorieBudget &&
    draft.proteinTarget === recommended.proteinTarget;

  const step = (field: keyof EditableTargets, dir: 1 | -1) => {
    setDraft((prev) => {
      const next =
        field === 'calorieBudget'
          ? clamp(prev.calorieBudget + dir * CALORIE_STEP, calorieMin, CALORIE_MAX)
          : clamp(prev.proteinTarget + dir * PROTEIN_STEP, PROTEIN_MIN, PROTEIN_MAX);
      if (next !== prev[field]) Haptics.selectionAsync().catch(() => {});
      return { ...prev, [field]: next };
    });
  };

  if (!mounted) return null;

  return (
    <Modal transparent visible={mounted} animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View style={[s.backdrop, { opacity: backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
      </Animated.View>

      <Animated.View
        style={[s.sheet, { paddingBottom: insets.bottom + 16, transform: [{ translateY: sheetY }] }]}
        accessibilityViewIsModal
      >
        <View style={s.grabber} />

        <View style={s.navBar}>
          <TouchableOpacity onPress={onCancel} hitSlop={10} accessibilityRole="button">
            <Text style={s.navAction}>Cancel</Text>
          </TouchableOpacity>
          <Text style={s.navTitle} accessibilityRole="header">Daily Targets</Text>
          <TouchableOpacity
            onPress={() => {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
              // Save the protein actually shown (after the 35% cap), not the raw draft.
              onSave({ calorieBudget: draft.calorieBudget, proteinTarget: macros.proteinG });
            }}
            hitSlop={10}
            accessibilityRole="button"
          >
            <Text style={[s.navAction, s.navDone]}>Done</Text>
          </TouchableOpacity>
        </View>

        <View style={s.card}>
          <StepperRow
            icon="fire"
            tint="#FF3B30"
            label="Calories"
            value={formatThousands(draft.calorieBudget)}
            unit="kcal"
            canDecrease={draft.calorieBudget > calorieMin}
            canIncrease={draft.calorieBudget < CALORIE_MAX}
            onDecrease={() => step('calorieBudget', -1)}
            onIncrease={() => step('calorieBudget', 1)}
          />
          <View style={s.separator} />
          <StepperRow
            icon="food-drumstick"
            tint="#34C759"
            label="Protein"
            value={String(macros.proteinG)}
            unit="g"
            canDecrease={draft.proteinTarget > PROTEIN_MIN}
            canIncrease={draft.proteinTarget < PROTEIN_MAX && macros.proteinG >= draft.proteinTarget}
            onDecrease={() => step('proteinTarget', -1)}
            onIncrease={() => step('proteinTarget', 1)}
          />
        </View>
        <Text style={s.footer}>
          {draft.calorieBudget <= calorieMin
            ? `${formatThousands(calorieMin)} kcal is the lowest safe daily target.`
            : macros.proteinG < draft.proteinTarget
              ? 'Protein is capped at 35% of your calories.'
              : 'Changes apply from today. You can edit them later in Profile.'}
        </Text>

        <Text style={s.sectionHeader}>ADJUSTS AUTOMATICALLY</Text>
        <View style={s.card}>
          <ReadOnlyRow icon="bread-slice" tint="#FFCC00" label="Carbs" value={`${macros.carbsG}`} unit="g" />
          <View style={s.separator} />
          <ReadOnlyRow icon="peanut" tint="#AF52DE" label="Fat" value={`${macros.fatG}`} unit="g" />
        </View>

        <TouchableOpacity
          style={s.resetBtn}
          disabled={isRecommended}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setDraft(recommended);
          }}
          accessibilityRole="button"
        >
          <Text style={[s.resetText, isRecommended && s.resetTextDisabled]}>Reset to Recommended</Text>
        </TouchableOpacity>
      </Animated.View>
    </Modal>
  );
}

function StepperRow({
  icon, tint, label, value, unit, canDecrease, canIncrease, onDecrease, onIncrease,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  tint: string;
  label: string;
  value: string;
  unit: string;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const bump = useRef(new Animated.Value(1)).current;
  const prev = useRef(value);

  useEffect(() => {
    if (prev.current === value) return;
    prev.current = value;
    bump.setValue(0.9);
    Animated.spring(bump, { toValue: 1, damping: 9, stiffness: 320, useNativeDriver: true }).start();
  }, [value, bump]);

  return (
    <View style={s.row}>
      <View style={[s.iconTile, { backgroundColor: tint }]}>
        <MaterialCommunityIcons name={icon} size={17} color="#FFFFFF" />
      </View>
      <View style={s.rowCopy}>
        <Text style={s.rowLabel}>{label}</Text>
        <Animated.Text style={[s.rowValue, { transform: [{ scale: bump }] }]}>
          {value}
          <Text style={s.rowUnit}> {unit}</Text>
        </Animated.Text>
      </View>
      <View style={s.stepper} accessibilityRole="adjustable" accessibilityLabel={`${label}, ${value} ${unit}`}>
        <TouchableOpacity
          style={s.stepperBtn}
          onPress={onDecrease}
          disabled={!canDecrease}
          accessibilityLabel={`Decrease ${label}`}
        >
          <Ionicons name="remove" size={20} color={canDecrease ? LABEL : '#C7C7CC'} />
        </TouchableOpacity>
        <View style={s.stepperDivider} />
        <TouchableOpacity
          style={s.stepperBtn}
          onPress={onIncrease}
          disabled={!canIncrease}
          accessibilityLabel={`Increase ${label}`}
        >
          <Ionicons name="add" size={20} color={canIncrease ? LABEL : '#C7C7CC'} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ReadOnlyRow({
  icon, tint, label, value, unit,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  tint: string;
  label: string;
  value: string;
  unit: string;
}) {
  return (
    <View style={[s.row, s.rowCompact]}>
      <View style={[s.iconTile, { backgroundColor: tint }]}>
        <MaterialCommunityIcons name={icon} size={17} color="#FFFFFF" />
      </View>
      <Text style={[s.rowLabel, { flex: 1 }]}>{label}</Text>
      <Text style={s.readOnlyValue}>
        {value}
        <Text style={s.rowUnit}> {unit}</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: BG,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 16,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(60,60,67,0.3)',
    marginTop: 6,
  },
  navBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 6,
  },
  navTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4, color: LABEL },
  navAction: { fontSize: 17, letterSpacing: -0.4, color: TINT },
  navDone: { fontWeight: '600' },

  sectionHeader: { fontSize: 13, color: SECONDARY, marginLeft: 16, marginTop: 22, marginBottom: 7 },
  card: { backgroundColor: CARD, borderRadius: 12, overflow: 'hidden' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 },
  rowCompact: { minHeight: 48 },
  iconTile: { width: 29, height: 29, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowLabel: { fontSize: 15, letterSpacing: -0.2, color: SECONDARY },
  rowValue: {
    alignSelf: 'flex-start',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: LABEL,
    fontVariant: ['tabular-nums'],
  },
  readOnlyValue: { fontSize: 17, fontWeight: '600', color: LABEL, fontVariant: ['tabular-nums'] },
  rowUnit: { fontSize: 15, fontWeight: '400', color: SECONDARY },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: SEPARATOR, marginLeft: 57 },

  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(118,118,128,0.12)',
    borderRadius: 9,
    height: 34,
  },
  stepperBtn: { width: 46, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepperDivider: { width: StyleSheet.hairlineWidth, height: 18, backgroundColor: 'rgba(60,60,67,0.3)' },

  footer: { fontSize: 13, lineHeight: 18, color: SECONDARY, marginTop: 8, marginHorizontal: 16 },
  resetBtn: { alignSelf: 'center', paddingVertical: 14, marginTop: 10 },
  resetText: { fontSize: 17, letterSpacing: -0.4, color: TINT },
  resetTextDisabled: { color: '#C7C7CC' },
});
