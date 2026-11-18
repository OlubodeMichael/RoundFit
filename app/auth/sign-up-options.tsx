import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentProps, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { EditTargetsSheet, type EditableTargets } from '@/components/onboarding/EditTargetsSheet';
import { OnboardingSignupAuth } from '@/components/onboarding/OnboardingSignupAuth';
import { calculateMacros, calculateNutritionPlan, type NutritionInput } from '@/utils/nutrition';
import {
  mapOnboardingActivity,
  mapOnboardingGoal,
  mapOnboardingSex,
} from '@/utils/onboarding-mapping';
import { parseOnboardingNumber, parseOnboardingParam } from '@/utils/onboarding-profile';
import { safeBack } from '@/utils/navigation';
import { getPendingTargets, setPendingTargets } from '@/utils/pending-targets';

// White, neutral palette on an iOS grouped-list structure.
const BG = '#FFFFFF';
const BACKDROP_GRADIENT = ['#FFFFFF', '#FFFFFF', '#F8F8F9'] as const;
const CARD = '#F5F5F7';
const LABEL = '#000000';
const SECONDARY = '#6E6E73';
const SEPARATOR = 'rgba(60,60,67,0.14)';
const TINT = '#000000';

/** Food-specific glyphs: Ionicons has no bread, meat or nut icons. */
type MacroIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

interface TargetRow {
  key: string;
  label: string;
  value: number;
  unit: string;
  icon: MacroIconName;
  tint: string;
}

function formatThousands(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export default function SignUpOptionsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    name: string; age: string; sex: string;
    height: string; weight: string;
    goal: string; activity: string; unit: string;
  }>();

  const name = parseOnboardingParam(params.name)?.trim();

  // Same inputs and math as the plan reveal, so the numbers match exactly.
  const input = useMemo<NutritionInput>(() => ({
    sex: mapOnboardingSex(parseOnboardingParam(params.sex)),
    age: parseOnboardingNumber(params.age, 25),
    heightCm: parseOnboardingNumber(params.height, 170),
    weightKg: parseOnboardingNumber(params.weight, 70),
    activityLevel: mapOnboardingActivity(parseOnboardingParam(params.activity)),
    goal: mapOnboardingGoal(parseOnboardingParam(params.goal)),
  }), [params.sex, params.age, params.height, params.weight, params.activity, params.goal]);

  const plan = useMemo(() => calculateNutritionPlan(input), [input]);
  const recommended = useMemo<EditableTargets>(
    () => ({ calorieBudget: plan.calorieBudget, proteinTarget: plan.macros.proteinG }),
    [plan],
  );

  // An edit made earlier in this session (e.g. the user went back and returned).
  const [targets, setTargets] = useState<EditableTargets>(() => getPendingTargets() ?? recommended);
  const [editing, setEditing] = useState(false);
  const isCustom =
    targets.calorieBudget !== recommended.calorieBudget ||
    targets.proteinTarget !== recommended.proteinTarget;

  const macros = useMemo(
    () => calculateMacros(input, targets.calorieBudget, targets.proteinTarget),
    [input, targets],
  );

  const rows: TargetRow[] = [
    { key: 'calories', label: 'Calories', value: targets.calorieBudget, unit: 'kcal', icon: 'fire', tint: '#FF3B30' },
    { key: 'protein', label: 'Protein', value: macros.proteinG, unit: 'g', icon: 'food-drumstick', tint: '#34C759' },
    { key: 'carbs', label: 'Carbs', value: macros.carbsG, unit: 'g', icon: 'bread-slice', tint: '#FFCC00' },
    { key: 'fat', label: 'Fat', value: macros.fatG, unit: 'g', icon: 'peanut', tint: '#AF52DE' },
  ];

  const saveTargets = (next: EditableTargets) => {
    setTargets(next);
    setEditing(false);
    const custom =
      next.calorieBudget !== recommended.calorieBudget ||
      next.proteinTarget !== recommended.proteinTarget;
    // Applied to the profile once the account is created (utils/pending-targets.ts).
    setPendingTargets(custom ? next : null);
  };

  const pencilScale = useRef(new Animated.Value(1)).current;
  const pressPencil = (to: number) =>
    Animated.spring(pencilScale, { toValue: to, damping: 12, stiffness: 400, useNativeDriver: true }).start();

  const heroFade = useRef(new Animated.Value(0)).current;
  const heroY = useRef(new Animated.Value(12)).current;
  const cardFade = useRef(new Animated.Value(0)).current;
  const cardY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const E = Easing.out(Easing.cubic);
    Animated.stagger(120, [
      Animated.parallel([
        Animated.timing(heroFade, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.timing(heroY, { toValue: 0, duration: 420, easing: E, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(cardFade, { toValue: 1, duration: 420, useNativeDriver: true }),
        Animated.timing(cardY, { toValue: 0, duration: 420, easing: E, useNativeDriver: true }),
      ]),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[s.root, { paddingTop: insets.top }]}>
      <SandBackdrop />
      <View style={s.navBar}>
        <TouchableOpacity
          style={s.backBtn}
          onPress={() => safeBack(router, { pathname: '/onboarding/reveal', params })}
          activeOpacity={0.6}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back to your plan"
        >
          <Ionicons name="chevron-back" size={20} color={LABEL} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <Animated.View style={[s.hero, { opacity: heroFade, transform: [{ translateY: heroY }] }]}>
          <Image
            source={require('@/assets/images/roundfit-logo-transparent.png')}
            style={s.logo}
            resizeMode="contain"
            accessibilityLabel="RoundFit"
          />
          <Text style={s.title} accessibilityRole="header">
            {name ? `Save your plan,\n${name}` : 'Save your plan'}
          </Text>
          <Text style={s.subtitle}>
            Create an account to keep your daily targets and track your progress over time.
          </Text>
        </Animated.View>

        <Animated.View style={{ opacity: cardFade, transform: [{ translateY: cardY }] }}>
          <View style={s.sectionHeaderRow}>
            <Text style={s.sectionHeader}>YOUR DAILY TARGETS</Text>
            <Animated.View style={{ transform: [{ scale: pencilScale }] }}>
              <TouchableOpacity
                style={s.editBtn}
                activeOpacity={0.7}
                onPressIn={() => pressPencil(0.92)}
                onPressOut={() => pressPencil(1)}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setEditing(true);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Edit daily targets"
              >
                <Ionicons name="pencil" size={13} color={TINT} />
                <Text style={s.editText}>Edit</Text>
              </TouchableOpacity>
            </Animated.View>
          </View>
          <View style={s.card}>
            {rows.map((row, i) => (
              <View key={row.key}>
                <TargetRowView row={row} index={i} />
                {i < rows.length - 1 && <View style={s.separator} />}
              </View>
            ))}
          </View>
          <View style={s.sectionFooter}>
            <Ionicons
              name={isCustom ? 'create-outline' : 'lock-closed'}
              size={12}
              color={isCustom ? TINT : SECONDARY}
            />
            <Text style={s.sectionFooterText}>
              {isCustom
                ? 'Custom targets. They will be saved to your new account.'
                : 'Saved securely to your account. You can change your targets anytime.'}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>

      <View style={[s.authArea, { paddingBottom: insets.bottom + 10 }]}>
        <OnboardingSignupAuth params={params} animateIn showLoginLink />
      </View>

      <EditTargetsSheet
        visible={editing}
        input={input}
        current={targets}
        recommended={recommended}
        onCancel={() => setEditing(false)}
        onSave={saveTargets}
      />
    </View>
  );
}

/**
 * White backdrop with two very light grey dunes along the bottom, behind the
 * sign-in buttons.
 */
function SandBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={BACKDROP_GRADIENT} style={StyleSheet.absoluteFill} />
      <Svg
        style={s.dunes}
        width="100%"
        height={240}
        viewBox="0 0 400 240"
        preserveAspectRatio="none"
      >
        <Path d="M0 96 C 90 52, 170 60, 250 92 S 360 128, 400 98 L 400 240 L 0 240 Z" fill="#F2F2F4" opacity={0.8} />
        <Path d="M0 150 C 80 118, 160 126, 230 150 S 350 182, 400 152 L 400 240 L 0 240 Z" fill="#ECECEF" opacity={0.8} />
      </Svg>
    </View>
  );
}

/** Counts from the previous value to `value`; from 0 on first show. */
function useCountUp(value: number, delay: number): number {
  const [shown, setShown] = useState(0);
  const fromRef = useRef(0);
  const firstRef = useRef(true);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;
    const duration = firstRef.current ? 700 : 380;
    const startDelay = firstRef.current ? delay : 0;
    firstRef.current = false;
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const v = Math.round(from + (to - from) * eased);
      fromRef.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    const timer = setTimeout(() => { raf = requestAnimationFrame(tick); }, startDelay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  return shown;
}

function TargetRowView({ row, index }: { row: TargetRow; index: number }) {
  const baseDelay = 260 + index * 90;
  const shown = useCountUp(row.value, baseDelay);

  const fade = useRef(new Animated.Value(0)).current;
  const x = useRef(new Animated.Value(14)).current;
  const iconScale = useRef(new Animated.Value(0.4)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const firstValue = useRef(row.value);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 360, delay: baseDelay, useNativeDriver: true }),
      Animated.timing(x, { toValue: 0, duration: 420, delay: baseDelay, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.spring(iconScale, { toValue: 1, delay: baseDelay + 60, damping: 9, stiffness: 260, useNativeDriver: true }),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Highlight a row whose value changed after an edit.
  useEffect(() => {
    if (row.value === firstValue.current) return;
    firstValue.current = row.value;
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 900, useNativeDriver: false }).start();
  }, [row.value, flash]);

  const highlight = flash.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.05)'],
  });

  return (
    // Outer view: JS-driven highlight. Inner view: native-driven entrance.
    // Kept apart because one view can't mix native and JS animated props.
    <Animated.View style={{ backgroundColor: highlight }}>
      <Animated.View
        style={[s.row, { opacity: fade, transform: [{ translateX: x }] }]}
        accessible
        accessibilityLabel={`${row.label}, ${row.value} ${row.unit === 'g' ? 'grams' : 'kilocalories'}`}
      >
        <Animated.View style={[s.iconTile, { backgroundColor: row.tint, transform: [{ scale: iconScale }] }]}>
          <MaterialCommunityIcons name={row.icon} size={17} color="#FFFFFF" />
        </Animated.View>
        <Text style={s.rowLabel}>{row.label}</Text>
        <Text style={s.rowValue}>
          {formatThousands(shown)}
          <Text style={s.rowUnit}> {row.unit}</Text>
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG },
  dunes: { position: 'absolute', left: 0, right: 0, bottom: 0 },

  navBar: { height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(118,118,128,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 16 },

  hero: { alignItems: 'center', paddingTop: 12, paddingBottom: 28 },
  logo: { width: 64, height: 58, marginBottom: 22 },
  title: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '700',
    letterSpacing: 0.35,
    color: LABEL,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 10,
    maxWidth: 320,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.3,
    color: SECONDARY,
    textAlign: 'center',
  },

  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginLeft: 16,
    marginRight: 4,
    marginBottom: 7,
  },
  sectionHeader: { fontSize: 13, letterSpacing: -0.1, color: SECONDARY },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(118,118,128,0.12)',
  },
  editText: { fontSize: 14, fontWeight: '600', letterSpacing: -0.2, color: TINT },
  card: { backgroundColor: CARD, borderRadius: 12, overflow: 'hidden' },
  row: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
  },
  iconTile: {
    width: 29,
    height: 29,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: 17, letterSpacing: -0.4, color: LABEL },
  rowValue: { fontSize: 17, letterSpacing: -0.4, color: LABEL, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowUnit: { fontWeight: '400', color: SECONDARY },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: SEPARATOR, marginLeft: 57 },
  sectionFooter: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 8,
    marginHorizontal: 16,
  },
  sectionFooterText: { flex: 1, fontSize: 13, lineHeight: 18, color: SECONDARY },

  authArea: { paddingHorizontal: 20, paddingTop: 8 },
});
