import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';

import type { ActivityCardPalette } from '@/components/home/ActivityCard';
import { GradientCard } from '@/components/ui/GradientCard';
import {
  getCardAccent,
  type CardAccent,
} from '@/components/ui/gradient-card-theme';
import type { HealthData } from '@/context/health-context';
import { useSteps } from '@/hooks/use-steps';
import { useStepsTarget } from '@/hooks/use-steps-target';
import { useUnits } from '@/hooks/use-units';
import { getLocalDateString } from '@/utils/date';
import {
  distanceUnitLabel,
  distanceValue,
  type DistanceUnit,
} from '@/utils/units';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

/** Home palette — includes budget + movement metric fields. */
export type DailyBudgetMetricsPalette = ActivityCardPalette & {
  calories: string;
  caloriesSoft: string;
};

export interface DailyBudgetMetricsRowProps {
  P: DailyBudgetMetricsPalette;
  delay?: number;
  eaten: number;
  goal: number;
  burned: number;
  /** Steps + distance metrics; null shows zeros until health data loads. */
  healthData?: HealthData | null;
  /** "YYYY-MM-DD" of the day shown; defaults to today. */
  date?: string;
}

/** Parses "YYYY-MM-DD" as a local date (not UTC). */
function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

/** "YYYY-MM-DD" of the Monday that starts the week containing `s`. */
function weekStart(s: string): string {
  const d = parseDay(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return getLocalDateString(d);
}

// Mirrors the Burn Coach target (context/burn-coach-context.tsx) so the ring
// here and the coach card agree on what "done" means.
const BURN_FRACTION = 0.15;
const MIN_BURN_GOAL = 80;

function burnGoalFor(eaten: number, goal: number): number {
  const base = Math.round(goal * BURN_FRACTION);
  const over = Math.max(eaten - goal, 0);
  return Math.max(base + over, MIN_BURN_GOAL);
}

// ── Accents ────────────────────────────────────────────────────────────────
// RoundFit's own card palette (gradient-card-theme): steps sky, green once the
// goal is hit; eaten green; burn brand orange.

const stepsTone = (d: boolean, done: boolean) => getCardAccent('steps', d, { goalComplete: done });
const eatenTone = (d: boolean) => getCardAccent('protein', d);
const burnTone = (d: boolean) => getCardAccent('calories', d);

// ── Row ────────────────────────────────────────────────────────────────────

export function DailyBudgetMetricsRow({
  P,
  delay = 0,
  eaten,
  goal,
  burned,
  healthData = null,
  date,
}: DailyBudgetMetricsRowProps) {
  const isOver = eaten > goal;
  const burnGoal = burnGoalFor(eaten, goal);
  const eatenAccent = eatenTone(P.isDark);

  return (
    <View>
      <View style={s.grid}>
      <StepsWeekCard P={P} delay={delay} data={healthData} date={date} />
      <View style={s.gridRow}>
        <SegmentMetricCard
          P={P}
          accent={eatenAccent}
          icon="restaurant"
          label="Eaten"
          value={eaten}
          goal={goal}
          color={isOver ? P.calories : undefined}
          delay={delay + 40}
        />
        <SegmentMetricCard
          P={P}
          accent={burnTone(P.isDark)}
          icon="flame"
          label="Burn"
          value={burned}
          goal={burnGoal}
          delay={delay + 80}
        />
      </View>
      </View>
    </View>
  );
}

// ── Shared bits ────────────────────────────────────────────────────────────

/** Counts from the previous value to the new one (from 0 on first mount). */
function useCountUp(value: number, delay: number): number {
  const anim = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setShown(Math.round(v)));
    Animated.timing(anim, {
      toValue: value,
      duration: 900,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [value, delay, anim]);
  return shown;
}

function CardHeader({
  P,
  icon,
  color,
  soft,
  label,
  trail,
}: {
  P: DailyBudgetMetricsPalette;
  icon: IoniconName;
  color: string;
  soft: string;
  label: string;
  trail?: React.ReactNode;
}) {
  return (
    <View style={s.header}>
      <View style={s.headerMain}>
        <View style={[s.iconWell, { backgroundColor: soft }]}>
          <Ionicons name={icon} size={17} color={color} />
        </View>
        <Text style={[s.label, { color: P.textDim }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
      {trail}
    </View>
  );
}

// ── Steps (wide, with weekly bars) ─────────────────────────────────────────

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const BAR_AREA = 62;
const BAR_MIN = 6;
/** Bar label height + gap, so the goal line lines up with the bar slot. */
const BAR_LABEL_SPACE = 26; // gap 5 + label 14 + gap 5 + today dot 4 - 2 overlap
const BAR_W = 20;
const BAR_GAP = 5;
/** Distance between bar columns (bar width + gap). */
const BAR_STEP = BAR_W + BAR_GAP;
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

function valueFont(isDark: boolean): string {
  return isDark ? 'BarlowCondensed_800ExtraBold' : 'BarlowCondensed_700Bold';
}

/** Weekly steps card. Also used on the Progress tab. */
export function StepsWeekCard({
  P,
  delay,
  data,
  date,
}: {
  P: DailyBudgetMetricsPalette;
  delay: number;
  /** Health record for the day shown (today's live data when it is today). */
  data: HealthData | null;
  /** "YYYY-MM-DD" of the day shown; defaults to today. */
  date?: string;
}) {
  const stepsGoal = useStepsTarget();
  const { profileUnit } = useUnits();
  const todayStr = getLocalDateString();
  const dayStr = date ?? todayStr;
  const { days } = useSteps(dayStr);

  // Selected day's slot in its Monday-first week, and today's slot if today is
  // in the same week (-1 otherwise). Both come from the calendar, so they work
  // before HealthKit answers.
  const selIdx = (parseDay(dayStr).getDay() + 6) % 7;
  const sameWeek = weekStart(dayStr) === weekStart(todayStr);
  const todayIdx = sameWeek ? (new Date().getDay() + 6) % 7 : -1;
  const isFutureWeek = weekStart(dayStr) > weekStart(todayStr);

  // Apple Health's deduplicated total is the truth. Today: the health context's
  // live read. Other days: the week read from HealthKit, falling back to the
  // server copy until it loads. Never take the max of the two: they can differ
  // by a few steps and the number would jump between them.
  const isTodaySel = dayStr === todayStr;
  const hkDay = days[selIdx]?.steps;
  const steps = isTodaySel
    ? (data?.steps ?? hkDay ?? 0)
    : (hkDay != null && days.length > 0 ? hkDay : (data?.steps ?? 0));
  const shown = useCountUp(steps, delay);
  const goalComplete = steps >= stepsGoal;
  const accent = stepsTone(P.isDark, goalComplete);
  const pct = Math.round(Math.min(steps / Math.max(stepsGoal, 1), 1) * 100);
  const dist = distanceValue(
    data?.distance ?? 0,
    (data?.distance_unit as DistanceUnit) ?? 'km',
    profileUnit,
  );
  const toGo = Math.max(stepsGoal - steps, 0);

  // Monday-first week; zeros until HealthKit answers. The selected day's bar
  // takes the shown count, so it fills even before the week has loaded.
  // Other days fill in a softer steps blue; only the selected day gets the full
  // gradient, the spotlight and the coloured label.
  const otherBar = `${stepsTone(P.isDark, false).iconBg}${P.isDark ? '80' : '73'}`;
  const week = DAY_LETTERS.map((letter, i) => {
    const isSelected = i === selIdx;
    const daySteps = days[i]?.steps ?? 0;
    return { letter, isSelected, steps: isSelected ? steps : daySteps };
  });
  // Headroom above the goal so the goal line never sits on the top edge.
  const scaleMax = Math.max(stepsGoal * 1.15, ...week.map((d) => d.steps), 1);
  const goalLineY = (stepsGoal / scaleMax) * BAR_AREA;

  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    grow.setValue(0);
    Animated.timing(grow, {
      toValue: 1,
      duration: 700,
      delay: delay + 120,
      easing: Easing.out(Easing.back(1.2)),
      useNativeDriver: false,
    }).start();
  }, [days, delay, grow]);

  // Spotlight capsule slides to the selected day.
  const spot = useRef(new Animated.Value(selIdx * BAR_STEP)).current;
  useEffect(() => {
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) {
        spot.setValue(selIdx * BAR_STEP);
        return;
      }
      Animated.spring(spot, {
        toValue: selIdx * BAR_STEP,
        damping: 18,
        stiffness: 220,
        mass: 0.8,
        useNativeDriver: true,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [selIdx, spot]);

  const palette = { card: P.card, cardEdge: P.cardEdge, isDark: P.isDark };

  return (
    <GradientCard
      accent={accent}
      palette={palette}
      layout="full"
      delay={delay}
      contentStyle={s.wideCard}
    >
      <CardHeader
        P={P}
        icon="footsteps"
        color={accent.iconBg}
        soft={accent.iconSoft}
        label="Steps"
        trail={
          goalComplete ? (
            <Ionicons name="checkmark-circle" size={20} color={accent.iconBg} />
          ) : (
            <View style={[s.pill, { backgroundColor: accent.iconSoft }]}>
              <Text style={[s.pillText, { color: accent.iconBg }]}>
                {pct}%
              </Text>
            </View>
          )
        }
      />

      <View style={s.wideBody}>
        <View style={s.wideValues}>
          <Text style={[s.value, { color: P.text, fontFamily: valueFont(P.isDark) }]} numberOfLines={1}>
            {shown.toLocaleString()}
            <Text style={[s.valueUnit, { color: P.textFaint }]}> steps</Text>
          </Text>
          <View style={s.subRow}>
            <Text style={[s.sub, { color: P.textFaint }]} numberOfLines={1}>
              {dist} {distanceUnitLabel(profileUnit)}
            </Text>
            <View style={[s.subDivider, { backgroundColor: P.textFaint }]} />
            <Text style={[s.sub, { color: P.textFaint }]} numberOfLines={1}>
              {goalComplete ? 'Goal smashed' : `${toGo.toLocaleString()} to go`}
            </Text>
          </View>
        </View>

        <View style={s.bars} accessibilityLabel="Steps this week">
          <Animated.View
            pointerEvents="none"
            style={[
              s.spotlight,
              { backgroundColor: accent.iconSoft, transform: [{ translateX: spot }] },
            ]}
          />
          <View
            pointerEvents="none"
            style={[s.goalLine, { bottom: BAR_LABEL_SPACE + goalLineY, borderColor: P.textFaint }]}
          />
          {week.map((d, i) => {
            // Every day gets an empty track; only days with steps fill it.
            const isFuture = isFutureWeek || (todayIdx >= 0 && i > todayIdx);
            const target =
              isFuture || d.steps <= 0
                ? 0
                : Math.max((d.steps / scaleMax) * BAR_AREA, BAR_MIN);
            const height = grow.interpolate({
              inputRange: [0, 1],
              outputRange: [0, target],
            });
            return (
              <View
                key={i}
                style={s.barCol}
                accessible
                accessibilityLabel={`${DAY_NAMES[i]}, ${d.steps.toLocaleString()} steps${d.isSelected ? ', selected' : ''}`}
              >
                <View style={[s.barTrack, { backgroundColor: d.isSelected ? 'transparent' : P.hair }]}>
                  <Animated.View
                    style={[
                      s.bar,
                      { height, backgroundColor: d.isSelected ? accent.iconBg : otherBar },
                    ]}
                  >
                    {d.isSelected ? (
                      <LinearGradient
                        colors={[`${accent.iconBg}B3`, accent.iconBg]}
                        style={StyleSheet.absoluteFill}
                      />
                    ) : null}
                  </Animated.View>
                </View>
                <Text
                  style={[
                    s.barLabel,
                    {
                      color: d.isSelected ? accent.iconBg : P.textFaint,
                      fontFamily: d.isSelected ? 'Archivo_600SemiBold' : 'Archivo_500Medium',
                    },
                  ]}
                >
                  {d.letter}
                </Text>
                <View
                  style={[
                    s.todayDot,
                    { backgroundColor: i === todayIdx && !d.isSelected ? P.textFaint : 'transparent' },
                  ]}
                />
              </View>
            );
          })}
        </View>
      </View>
    </GradientCard>
  );
}

// ── Segment cards (Eaten, Burn) ────────────────────────────────────────────
// Big number over its goal, with 10 blocks that light up like a game health bar.

const SEGMENTS = 10;

function SegmentMetricCard({
  P,
  accent,
  icon,
  label,
  value,
  goal,
  color: colorProp,
  delay,
  style,
}: {
  P: DailyBudgetMetricsPalette;
  accent: CardAccent;
  icon: IoniconName;
  label: string;
  value: number;
  goal: number;
  /** Overrides the accent for the lit blocks (e.g. over budget). */
  color?: string;
  delay: number;
  style?: ViewStyle;
}) {
  const shown = useCountUp(value, delay);
  const progress = value / Math.max(goal, 1);
  const done = progress >= 1;
  const filled = Math.min(Math.round(progress * SEGMENTS), SEGMENTS);
  // Blocks light up one by one, trailing the number count-up slightly.
  const lit = useCountUp(filled, delay + 120);
  const color = colorProp ?? accent.iconBg;
  const palette = { card: P.card, cardEdge: P.cardEdge, isDark: P.isDark };

  return (
    <GradientCard
      accent={accent}
      palette={palette}
      layout="metric"
      delay={delay}
      style={{ ...s.cell, ...style }}
      contentStyle={s.segCard}
    >
      <CardHeader
        P={P}
        icon={icon}
        color={accent.iconBg}
        soft={accent.iconSoft}
        label={label}
        trail={done ? <Ionicons name="checkmark-circle" size={18} color={color} /> : undefined}
      />

      <View style={s.segBody}>
        <Text
          style={[s.value, { color: P.text, fontFamily: valueFont(P.isDark) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {shown.toLocaleString()}
          <Text style={[s.valueUnit, { color: P.textFaint }]}> / {goal.toLocaleString()}</Text>
        </Text>
        <View
          style={s.segments}
          accessibilityRole="progressbar"
          accessibilityLabel={`${label} ${Math.round(Math.min(progress, 1) * 100)} percent of goal`}
        >
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <View
              key={i}
              style={[s.segment, { backgroundColor: i < lit ? color : P.hair }]}
            />
          ))}
        </View>
      </View>
    </GradientCard>
  );
}

const s = StyleSheet.create({
  grid: {
    gap: 10,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  cell: {
    flex: 1,
    minWidth: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  headerMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
    minWidth: 0,
  },
  iconWell: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 13,
    letterSpacing: -0.15,
  },
  pill: {
    minHeight: 24,
    paddingHorizontal: 9,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillText: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  value: {
    fontSize: 32,
    lineHeight: 35,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  valueUnit: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 12,
    letterSpacing: -0.1,
  },
  sub: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 12,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },

  // Steps
  wideCard: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  wideBody: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 12,
  },
  wideValues: {
    flexShrink: 1,
    minWidth: 0,
    paddingBottom: 2,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  subDivider: {
    width: 1,
    height: 12,
    marginTop: 3,
    opacity: 0.6,
  },
  bars: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: BAR_GAP,
  },
  goalLine: {
    position: 'absolute',
    left: -4,
    right: -4,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    opacity: 0.55,
    zIndex: 1,
  },
  barCol: {
    alignItems: 'center',
    gap: 5,
  },
  barTrack: {
    width: BAR_W,
    height: BAR_AREA,
    borderRadius: 6,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  bar: {
    width: '100%',
    borderRadius: 6,
    overflow: 'hidden',
  },
  // Soft capsule behind the selected column (bar + letter + dot row).
  spotlight: {
    position: 'absolute',
    left: -4,
    top: -6,
    bottom: -2,
    width: BAR_W + 8,
    borderRadius: 14,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: -2,
  },
  barLabel: {
    fontSize: 11,
    lineHeight: 14,
  },

  // Segment cards
  segCard: {
    minHeight: 124,
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
  },
  segBody: {
    flex: 1,
    justifyContent: 'flex-end',
    marginTop: 12,
    gap: 9,
  },
  segments: {
    flexDirection: 'row',
    gap: 3,
  },
  segment: {
    flex: 1,
    height: 10,
    borderRadius: 3,
  },
});
