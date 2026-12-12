import { OnboardingScroll } from '@/components/onboarding/onboarding-scroll';
import { calculateNutritionPlan } from '@/utils/nutrition';
import {
  mapOnboardingActivity,
  mapOnboardingGoal,
  mapOnboardingSex,
} from '@/utils/onboarding-mapping';
import { hasActiveUserSession, type UserGoal } from '@/context/auth-context';
import { isAwaitingSignupPaywall } from '@/utils/post-signup-paywall';
import { setCompletedOnboardingProfile } from '@/utils/completed-onboarding';
import { useOnboardingDraft } from '@/components/onboarding/onboarding-draft';
import { useAuth } from '@/hooks/use-auth';
import {
  buildOnboardingProfile,
  hasOnboardingParams,
  parseOnboardingNumber,
  parseOnboardingParam,
} from '@/utils/onboarding-profile';
import {
  View, Text, StyleSheet, Animated, Easing,
  useWindowDimensions,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { PrimaryCTA } from '@/components/onboarding/primary-cta';
import { PlanBuilder } from '@/components/onboarding/PlanBuilder';
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  LinearGradient as SvgGradient,
  Path,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ── Palette ────────────────────────────────────────────────────────────────
// Matches the onboarding footer so the page and the CTA read as one surface.
const BG        = '#FAFAF8';
const ORANGE    = '#F97316';
// iOS system label colors and tints, shared with the sign-up screen.
const CARD      = '#FFFFFF';
const LABEL     = '#000000';
const SECONDARY = '#6E6E73';
const TERTIARY  = '#AEAEB2';
const SEPARATOR = 'rgba(60,60,67,0.12)';
const TRACK     = '#F0F0F2';
const GREEN     = '#34C759';
const RED       = '#FF3B30';

type MacroIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// Same icons and tints as the daily targets on the sign-up screen.
const MACRO_STYLE: Record<'protein' | 'carbs' | 'fat', { color: string; icon: MacroIconName }> = {
  protein: { color: '#34C759', icon: 'food-drumstick' },
  carbs:   { color: '#FFCC00', icon: 'bread-slice' },
  fat:     { color: '#AF52DE', icon: 'peanut' },
};

// ── Labels ─────────────────────────────────────────────────────────────────
const GOAL_LABEL: Record<UserGoal, string> = {
  lose_weight:  'Lose weight',
  build_muscle: 'Build muscle',
  boost_energy: 'Boost energy',
  maintain:     'Maintain',
};

const WEEKLY_DELTA: Record<UserGoal, number> = {
  lose_weight:  -0.45,
  build_muscle:  0.25,
  boost_energy:  0,
  maintain:      0,
};

// ── Screen ─────────────────────────────────────────────────────────────────
export default function RevealScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    name: string; age: string; sex: string;
    height: string; weight: string;
    goal: string; activity: string; unit: string;
  }>();
  const insets          = useSafeAreaInsets();
  const { width: scrW, height: scrH } = useWindowDimensions();
  const compact = scrH < 800;
  const {
    profileSetupPending,
    setupOAuthProfile,
    isLoading,
    status,
    user,
  } = useAuth();
  const [savingPlan, setSavingPlan] = useState(false);
  const [buildingPlan, setBuildingPlan] = useState(true);

  useEffect(() => {
    // A just-created account is routed by the gate in `app/_layout.tsx`, which
    // sends it through the paywall on the way to the app. Redirecting here would
    // race straight past it.
    if (isAwaitingSignupPaywall()) return;
    if (hasActiveUserSession(status, user)) {
      router.replace('/(tabs)');
    }
  }, [status, user, router]);

  const canonicalGoal     = useMemo(() => mapOnboardingGoal(parseOnboardingParam(params.goal)),         [params.goal]);
  const canonicalActivity = useMemo(() => mapOnboardingActivity(parseOnboardingParam(params.activity)), [params.activity]);

  const age      = parseOnboardingNumber(params.age, 25);
  const heightCm = parseOnboardingNumber(params.height, 170);
  const weightKg = parseOnboardingNumber(params.weight, 70);

  const plan = useMemo(() => calculateNutritionPlan({
    sex:           mapOnboardingSex(parseOnboardingParam(params.sex)),
    age,
    heightCm,
    weightKg,
    activityLevel: canonicalActivity,
    goal:          canonicalGoal,
  }), [age, heightCm, weightKg, canonicalActivity, canonicalGoal, params.sex]);

  // Route params carry the answers forward, but any step can drop one (back /
  // forward navigation, a skipped branch). The draft holds every answer, so it
  // fills the gaps; otherwise sign-up would have nothing complete to save and the
  // user would be asked to create their profile again.
  const { draft } = useOnboardingDraft();
  const profileParams = useMemo(() => {
    const pick = (key: keyof typeof params, fallback: string | undefined) =>
      parseOnboardingParam(params[key])?.trim() || fallback;
    return {
      name:     pick('name', draft.name.trim() || undefined),
      age:      pick('age', draft.age > 0 ? String(draft.age) : undefined),
      sex:      pick('sex', draft.sex ?? undefined),
      height:   pick('height', draft.heightCm > 0 ? String(Math.round(draft.heightCm)) : undefined),
      weight:   pick('weight', draft.weightKg > 0 ? String(Math.round(draft.weightKg)) : undefined),
      goal:     pick('goal', draft.goals[0]),
      activity: pick('activity', draft.activity ?? undefined),
      unit:     pick('unit', draft.unit),
    };
  }, [params, draft]);

  const name         = profileParams.name || 'You';
  const canFinishOAuth = hasOnboardingParams(profileParams);
  const oauthProfile = useMemo(() => buildOnboardingProfile(profileParams), [profileParams]);

  async function handleContinue() {
    // Onboarding is done: keep the answers so whichever sign-in follows can save
    // them, even if this screen is gone by the time it returns.
    setCompletedOnboardingProfile(canFinishOAuth ? oauthProfile : null);

    if (profileSetupPending && canFinishOAuth) {
      setSavingPlan(true);
      try {
        // On success the account exists and the root gate takes over from here,
        // routing through the paywall before the home screen.
        const ok = await setupOAuthProfile(oauthProfile);
        if (ok) return;
      } finally {
        setSavingPlan(false);
      }
    }
    // Sign-up comes first: the paywall now sits *after* account creation, so it
    // is the root gate — not this screen — that presents it. Params carry the
    // collected onboarding profile through to registration.
    router.push({ pathname: '/auth/sign-up-options', params: { ...params, ...profileParams } } as never);
  }
  const goalLabel    = GOAL_LABEL[canonicalGoal];
  const isImperial   = parseOnboardingParam(params.unit) === 'imperial';
  const weightFactor = isImperial ? 2.20462 : 1;
  const weightUnit   = isImperial ? 'lb' : 'kg';
  const caloricDelta = plan.calorieBudget - plan.tdee;

  // Macros with percentage + kcal
  const macroData = useMemo(() => {
    const p   = plan.macros;
    const tot = plan.calorieBudget;
    return [
      { key: 'protein', label: 'Protein', grams: p.proteinG, kcal: p.proteinKcal, pct: Math.round(p.proteinKcal / tot * 100), ...MACRO_STYLE.protein },
      { key: 'carbs',   label: 'Carbs',   grams: p.carbsG,   kcal: p.carbsKcal,   pct: Math.round(p.carbsKcal   / tot * 100), ...MACRO_STYLE.carbs   },
      { key: 'fat',     label: 'Fat',     grams: p.fatG,     kcal: p.fatKcal,     pct: Math.round(p.fatKcal     / tot * 100), ...MACRO_STYLE.fat     },
    ];
  }, [plan]);

  // 12-week projection
  const weeklyDelta = WEEKLY_DELTA[canonicalGoal];
  const projPoints  = useMemo(() => {
    const total = 12 * weeklyDelta;
    return Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      // ease-out power curve: fast early progress that gradually plateaus
      const curved = Math.pow(t, 0.65);
      return weightKg + curved * total;
    });
  }, [weightKg, weeklyDelta]);
  const withoutRoundFitPoints = useMemo(
    () => Array.from({ length: 13 }, () => weightKg),
    [weightKg],
  );
  const projEnd   = projPoints[12];
  const projDelta = projEnd - weightKg;
  const projSign  = projDelta >= 0 ? '+' : '-';
  const displayProjDelta = Math.abs(projDelta * weightFactor);

  const [chartSize, setChartSize] = useState({
    width: scrW - 72,
    height: compact ? 62 : 140,
  });

  // Guard against any non-finite/zero budget so the hero never renders blank
  // or "NaN" (e.g. if upstream params arrive malformed).
  const calorieTarget =
    Number.isFinite(plan.calorieBudget) && plan.calorieBudget > 0
      ? Math.round(plan.calorieBudget)
      : 0;
  const [displayCals, setDisplayCals] = useState(0);
  const [chartReady, setChartReady]   = useState(false);

  // ── Animations ────────────────────────────────────────────────────────
  const topFade    = useRef(new Animated.Value(0)).current;
  const headFade   = useRef(new Animated.Value(0)).current;
  const headY      = useRef(new Animated.Value(8)).current;
  const heroFade   = useRef(new Animated.Value(0)).current;
  const heroY      = useRef(new Animated.Value(10)).current;
  const bodyFade   = useRef(new Animated.Value(0)).current;
  const bodyY      = useRef(new Animated.Value(8)).current;
  const bottomFade = useRef(new Animated.Value(0)).current;
  const bottomY    = useRef(new Animated.Value(10)).current;
  const ringProgress = useRef(new Animated.Value(0)).current;
  const countRef   = useRef<ReturnType<typeof setInterval> | null>(null);
  // Prev / Continue live in the layout's shared footer, outside this screen's
  // animated tree. They stay visible but disabled until the content has
  // finished animating in, so nobody can skip past a half-built screen.
  const [ctaReady, setCtaReady] = useState(false);

  useEffect(() => {
    if (buildingPlan) return;
    setCtaReady(false);
    const target = calorieTarget;
    setDisplayCals(0);
    setChartReady(false);
    heroFade.setValue(0);
    heroY.setValue(10);
    bodyFade.setValue(0);
    bodyY.setValue(8);
    bottomFade.setValue(0);
    bottomY.setValue(10);
    ringProgress.setValue(0);

    const E = Easing.out(Easing.cubic);
    Animated.timing(topFade, { toValue: 1, duration: 400, useNativeDriver: true }).start();

    const t1 = setTimeout(() => Animated.parallel([
      Animated.timing(headFade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(headY,    { toValue: 0, duration: 420, easing: E, useNativeDriver: true }),
    ]).start(), 160);

    const t2 = setTimeout(() => {
      Animated.parallel([
        Animated.timing(heroFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(heroY,    { toValue: 0, duration: 440, easing: E, useNativeDriver: true }),
      ]).start();
      // Ring segments draw in sequence while the calorie number counts up.
      Animated.timing(ringProgress, {
        toValue: 1, duration: 1100, easing: E, useNativeDriver: false,
      }).start();

      const step = Math.max(1, Math.ceil(target / 50));
      let cur = 0;
      countRef.current = setInterval(() => {
        cur = Math.min(cur + step, target);
        setDisplayCals(cur);
        if (cur >= target) {
          if (countRef.current) clearInterval(countRef.current);
          countRef.current = null;
          setDisplayCals(target);
          setTimeout(() => Animated.parallel([
            Animated.timing(bodyFade, { toValue: 1, duration: 440, useNativeDriver: true }),
            Animated.timing(bodyY,    { toValue: 0, duration: 380, easing: E, useNativeDriver: true }),
          ]).start(() => setChartReady(true)), 120);
          setTimeout(() => Animated.parallel([
            Animated.timing(bottomFade, { toValue: 1, duration: 420, useNativeDriver: true }),
            Animated.timing(bottomY,    { toValue: 0, duration: 360, easing: E, useNativeDriver: true }),
          ]).start(() => setCtaReady(true)), 380);
        }
      }, 18);
    }, 340);

    const tFallback = setTimeout(() => {
      setDisplayCals(prev => (prev > 0 ? prev : target));
      heroFade.setValue(1);
      heroY.setValue(0);
    }, 1200);

    // Never leave the user without buttons if an animation callback is skipped
    // (e.g. reduced motion or an interrupted animation).
    const tCtaFallback = setTimeout(() => setCtaReady(true), 3500);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(tFallback);
      clearTimeout(tCtaFallback);
      if (countRef.current) clearInterval(countRef.current);
    };
  }, [buildingPlan, calorieTarget]); // eslint-disable-line react-hooks/exhaustive-deps

  if (buildingPlan) {
    return (
      <>
        <PlanBuilder onDone={() => setBuildingPlan(false)} />
        <PrimaryCTA label="Continue" disabled hidden onPress={() => undefined} />
      </>
    );
  }

  // Macros count up with the calorie number so the whole card fills together.
  const countFraction = calorieTarget > 0 && displayCals > 0
    ? Math.min(1, displayCals / calorieTarget)
    : 1;
  const ringSize   = compact ? 116 : 148;
  const ringStroke = compact ? 11 : 14;
  const goalLabelShort = caloricDelta > 0 ? 'ADDED' : caloricDelta < 0 ? 'CUT' : 'CHANGE';

  return (
    <OnboardingScroll style={[s.root, { paddingTop: insets.top + (compact ? 6 : 12) }]}>
      <View style={[s.content, compact && s.contentCompact]}>
        {/* ── Status row ───────────────────────────────────── */}
        <Animated.View style={[s.topRow, { opacity: topFade }]}>
          <View style={s.readyBadge}>
            <Ionicons name="checkmark-circle" size={17} color={GREEN} />
            <Text style={s.readyText}>Plan ready</Text>
          </View>
        </Animated.View>

        {/* ── Greeting ─────────────────────────────────────── */}
        <Animated.View style={[s.intro, { opacity: headFade, transform: [{ translateY: headY }] }]}>
          <Text style={[s.greeting, compact && s.greetingCompact]} numberOfLines={1}>Hi, {name}.</Text>
          <Text style={s.greetingSub} numberOfLines={1}>Your plan to {goalLabel.toLowerCase()}.</Text>
        </Animated.View>

        {/* ── Hero: calorie target inside the macro ring ───── */}
        {/* No `adjustsFontSizeToFit`: it blanks this large hero number on iOS.
            No opacity gate either, so the number can't be hidden by an
            unfinished animation. Show the target immediately and let the
            count-up animate `displayCals` toward it. */}
        <Animated.View style={[s.card, compact && s.cardCompact, { transform: [{ translateY: heroY }] }]}>
          <View style={s.cardHeaderRow}>
            <View style={s.cardTitleRow}>
              <MaterialCommunityIcons name="fire" size={16} color={RED} />
              <Text style={s.cardTitle}>Eat each day</Text>
            </View>
          </View>

          <View style={[s.heroBody, compact && s.heroBodyCompact]}>
            <MacroRing
              size={ringSize}
              stroke={ringStroke}
              segments={macroData}
              progress={ringProgress}
            >
              <Text style={[s.calNumber, compact && s.calNumberCompact]} numberOfLines={1}>
                {(displayCals > 0 ? displayCals : calorieTarget).toLocaleString()}
              </Text>
              <Text style={s.calUnit}>kcal</Text>
            </MacroRing>

            <View style={s.macroList}>
              {macroData.map((m, i) => (
                <View key={m.key} style={[s.macroRow, i > 0 && s.macroRowDivider]}>
                  <View style={[s.macroIcon, { backgroundColor: m.color }]}>
                    <MaterialCommunityIcons name={m.icon} size={13} color="#FFFFFF" />
                  </View>
                  <View style={s.macroCopy}>
                    <Text style={s.macroName}>{m.label}</Text>
                    <Text style={s.macroGrams}>
                      {Math.round(m.grams * countFraction)}
                      <Text style={s.macroGUnit}> g</Text>
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </Animated.View>

        {/* ── Cards ────────────────────────────────────────── */}
        <Animated.View style={[s.cards, { opacity: bodyFade, transform: [{ translateY: bodyY }] }]}>
          {/* 12-week projection */}
          <View style={[s.card, s.projectionCard, compact && s.cardCompact, compact && s.projectionCardCompact]}>
            <View style={s.cardHeaderRow}>
              <View style={s.cardTitleRow}>
                <MaterialCommunityIcons name="chart-line-variant" size={16} color={ORANGE} />
                <Text style={s.cardTitle}>In 12 weeks</Text>
              </View>
            </View>
            <Text style={[s.projectionTitle, compact && s.projectionTitleCompact]}>
              {projDelta === 0 ? 'Stay steady' : `${projSign}${displayProjDelta.toFixed(1)} ${weightUnit}`}
            </Text>
            <View
              style={[s.chartArea, compact && s.chartAreaCompact]}
              onLayout={(event) => {
                const { width, height } = event.nativeEvent.layout;
                if (width > 0 && height > 0) {
                  setChartSize((current) => (
                    Math.abs(current.width - width) < 1 && Math.abs(current.height - height) < 1
                      ? current
                      : { width, height }
                  ));
                }
              }}
            >
              <ProjectionChart
                points={projPoints}
                comparisonPoints={withoutRoundFitPoints}
                width={chartSize.width}
                height={chartSize.height}
                displayUnit={weightUnit}
                valueMultiplier={weightFactor}
                shouldAnimate={chartReady}
              />
            </View>
            <View style={s.projFooter}>
              <Text style={s.projLabel}>Today</Text>
              <Text style={s.projLabelStrong}>{(projEnd * weightFactor).toFixed(1)} {weightUnit}</Text>
            </View>
          </View>

          {/* BMR · TDEE · GOAL, one grouped card */}
          <View style={[s.card, s.statsCard]}>
            <Stat label="AT REST" value={plan.bmr.toLocaleString()} sub="kcal burned" />
            <View style={s.statDivider} />
            <Stat label="ACTIVE DAY" value={plan.tdee.toLocaleString()} sub="kcal burned" />
            <View style={s.statDivider} />
            <Stat
              label={goalLabelShort}
              value={`${caloricDelta > 0 ? '+' : caloricDelta < 0 ? '−' : ''}${Math.abs(caloricDelta).toLocaleString()}`}
              sub="kcal for your goal"
            />
          </View>
        </Animated.View>
      </View>

      {/* ── Continue to account creation ─────────────────── */}
      <Animated.View style={[s.bottom, { opacity: bottomFade, transform: [{ translateY: bottomY }] }]}>
        <PrimaryCTA
          locked={!ctaReady}
          disabled={savingPlan || isLoading}
          onPress={() => void handleContinue()}
          label={savingPlan
              ? 'Saving your plan…'
              : profileSetupPending && canFinishOAuth
                ? 'Save plan & continue'
                : 'Continue'}
        />
      </Animated.View>
    </OnboardingScroll>
  );
}

// ── Macro ring ─────────────────────────────────────────────────────────────
// Activity-ring style: one segment per macro, sized by its share of calories,
// drawn in sequence as `progress` runs from 0 to 1.
function MacroRing({
  size, stroke, segments, progress, children,
}: {
  size: number;
  stroke: number;
  segments: { key: string; pct: number; color: string }[];
  progress: Animated.Value;
  children: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((sum, seg) => sum + Math.max(0, seg.pct), 0) || 1;
  const visible = segments.filter((seg) => seg.pct > 0).length;
  // Round caps overhang each end by stroke / 2, so the gap must cover that.
  const gapFrac = visible > 1 ? (stroke + 5) / circumference : 0;

  let acc = 0;
  const arcs = segments.map((seg) => {
    const frac = Math.max(0, seg.pct) / total;
    const start = acc;
    acc += frac;
    return { ...seg, start, frac, len: Math.max(0, frac - gapFrac) * circumference };
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={c} cy={c} r={r} stroke={TRACK} strokeWidth={stroke} fill="none" />
        {arcs.map((arc) => {
          if (arc.len <= 0) return null;
          const end = arc.start + Math.max(arc.frac, 0.02);
          const dashOffset = progress.interpolate({
            inputRange: [arc.start, end],
            outputRange: [arc.len, 0],
            extrapolate: 'clamp',
          });
          const opacity = progress.interpolate({
            inputRange: [arc.start, arc.start + 0.01],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          });
          return (
            <G
              key={arc.key}
              rotation={-90 + (arc.start + gapFrac / 2) * 360}
              origin={`${c}, ${c}`}
            >
              <AnimatedCircle
                cx={c}
                cy={c}
                r={r}
                stroke={arc.color}
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${arc.len} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeOpacity={opacity}
              />
            </G>
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

// ── Projection sparkline ───────────────────────────────────────────────────
function ProjectionChart({
  points, comparisonPoints, width, height, displayUnit, valueMultiplier, shouldAnimate,
}: {
  points: number[];
  comparisonPoints: number[];
  width: number;
  height: number;
  displayUnit: string;
  valueMultiplier: number;
  shouldAnimate: boolean;
}) {
  const H   = height;
  const plotLeft = 8;
  const plotRight = width - 8;
  const verticalPad = 10;
  const axisY = H - verticalPad;
  const allPoints = [...points, ...comparisonPoints];
  const min = Math.min(...allPoints);
  const max = Math.max(...allPoints);
  const rawRange = max - min;
  const domainPad = rawRange < 0.1 ? 1 : rawRange * 0.16;
  const domainMin = min - domainPad;
  const domainMax = max + domainPad;
  const range = domainMax - domainMin;
  const n = points.length - 1;

  const xs = points.map((_, i) => plotLeft + (i / n) * (plotRight - plotLeft));
  const toY = (point: number) => axisY - ((point - domainMin) / range) * (H - verticalPad * 2);
  const ys = points.map(toY);
  const comparisonYs = comparisonPoints.map(toY);

  // Catmull-Rom → cubic bezier for a smooth curve through all points
  const buildLine = (lineYs: number[]) => {
    let path = `M ${xs[0].toFixed(1)} ${lineYs[0].toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const x0 = xs[Math.max(i - 1, 0)]; const y0 = lineYs[Math.max(i - 1, 0)];
      const x1 = xs[i];                  const y1 = lineYs[i];
      const x2 = xs[i + 1];             const y2 = lineYs[i + 1];
      const x3 = xs[Math.min(i + 2, n)]; const y3 = lineYs[Math.min(i + 2, n)];
      const cp1x = x1 + (x2 - x0) / 6;  const cp1y = y1 + (y2 - y0) / 6;
      const cp2x = x2 - (x3 - x1) / 6;  const cp2y = y2 - (y3 - y1) / 6;
      path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    }
    return path;
  };
  const line = buildLine(ys);
  const comparisonLine = buildLine(comparisonYs);
  const area = `${line} L ${xs[n].toFixed(1)} ${axisY} L ${xs[0].toFixed(1)} ${axisY} Z`;
  const comparisonArea = `${comparisonLine} L ${xs[n].toFixed(1)} ${axisY} L ${xs[0].toFixed(1)} ${axisY} Z`;
  const planRises = ys[n] < comparisonYs[n];

  const PATH_LEN    = width * 2; // upper bound on actual path length
  const dashOffset  = useRef(new Animated.Value(PATH_LEN)).current;
  const fillOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!shouldAnimate) return;
    dashOffset.setValue(PATH_LEN);
    fillOpacity.setValue(0);
    Animated.timing(dashOffset, {
      toValue:         0,
      duration:        2600,
      easing:          Easing.inOut(Easing.quad),
      useNativeDriver: false,
    }).start(() =>
      Animated.timing(fillOpacity, {
        toValue: 1, duration: 700, useNativeDriver: false,
      }).start(),
    );
  }, [shouldAnimate]); // eslint-disable-line react-hooks/exhaustive-deps

  const rightX = xs[n];
  const yTicks = [domainMax, (domainMax + domainMin) / 2, domainMin];
  const comparisonLabelIndex = Math.round(n * 0.46);
  const planLabelIndex = Math.round(n * 0.72);
  const clampLabelY = (y: number) => Math.max(12, Math.min(H - 12, y));
  const comparisonLabelX = xs[comparisonLabelIndex];
  const planLabelX = xs[planLabelIndex];
  const comparisonLabelY = clampLabelY(
    comparisonYs[comparisonLabelIndex] + (rawRange < 0.1 ? 13 : 0),
  );
  const planLabelY = clampLabelY(ys[planLabelIndex] - (rawRange < 0.1 ? 13 : 0));

  return (
    <Svg width={width} height={H}>
      <Defs>
        <SvgGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={ORANGE} stopOpacity="0.22" />
          <Stop offset="1" stopColor={ORANGE} stopOpacity="0" />
        </SvgGradient>
        <SvgGradient id="comparisonFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#8E8E93" stopOpacity="0.10" />
          <Stop offset="1" stopColor="#9C9892" stopOpacity="0" />
        </SvgGradient>
      </Defs>

      {yTicks.map((tick, index) => {
        const y = toY(tick);
        return (
          <G key={index}>
            <Line
              x1={plotLeft}
              y1={y}
              x2={rightX}
              y2={y}
              stroke="#111"
              strokeOpacity={index === yTicks.length - 1 ? 0.16 : 0.09}
              strokeWidth={1}
              strokeDasharray={index === yTicks.length - 1 ? undefined : '4 5'}
            />
          </G>
        );
      })}

      {/* X axis */}
      <Line x1={plotLeft} y1={axisY} x2={rightX} y2={axisY}
        stroke="#111" strokeOpacity="0.18" strokeWidth={1} />

      {planRises ? (
        <>
          <AnimatedPath d={area} fill="url(#areaFill)" fillOpacity={fillOpacity} />
          <AnimatedPath d={comparisonArea} fill="url(#comparisonFill)" fillOpacity={fillOpacity} />
        </>
      ) : (
        <>
          <AnimatedPath d={comparisonArea} fill="url(#comparisonFill)" fillOpacity={fillOpacity} />
          <AnimatedPath d={area} fill="url(#areaFill)" fillOpacity={fillOpacity} />
        </>
      )}
      <Path
        d={comparisonLine}
        stroke="#C7C7CC"
        strokeWidth={2}
        strokeDasharray="5 5"
        fill="none"
        strokeLinecap="round"
      />
      <AnimatedPath
        d={line}
        stroke={ORANGE}
        strokeWidth={2.5}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={`${PATH_LEN}`}
        strokeDashoffset={dashOffset}
      />
      <Rect
        x={comparisonLabelX - 57}
        y={comparisonLabelY - 10}
        width={114}
        height={20}
        rx={10}
        fill="#F2F2F7"
      />
      <SvgText
        x={comparisonLabelX}
        y={comparisonLabelY + 3.5}
        textAnchor="middle"
        fontWeight="600"
        fontSize={10}
        fill="#8E8E93"
      >
        Without RoundFit
      </SvgText>
      <Rect
        x={planLabelX - 46}
        y={planLabelY - 10}
        width={92}
        height={20}
        rx={10}
        fill="#FFF0E5"
      />
      <SvgText
        x={planLabelX}
        y={planLabelY + 3.5}
        textAnchor="middle"
        fontWeight="600"
        fontSize={10}
        fill={ORANGE}
      >
        With RoundFit
      </SvgText>
      <Circle cx={xs[0]} cy={ys[0]} r={4.5} fill={LABEL} stroke="#FFFFFF" strokeWidth={2} />
      <Circle cx={xs[n]} cy={comparisonYs[n]} r={3.5} fill="#C7C7CC" />
      <Circle cx={xs[n]} cy={ys[n]} r={9} fill={ORANGE} fillOpacity={0.16} />
      <Circle cx={xs[n]} cy={ys[n]} r={4.5} fill={ORANGE} stroke="#FFFFFF" strokeWidth={2} />
    </Svg>
  );
}


// ── Stat column ────────────────────────────────────────────────────────────
function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${label} ${value} ${sub}`}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue} numberOfLines={1}>{value}</Text>
      <Text style={s.statSub} numberOfLines={1}>{sub}</Text>
    </View>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────
const s = StyleSheet.create({


  root: { flex: 1, backgroundColor: BG },
  content: { flex: 1, paddingHorizontal: 20, gap: 12 },
  contentCompact: { gap: 8 },

  // Top row
  topRow: {
    flexDirection:  'row',
    alignItems:     'center',
    justifyContent: 'space-between',
    minHeight:      22,
  },
  readyBadge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  readyText:  { fontSize: 15, fontWeight: '600', color: LABEL, letterSpacing: -0.2 },

  // Greeting
  intro: { gap: 4 },
  greeting: { fontSize: 32, lineHeight: 38, fontWeight: '700', color: LABEL, letterSpacing: -0.8 },
  greetingCompact: { fontSize: 26, lineHeight: 31 },
  greetingSub: { fontSize: 15, lineHeight: 20, color: SECONDARY, letterSpacing: -0.2 },

  // Cards
  card: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: CARD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(60,60,67,0.08)',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  cardCompact: { paddingVertical: 12 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cardTitle: { fontSize: 15, fontWeight: '600', color: LABEL, letterSpacing: -0.2 },

  // Hero
  heroBody: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 14 },
  heroBodyCompact: { marginTop: 10, gap: 14 },
  calNumber: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -1.2,
    color: LABEL,
    fontVariant: ['tabular-nums'],
  },
  calNumberCompact: { fontSize: 26, lineHeight: 31 },
  calUnit: { fontSize: 12, fontWeight: '500', color: SECONDARY, marginTop: -1 },
  macroList: { flex: 1 },
  macroRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 7 },
  macroRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: SEPARATOR },
  macroIcon: {
    width: 26,
    height: 26,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  macroCopy: { flex: 1 },
  macroName: { fontSize: 12, color: SECONDARY },
  macroGrams: {
    fontSize: 17,
    lineHeight: 21,
    fontWeight: '600',
    color: LABEL,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'],
  },
  macroGUnit: { fontSize: 13, fontWeight: '400', color: SECONDARY },

  // Cards container
  cards: { flex: 1, gap: 12 },

  // Projection
  projectionCard: { flex: 1, minHeight: 170 },
  projectionCardCompact: { minHeight: 125 },
  projectionTitle: {
    marginTop: 6,
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: LABEL,
  },
  projectionTitleCompact: { fontSize: 20, lineHeight: 24, marginTop: 4 },
  chartArea: { flex: 1, minHeight: 88, marginTop: 8 },
  chartAreaCompact: { minHeight: 48 },
  projFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  projLabel: { fontSize: 12, color: SECONDARY },
  projLabelStrong: { fontSize: 12, fontWeight: '600', color: LABEL },

  // Stats
  statsCard: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 4 },
  stat: { flex: 1, alignItems: 'center', gap: 1 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: SEPARATOR },
  statLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4, color: TERTIARY },
  statValue: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: LABEL,
    fontVariant: ['tabular-nums'],
  },
  statSub: { fontSize: 11, color: SECONDARY },

  // Bottom
  bottom: { paddingHorizontal: 20 },
});
