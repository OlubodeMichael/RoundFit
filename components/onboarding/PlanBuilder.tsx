import { OnboardingScroll } from '@/components/onboarding/onboarding-scroll';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const BG = '#FAFAF8';
const CARD = '#FFFFFF';
const LABEL = '#000000';
const SECONDARY = '#6E6E73';
const TERTIARY = '#AEAEB2';
const SEPARATOR = 'rgba(60,60,67,0.12)';
const TRACK = '#EFEFF1';
const ORANGE = '#F97316';
const GREEN = '#34C759';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const STEPS: { title: string; detail: string; icon: IconName; color: string }[] = [
  { title: 'Calorie target', detail: 'Working out what you burn', icon: 'fire', color: '#FF3B30' },
  { title: 'Macro balance', detail: 'Splitting protein, carbs and fat', icon: 'chart-donut', color: '#34C759' },
  { title: '12-week outlook', detail: 'Mapping your progress', icon: 'chart-line-variant', color: ORANGE },
  { title: 'Your plan', detail: 'Putting it all together', icon: 'star-four-points', color: '#AF52DE' },
];

// Slow enough to read each step; each one gets about 1.5 seconds.
const DURATION = 6000;
const REDUCED_DURATION = 1200;
const HOLD_AT_END = 550;
const FADE_OUT = 280;

/**
 * "Building your plan" loader shown before the plan reveal. Purely visual:
 * the plan is computed instantly; this gives the user a moment to see what
 * went into it. Calls `onDone` once it has faded out.
 */
export function PlanBuilder({ onDone }: { onDone: () => void }) {
  const insets = useSafeAreaInsets();
  const { height: scrH } = useWindowDimensions();
  const compact = scrH < 800;
  const ringSize = compact ? 168 : 216;
  const stroke = compact ? 13 : 16;
  const r = (ringSize - stroke) / 2;
  const circumference = 2 * Math.PI * r;

  const [percent, setPercent] = useState(0);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState(false);

  const progress = useRef(new Animated.Value(0)).current;
  const fadeOut = useRef(new Animated.Value(1)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const iconPop = useRef(new Animated.Value(1)).current;
  const intro = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastStep = 0;

    const run = (reduced: boolean) => {
      if (cancelled) return;
      Animated.timing(intro, {
        toValue: 1, duration: reduced ? 0 : 500, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }).start();

      if (!reduced) {
        Animated.loop(Animated.sequence([
          Animated.timing(halo, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(halo, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])).start();
      }

      const id = progress.addListener(({ value }) => {
        setPercent(Math.round(value * 100));
        const next = Math.min(STEPS.length, Math.floor(value * STEPS.length + 0.0001));
        if (next !== lastStep) {
          lastStep = next;
          setStep(next);
          if (next < STEPS.length) {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          }
        }
      });

      Animated.timing(progress, {
        toValue: 1,
        duration: reduced ? REDUCED_DURATION : DURATION,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }).start(({ finished }) => {
        progress.removeListener(id);
        if (!finished || cancelled) return;
        setPercent(100);
        setStep(STEPS.length);
        setDone(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        timer = setTimeout(() => {
          Animated.timing(fadeOut, {
            toValue: 0, duration: reduced ? 0 : FADE_OUT, useNativeDriver: true,
          }).start(() => onDoneRef.current());
        }, reduced ? 0 : HOLD_AT_END);
      });
    };

    AccessibilityInfo.isReduceMotionEnabled()
      .then(run)
      .catch(() => run(false));

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      progress.stopAnimation();
      halo.stopAnimation();
      progress.removeAllListeners();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Pop the icon in the ring whenever the step changes.
  useEffect(() => {
    iconPop.setValue(0.5);
    Animated.spring(iconPop, { toValue: 1, damping: 9, stiffness: 220, useNativeDriver: true }).start();
  }, [step, iconPop]);

  const current = STEPS[Math.min(step, STEPS.length - 1)];
  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] });
  const haloScale = halo.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] });
  const haloOpacity = halo.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] });
  const introY = intro.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  return (
    <OnboardingScroll style={[s.root, { paddingTop: insets.top + (compact ? 12 : 28) }]}>
      <Animated.View style={[s.content, { opacity: fadeOut }]}>
        {/* Ring */}
        <Animated.View style={[s.ringWrap, { opacity: intro, transform: [{ translateY: introY }] }]}>
          <Animated.View
            pointerEvents="none"
            style={[
              s.halo,
              {
                width: ringSize + 36,
                height: ringSize + 36,
                borderRadius: (ringSize + 36) / 2,
                opacity: haloOpacity,
                transform: [{ scale: haloScale }],
              },
            ]}
          />
          <View style={{ width: ringSize, height: ringSize, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={ringSize} height={ringSize} style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id="builderArc" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor="#FFB340" />
                  <Stop offset="1" stopColor={ORANGE} />
                </LinearGradient>
              </Defs>
              <Circle cx={ringSize / 2} cy={ringSize / 2} r={r} stroke={TRACK} strokeWidth={stroke} fill="none" />
              <AnimatedCircle
                cx={ringSize / 2}
                cy={ringSize / 2}
                r={r}
                stroke="url(#builderArc)"
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${circumference} ${circumference}`}
                strokeDashoffset={dashOffset}
                rotation={-90}
                origin={`${ringSize / 2}, ${ringSize / 2}`}
              />
            </Svg>
            <Animated.View style={{ transform: [{ scale: iconPop }] }}>
              {done ? (
                <Ionicons name="checkmark-circle" size={compact ? 24 : 28} color={GREEN} />
              ) : (
                <MaterialCommunityIcons name={current.icon} size={compact ? 24 : 28} color={current.color} />
              )}
            </Animated.View>
            <Text
              style={[s.percent, compact && s.percentCompact]}
              accessibilityRole="progressbar"
              accessibilityValue={{ min: 0, max: 100, now: percent }}
            >
              {percent}%
            </Text>
          </View>
        </Animated.View>

        {/* Headline */}
        <Animated.View style={[s.copy, { opacity: intro, transform: [{ translateY: introY }] }]}>
          <Text style={[s.headline, compact && s.headlineCompact]}>
            {done ? 'Your plan is ready' : 'Building your plan'}
          </Text>
          <Text style={s.status} numberOfLines={1}>
            {done ? 'Here it comes' : current.detail}
          </Text>
        </Animated.View>

        {/* Steps */}
        <View style={s.card}>
          {STEPS.map((item, index) => (
            <StepRow
              key={item.title}
              index={index}
              title={item.title}
              icon={item.icon}
              color={item.color}
              state={step > index ? 'done' : step === index ? 'active' : 'pending'}
              compact={compact}
            />
          ))}
        </View>
      </Animated.View>
    </OnboardingScroll>
  );
}

function StepRow({
  index, title, icon, color, state, compact,
}: {
  index: number;
  title: string;
  icon: IconName;
  color: string;
  state: 'pending' | 'active' | 'done';
  compact: boolean;
}) {
  const enter = useRef(new Animated.Value(0)).current;
  const check = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(enter, {
      toValue: 1,
      duration: 420,
      delay: 250 + index * 110,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, index]);

  useEffect(() => {
    if (state !== 'done') return;
    check.setValue(0);
    Animated.spring(check, { toValue: 1, damping: 8, stiffness: 240, useNativeDriver: true }).start();
  }, [state, check]);

  const lit = state !== 'pending';
  const translateY = enter.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });

  return (
    <Animated.View
      style={[
        s.row,
        compact && s.rowCompact,
        index > 0 && s.rowDivider,
        { opacity: enter, transform: [{ translateY }] },
      ]}
      accessible
      accessibilityLabel={`${title}, ${state === 'done' ? 'done' : state === 'active' ? 'in progress' : 'waiting'}`}
    >
      <View style={[s.rowIcon, { backgroundColor: lit ? color : TRACK }]}>
        <MaterialCommunityIcons name={icon} size={15} color={lit ? '#FFFFFF' : TERTIARY} />
      </View>
      <Text style={[s.rowTitle, !lit && s.rowTitlePending]}>{title}</Text>
      <View style={s.rowStatus}>
        {state === 'done' ? (
          <Animated.View style={{ transform: [{ scale: check }] }}>
            <Ionicons name="checkmark-circle" size={22} color={GREEN} />
          </Animated.View>
        ) : state === 'active' ? (
          <ActivityIndicator size="small" color={SECONDARY} />
        ) : null}
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: BG, paddingHorizontal: 20 },
  content: { flex: 1, justifyContent: 'center', paddingBottom: 40 },

  ringWrap: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', backgroundColor: 'rgba(249,115,22,0.08)' },
  percent: {
    marginTop: 2,
    fontSize: 44,
    lineHeight: 50,
    fontWeight: '700',
    letterSpacing: -1.5,
    color: LABEL,
    fontVariant: ['tabular-nums'],
  },
  percentCompact: { fontSize: 34, lineHeight: 40 },

  copy: { alignItems: 'center', marginTop: 28, marginBottom: 24, gap: 6 },
  headline: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.7, color: LABEL },
  headlineCompact: { fontSize: 24, lineHeight: 29 },
  status: { fontSize: 15, lineHeight: 20, color: SECONDARY, letterSpacing: -0.2 },

  card: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 22,
    backgroundColor: CARD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(60,60,67,0.08)',
    shadowColor: '#000000',
    shadowOpacity: 0.05,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13 },
  rowCompact: { paddingVertical: 10 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: SEPARATOR },
  rowIcon: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { flex: 1, fontSize: 16, fontWeight: '600', letterSpacing: -0.3, color: LABEL },
  rowTitlePending: { color: TERTIARY, fontWeight: '500' },
  rowStatus: { width: 24, alignItems: 'center' },
});
