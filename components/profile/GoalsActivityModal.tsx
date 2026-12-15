import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import {
  SheetButton,
  SheetDivider,
  SheetGroup,
  SheetLabel,
  sheetColors,
  type SheetColors,
} from '@/components/ui/sheet-kit';
import { normaliseGoal, type UserProfile } from '@/context/auth-context';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];


type GoalValue = UserProfile['goal'];

/** Ordered goal picks (first = primary). Only the primary reaches the profile. */
const GOALS_KEY = '@roundfit/goals_v1';
type ActivityValue = UserProfile['activityLevel'];

interface GoalOption {
  label: string;
  value: GoalValue;
  icon: IoniconsName;
  color: string;
}

interface ActivityOption {
  label: string;
  sub: string;
  value: ActivityValue;
  icon: IoniconsName;
  bars: 1 | 2 | 3 | 4;
}

const GOAL_OPTIONS: GoalOption[] = [
  { label: 'Lose weight',  value: 'lose_weight',  icon: 'trending-down', color: '#FF9500' },
  { label: 'Build muscle', value: 'build_muscle', icon: 'barbell',       color: '#5856D6' },
  { label: 'Boost energy', value: 'boost_energy', icon: 'flash',         color: '#FFCC00' },
  { label: 'Maintain',     value: 'maintain',     icon: 'pulse',         color: '#34C759' },
];

const ACTIVITY_OPTIONS: ActivityOption[] = [
  { label: 'Sedentary',         sub: 'Little or no exercise', value: 'sedentary',         icon: 'bed-outline',     bars: 1 },
  { label: 'Lightly active',    sub: '1–3 days / week',       value: 'lightly_active',    icon: 'walk-outline',    bars: 2 },
  { label: 'Moderately active', sub: '3–5 days / week',       value: 'moderately_active', icon: 'bicycle-outline', bars: 3 },
  { label: 'Very active',       sub: '6–7 days / week',       value: 'very_active',       icon: 'fitness-outline', bars: 4 },
];

function parseActivity(value: UserProfile['activityLevel'] | undefined): ActivityValue {
  if (
    value === 'sedentary' ||
    value === 'lightly_active' ||
    value === 'moderately_active' ||
    value === 'very_active'
  ) {
    return value;
  }
  return 'lightly_active';
}

function IntensityBars({ count, C }: { count: number; C: SheetColors }) {
  return (
    <View style={s.barsRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[1, 2, 3, 4].map((n) => (
        <View
          key={n}
          style={[
            s.bar,
            { height: 5 + n * 3, backgroundColor: n <= count ? C.label : C.hair },
          ]}
        />
      ))}
    </View>
  );
}

function GoalTile({
  option,
  active,
  primary,
  onPress,
  C,
}: {
  option: GoalOption;
  active: boolean;
  primary: boolean;
  onPress: () => void;
  C: SheetColors;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: active }}
      accessibilityLabel={primary ? `${option.label}, primary goal` : option.label}
      style={({ pressed }) => [
        s.goalTile,
        { backgroundColor: C.track, borderColor: active ? C.label : 'transparent' },
        pressed && s.pressed,
      ]}
    >
      <View style={[s.goalIconWrap, { backgroundColor: option.color }]}>
        <Ionicons name={option.icon} size={17} color="#FFFFFF" />
      </View>
      <View style={s.goalCopy}>
        <Text style={[s.goalLabel, { color: C.label }]} numberOfLines={1}>
          {option.label}
        </Text>
        {primary ? (
          <Text style={[s.goalPrimary, { color: C.accent }]}>Primary</Text>
        ) : null}
      </View>
      {active ? (
        <Ionicons name="checkmark-circle" size={20} color={C.label} />
      ) : (
        <Ionicons name="ellipse-outline" size={20} color={C.tertiary} />
      )}
    </Pressable>
  );
}

function ActivityRow({
  option,
  active,
  onPress,
  C,
}: {
  option: ActivityOption;
  active: boolean;
  onPress: () => void;
  C: SheetColors;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${option.label}, ${option.sub}`}
      style={({ pressed }) => [s.activityRow, pressed && { opacity: 0.6 }]}
    >
      <IntensityBars count={option.bars} C={C} />
      <View style={s.activityCopy}>
        <Text style={[s.activityLabel, { color: C.label }]}>{option.label}</Text>
        <Text style={[s.activitySub, { color: C.secondary }]}>{option.sub}</Text>
      </View>
      {active ? <Ionicons name="checkmark" size={22} color={C.accent} /> : null}
    </Pressable>
  );
}

export interface GoalsActivityModalProps {
  visible: boolean;
  onClose: () => void;
}

export function GoalsActivityModal({ visible, onClose }: GoalsActivityModalProps) {
  const { isDark } = useTheme();
  const C = sheetColors(isDark);
  const { profile, updateProfile } = useProfile();

  const [saving, setSaving] = useState(false);
  const [goals, setGoals] = useState<GoalValue[]>(() => [normaliseGoal(profile?.goal ?? 'maintain')]);
  const [savedGoals, setSavedGoals] = useState<GoalValue[]>(goals);
  const goal = goals[0];
  const [activityLevel, setActivityLevel] = useState<ActivityValue>(() =>
    parseActivity(profile?.activityLevel),
  );

  useEffect(() => {
    if (!visible || !profile) return;
    const primary = normaliseGoal(profile.goal ?? 'maintain');
    setGoals([primary]);
    setSavedGoals([primary]);
    setActivityLevel(parseActivity(profile.activityLevel));
    let cancelled = false;
    AsyncStorage.getItem(GOALS_KEY).then((raw) => {
      if (cancelled || !raw) return;
      try {
        const stored = (JSON.parse(raw) as string[]).map(normaliseGoal);
        // Trust the stored set only while its primary still matches the profile.
        if (stored[0] === primary) {
          const unique = stored.filter((g, i) => stored.indexOf(g) === i);
          setGoals(unique);
          setSavedGoals(unique);
        }
      } catch { /* keep profile goal */ }
    });
    return () => { cancelled = true; };
  }, [visible, profile]);

  const isDirty = useMemo(() => {
    if (!profile) return false;
    return (
      goal !== profile.goal ||
      activityLevel !== profile.activityLevel ||
      goals.join(',') !== savedGoals.join(',')
    );
  }, [profile, goal, goals, savedGoals, activityLevel]);

  function toggleGoal(value: GoalValue) {
    setGoals((prev) => {
      if (prev.includes(value)) {
        // Keep at least one goal; removing the primary promotes the next pick.
        return prev.length > 1 ? prev.filter((g) => g !== value) : prev;
      }
      return [...prev, value];
    });
  }

  const canSave = isDirty && !saving;

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      await updateProfile({ goal, activityLevel });
      await AsyncStorage.setItem(GOALS_KEY, JSON.stringify(goals));
      setSavedGoals(goals);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Goals & activity"
      sheetHeight="auto"
      dismissGestureArea="sheet"
    >
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        <SheetLabel>Your goals</SheetLabel>
        <Text style={[s.goalHint, { color: C.secondary }]}>
          Pick as many as fit. Your first pick sets your calorie target.
        </Text>
        <View style={s.goalGrid}>
          {GOAL_OPTIONS.map((opt) => (
            <View key={opt.value} style={s.goalCell}>
              <GoalTile
                option={opt}
                active={goals.includes(opt.value)}
                primary={goals.length > 1 && goal === opt.value}
                onPress={() => toggleGoal(opt.value)}
                C={C}
              />
            </View>
          ))}
        </View>

        <SheetLabel style={s.activitySection}>Activity level</SheetLabel>
        <SheetGroup>
          {ACTIVITY_OPTIONS.map((opt, i) => (
            <View key={opt.value}>
              {i > 0 && <SheetDivider inset={60} />}
              <ActivityRow
                option={opt}
                active={activityLevel === opt.value}
                onPress={() => setActivityLevel(opt.value)}
                C={C}
              />
            </View>
          ))}
        </SheetGroup>
      </ScrollView>

      <View style={s.footer}>
        <SheetButton label="Save changes" onPress={handleSave} disabled={!canSave} loading={saving} />
      </View>
    </AppModal>
  );
}

const s = StyleSheet.create({
  scrollView: { flexGrow: 0, flexShrink: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 8 },
  activitySection: { marginTop: 20 },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  goalCell: { width: '48.5%', flexGrow: 1 },
  goalTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 56,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 2,
  },
  goalIconWrap: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  goalHint: { fontSize: 13, lineHeight: 18, marginTop: -4, marginBottom: 10, paddingHorizontal: 4 },
  goalCopy: { flex: 1 },
  goalLabel: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
  goalPrimary: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  activityCopy: { flex: 1, gap: 1 },
  activityLabel: { fontSize: 17, letterSpacing: -0.4 },
  activitySub: { fontSize: 13 },
  barsRow: { width: 30, height: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  bar: { width: 4.5, borderRadius: 2 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
