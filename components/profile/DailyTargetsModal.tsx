import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import {
  SheetButton,
  SheetDivider,
  SheetGroup,
  useSheetColors,
  type SheetColors,
} from '@/components/ui/sheet-kit';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/use-profile';
import { resolveProteinTargetG } from '@/utils/nutrition';
import { setLocalTargets } from '@/utils/local-targets';
import { notifyTodayTargetsChanged } from '@/utils/today-sync';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const SLEEP_KEY = '@roundfit/sleep_target_hours';
const STEPS_KEY = '@roundfit/steps_target';

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

// ── TargetRow ──────────────────────────────────────────────────────────────

interface TargetRowProps {
  icon:        IoniconsName;
  iconBg:      string;
  label:       string;
  value:       string;
  unit:        string;
  onIncrement: () => void;
  onDecrement: () => void;
  C:           SheetColors;
}

function StepBtn({
  icon, onPress, label, C,
}: { icon: 'add' | 'remove'; onPress: () => void; label: string; C: SheetColors }) {
  return (
    <Pressable
      onPress={() => { void Haptics.selectionAsync(); onPress(); }}
      hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [tr.stepBtn, pressed && { backgroundColor: C.hair }]}
    >
      <Ionicons name={icon} size={20} color={C.label} />
    </Pressable>
  );
}

function TargetRow({ icon, iconBg, label, value, unit, onIncrement, onDecrement, C }: TargetRowProps) {
  return (
    <View style={tr.row} accessibilityLabel={`${label}, ${value} ${unit}`}>
      <View style={[tr.tile, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={17} color="#FFFFFF" />
      </View>
      <View style={tr.copy}>
        <Text style={[tr.label, { color: C.secondary }]}>{label}</Text>
        <Text style={[tr.value, { color: C.label }]}>
          {value}
          <Text style={[tr.unit, { color: C.secondary }]}> {unit}</Text>
        </Text>
      </View>
      <View style={[tr.stepper, { backgroundColor: C.raised }]}>
        <StepBtn icon="remove" onPress={onDecrement} label={`Decrease ${label.toLowerCase()}`} C={C} />
        <View style={[tr.stepDivider, { backgroundColor: C.hair }]} />
        <StepBtn icon="add" onPress={onIncrement} label={`Increase ${label.toLowerCase()}`} C={C} />
      </View>
    </View>
  );
}

const tr = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  tile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 1 },
  label: { fontSize: 13, fontWeight: '500' },
  value: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  unit: { fontSize: 15, fontWeight: '500', letterSpacing: 0 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, overflow: 'hidden' },
  stepBtn: { width: 46, height: 36, alignItems: 'center', justifyContent: 'center' },
  stepDivider: { width: StyleSheet.hairlineWidth, height: 18 },
});

// ── Modal ────────────────────────────────────────────────────────────────────

export interface DailyTargetsModalProps {
  visible: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export function DailyTargetsModal({ visible, onClose, onSaved }: DailyTargetsModalProps) {
  const C = useSheetColors();
  const { profile, updateProfile } = useProfile();
  const toast = useToast();

  const tdee = profile?.tdee ?? profile?.calorieBudget ?? 2000;

  // Effective protein target = manual value if set, else the goal-aware calc —
  // same source of truth the home screen uses, so the two always agree.
  const proteinDefault = profile
    ? resolveProteinTargetG(
        {
          sex:           profile.sex,
          age:           profile.age,
          heightCm:      profile.heightCm,
          weightKg:      profile.weightKg,
          activityLevel: profile.activityLevel,
          goal:          profile.goal,
        },
        profile.proteinTarget,
      )
    : 140;

  const [calories,      setCalories]      = useState<number>(profile?.calorieBudget ?? tdee);
  const [protein,       setProtein]       = useState<number>(proteinDefault);
  const [sleep,         setSleep]         = useState<number>(8);
  const [steps,         setSteps]         = useState<number>(10000);
  const [water,         setWater]         = useState<number>(profile?.waterGoalMl ?? 2000);
  const [savedSleep,    setSavedSleep]    = useState<number>(8);
  const [savedSteps,    setSavedSteps]    = useState<number>(10000);
  const [saving,        setSaving]        = useState(false);
  const [loaded,        setLoaded]        = useState(false);

  useEffect(() => {
    if (!visible) setLoaded(false);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      const [sleepRaw, stepsRaw] = await Promise.all([
        AsyncStorage.getItem(SLEEP_KEY),
        AsyncStorage.getItem(STEPS_KEY),
      ]);
      const sleepVal = profile?.sleepTarget
        ?? (sleepRaw !== null ? parseFloat(sleepRaw) : 8);
      const stepsVal = profile?.stepsTarget
        ?? (stepsRaw !== null ? parseInt(stepsRaw, 10) : 10000);
      setCalories(profile?.calorieBudget ?? profile?.tdee ?? 2000);
      setProtein(proteinDefault);
      setWater(profile?.waterGoalMl ?? 2000);
      setSleep(sleepVal);
      setSteps(stepsVal);
      setSavedSleep(sleepVal);
      setSavedSteps(stepsVal);
      setLoaded(true);
    })();
  }, [visible, proteinDefault, profile?.calorieBudget, profile?.stepsTarget, profile?.sleepTarget, profile?.tdee, profile?.waterGoalMl]);

  const originalCalories = profile?.calorieBudget ?? tdee;
  const originalWater    = profile?.waterGoalMl ?? 2000;
  const isDirty = loaded && (
    calories !== originalCalories ||
    protein  !== proteinDefault   ||
    sleep    !== savedSleep       ||
    steps    !== savedSteps       ||
    water    !== originalWater
  );

  async function handleSave() {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await updateProfile({ calorieBudget: calories, proteinTarget: protein, stepsTarget: steps, sleepTarget: sleep, waterGoalMl: water });
      if (!saved) {
        toast.error('Could not save targets', 'Please try again.');
        return;
      }
      await setLocalTargets(sleep, steps);
      notifyTodayTargetsChanged();
      toast.success('Targets saved', 'Your daily goals were updated.');
      onSaved?.();
      onClose();
    } catch {
      toast.error('Could not save targets', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  const calorieHint = profile?.tdee
    ? `Calculated goal: ${profile.tdee.toLocaleString()} kcal based on your profile`
    : undefined;

  const calorieDisplay = calories.toLocaleString();
  const proteinDisplay = String(protein);
  const sleepDisplay   = sleep.toFixed(1);
  const stepsDisplay   = steps.toLocaleString();
  const waterDisplay   = (water / 1000).toFixed(2).replace(/0$/, '').replace(/\.$/, '.0');
  const waterUnit      = 'L';

  if (!loaded) {
    return (
      <AppModal visible={visible} onClose={onClose} title="Daily targets" sheetHeight="auto" dismissGestureArea="sheet">
        <View style={s.loadingWrap}>
          <ActivityIndicator color={C.secondary} />
        </View>
      </AppModal>
    );
  }

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Daily targets"
      sheetHeight="auto"
      dismissGestureArea="sheet"
    >
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        <SheetGroup>
          <TargetRow
            icon="flame"
            iconBg="#FF9500"
            label="Calories"
            value={calorieDisplay}
            unit="kcal"
            onIncrement={() => setCalories(c => clamp(c + 50, 1200, 5000))}
            onDecrement={() => setCalories(c => clamp(c - 50, 1200, 5000))}
            C={C}
          />
          <SheetDivider inset={58} />
          <TargetRow
            icon="barbell"
            iconBg="#FF2D55"
            label="Protein"
            value={proteinDisplay}
            unit="g"
            onIncrement={() => setProtein(p => clamp(p + 5, 30, 400))}
            onDecrement={() => setProtein(p => clamp(p - 5, 30, 400))}
            C={C}
          />
          <SheetDivider inset={58} />
          <TargetRow
            icon="water"
            iconBg="#32ADE6"
            label="Water"
            value={waterDisplay}
            unit={waterUnit}
            onIncrement={() => setWater(w => clamp(w + 250, 500, 6000))}
            onDecrement={() => setWater(w => clamp(w - 250, 500, 6000))}
            C={C}
          />
          <SheetDivider inset={58} />
          <TargetRow
            icon="footsteps"
            iconBg="#34C759"
            label="Steps"
            value={stepsDisplay}
            unit="steps"
            onIncrement={() => setSteps(s => clamp(s + 500, 1000, 30000))}
            onDecrement={() => setSteps(s => clamp(s - 500, 1000, 30000))}
            C={C}
          />
          <SheetDivider inset={58} />
          <TargetRow
            icon="moon"
            iconBg="#5856D6"
            label="Sleep"
            value={sleepDisplay}
            unit="hours"
            onIncrement={() => setSleep(s => clamp(Math.round((s + 0.5) * 2) / 2, 4, 12))}
            onDecrement={() => setSleep(s => clamp(Math.round((s - 0.5) * 2) / 2, 4, 12))}
            C={C}
          />
        </SheetGroup>

        <Text style={[s.footerNote, { color: C.secondary }]}>
          {calorieHint ? `${calorieHint}. ` : ''}Targets guide your progress; they are not hard limits.
        </Text>
      </ScrollView>

      <View style={s.footer}>
        <SheetButton label="Save targets" onPress={handleSave} disabled={!isDirty} loading={saving} />
      </View>
    </AppModal>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  loadingWrap: { alignItems: 'center', justifyContent: 'center', height: 200 },
  scrollView: { flexGrow: 0, flexShrink: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 8 },
  footerNote: { fontSize: 13, lineHeight: 18, marginTop: 10, paddingHorizontal: 4 },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
