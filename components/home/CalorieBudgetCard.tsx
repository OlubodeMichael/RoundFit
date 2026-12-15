import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useEffect, useRef, useState } from 'react';

import Ionicons from '@expo/vector-icons/Ionicons';

import { ChunkyArcGauge } from '@/components/home/ChunkyArcGauge';
import type { MacroItem } from '@/components/home/MacrosCard';

// ── Palette subset required by this card ─────────────────────────────────────
export interface CalorieBudgetPalette {
  card:         string;
  cardEdge:     string;
  sunken:       string;
  text:         string;
  textDim:      string;
  textFaint:    string;
  hair:         string;
  calories:     string;
  caloriesSoft: string;
  protein:      string;
  proteinSoft:  string;
  carbs:        string;
  fat:          string;
  water:        string;
  waterSoft:    string;
  isDark:       boolean;
}

// Light palette — used by the auth screen preview
export const LIGHT_CALORIE_PALETTE: CalorieBudgetPalette = {
  card:         '#FFFFFF',
  cardEdge:     'rgba(15,23,42,0.06)',
  sunken:       '#F1F1F4',
  text:         '#09090B',
  textDim:      '#52525B',
  textFaint:    '#A1A1AA',
  hair:         'rgba(15,23,42,0.08)',
  calories:     '#EA580C',
  caloriesSoft: 'rgba(234,88,12,0.10)',
  protein:      '#10B981',
  proteinSoft:  'rgba(16,185,129,0.10)',
  carbs:        '#D97706',
  fat:          '#7C3AED',
  water:        '#0EA5E9',
  waterSoft:    'rgba(14,165,233,0.10)',
  isDark:       false,
};

// NOTE: the old "ACTIVITY BONUS +X cal" row was removed deliberately. The
// calorie budget is TDEE × activity multiplier + goal delta — daily activity
// is already priced in, and `remaining` (goal − eaten) never added the burn
// back. Showing active calories as "earned bonus" promised calories the math
// never granted (and double-counted activity for HealthKit users). Burn is
// surfaced honestly in the Burn metric card below this one.

// ── CalorieBudgetCard ─────────────────────────────────────────────────────────
export function CalorieBudgetCard({
  P,
  delay = 0,
  eaten,
  goal,
  remaining,
  macros = [],
  date,
}: {
  P: CalorieBudgetPalette;
  delay?: number;
  eaten: number;
  goal: number;
  remaining: number;
  /** Protein / carbs / fat, shown under the gauge. */
  macros?: MacroItem[];
  /** Day being shown; labels the gauge ("Today" or "20 Aug"). */
  date?: Date;
}) {
  const isOver   = eaten > goal;
  const eatenPct = Math.min(eaten / Math.max(goal, 1), 1);

  const countAnim = useRef(new Animated.Value(0)).current;
  const [displayed, setDisplayed] = useState(0);
  useEffect(() => {
    const id = countAnim.addListener(({ value }) => setDisplayed(Math.round(value)));
    // Math.abs: when over budget the hero shows the overage ("300 over
    // budget"), not a clamped 0.
    Animated.timing(countAnim, { toValue: eaten, duration: 1200, delay: delay + REVEAL_AFTER, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => countAnim.removeListener(id);
  }, [eaten]); // eslint-disable-line react-hooks/exhaustive-deps

  const fillAnim = useRef(new Animated.Value(0)).current;
  const [gaugeProgress, setGaugeProgress] = useState(0);
  useEffect(() => {
    const id = fillAnim.addListener(({ value }) => setGaugeProgress(value));
    Animated.timing(fillAnim, { toValue: eatenPct, duration: 1400, delay: delay + REVEAL_AFTER, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => fillAnim.removeListener(id);
  }, [eatenPct]); // eslint-disable-line react-hooks/exhaustive-deps

  const entrance = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(entrance, { toValue: 1, duration: 620, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Gentle idle pulse for the knob halo and the macro head ticks.
  const pulse = usePulse();

  const translateY = entrance.interpolate({ inputRange: [0, 1], outputRange: [28, 0] });
  const pctEaten   = Math.round((eaten / Math.max(goal, 1)) * 100);
  const accent     = P.calories;
  const fill       = isOver ? '#F08A7E' : P.isDark ? '#F08A4B' : '#F4A574';
  const track      = P.isDark ? '#2C2C2E' : '#EEECE8';
  const dateLabel  = !date || isSameDay(date, new Date())
    ? 'Today'
    : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <Animated.View
      style={[
        hs.shadow,
        {
          backgroundColor: P.card,
          opacity:       entrance,
          transform:     [{ translateY }],
          shadowOpacity: P.isDark ? 0.45 : 0.1,
        },
      ]}
    >
      {/* Outer layer casts the shadow; this inner layer clips to the corners.
          On iOS a view with overflow: hidden cannot show its own shadow. */}
      <View style={[hs.card, { backgroundColor: P.card }]}>
      <View style={hs.body}>

        {/* Header */}
        <View style={hs.topRow}>
          <View style={[hs.leftPill, { backgroundColor: tint(accent, P.isDark ? 0.18 : 0.1) }]}>
            <Text style={[hs.leftPillText, { color: P.isDark ? '#FFE3D6' : accent }]}>
              {isOver
                ? `${Math.abs(remaining).toLocaleString()} kcal over`
                : `${Math.max(remaining, 0).toLocaleString()} kcal left`}
            </Text>
          </View>
          <Text style={[hs.pctEaten, { color: P.textDim }]}>{pctEaten}% eaten</Text>
        </View>

        {/* Gauge: chunky rounded segments filling left to right */}
        <View style={hs.gaugeWrap}>
          <ChunkyArcGauge progress={gaugeProgress} fillColor={fill} trackColor={track}>
            <Ionicons name="flash" size={20} color={fill} />
            <Text style={[hs.date, { color: P.textDim }]}>{dateLabel}</Text>
            <Text
              style={[hs.heroNum, { color: P.text }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {displayed.toLocaleString()} kcal
            </Text>
            <Text style={[hs.heroSub, { color: isOver ? '#E5484D' : fill }]}>
              Goal {goal.toLocaleString()} kcal
            </Text>
          </ChunkyArcGauge>
        </View>

        {/* Macros: inset panel, three columns, tick bars with a glowing head */}
        {macros.length > 0 ? (
          <View
            style={[
              hs.macroPanel,
              {
                backgroundColor: P.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.03)',
                borderColor:     P.isDark ? 'rgba(255,255,255,0.08)' : P.hair,
              },
            ]}
          >
            {macros.map((m, idx) => (
              <View key={m.key} style={hs.macroColWrap}>
                {idx > 0 ? <View style={[hs.macroDivider, { backgroundColor: P.hair }]} /> : null}
                <MacroColumn
                  P={P}
                  item={m}
                  color={P[m.accent]}
                  delay={delay + REVEAL_AFTER + 250 + idx * 140}
                  pulse={pulse}
                />
              </View>
            ))}
          </View>
        ) : null}

      </View>
      </View>
    </Animated.View>
  );
}

const MACRO_TICKS = 16;

/** Wait for the card's entrance (620ms) to mostly finish before filling. */
const REVEAL_AFTER = 380;

/** 0 → 1 loop (1.8s) for idle glows. Native driver: no JS work per frame. */
function usePulse(): Animated.Value {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return v;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function tint(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function MacroColumn({
  P,
  item,
  color,
  delay,
  pulse,
}: {
  P: CalorieBudgetPalette;
  item: MacroItem;
  color: string;
  delay: number;
  pulse: Animated.Value;
}) {
  const filled = Math.min(
    Math.round((item.cur / Math.max(item.goal, 1)) * MACRO_TICKS),
    MACRO_TICKS,
  );
  // Ticks fill one by one; the last filled tick is the glowing head.
  const anim = useRef(new Animated.Value(0)).current;
  const [lit, setLit] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value }) => setLit(Math.round(value)));
    Animated.timing(anim, { toValue: filled, duration: 900, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [filled, anim]); // eslint-disable-line react-hooks/exhaustive-deps
  const head = lit - 1;

  return (
    <View style={hs.macroCol}>
      <Text style={[hs.macroLabel, { color: P.textDim }]} numberOfLines={1}>
        {item.label}
      </Text>
      <Text style={hs.macroValueRow} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        <Text style={[hs.macroValue, { color: P.text }]}>{item.cur} g</Text>
        <Text style={[hs.macroGoal, { color: P.textFaint }]}> / {item.goal}</Text>
      </Text>
      <View style={hs.macroTicks}>
        {Array.from({ length: MACRO_TICKS }, (_, i) => {
          const isHead = i === head;
          return (
            <Animated.View
              key={i}
              style={[
                hs.macroTick,
                isHead && hs.macroTickHead,
                isHead
                  ? { opacity: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.55, 1] }) }
                  : null,
                {
                  backgroundColor: isHead
                    ? color
                    : i < lit
                      ? tint(color, 0.55)
                      : P.isDark
                        ? 'rgba(255,255,255,0.12)'
                        : 'rgba(15,23,42,0.10)',
                },
                isHead ? { shadowColor: color } : null,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
}

const hs = StyleSheet.create({
  shadow: {
    borderRadius:  22,
    shadowColor:   '#000',
    shadowRadius:  16,
    shadowOffset:  { width: 0, height: 8 },
  },
  card: {
    borderRadius: 22,
    overflow:     'hidden',
    ...Platform.select({ android: { elevation: 3 } }),
  },
  body: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 },
  topRow:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  leftPill:     { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  leftPillText: { fontFamily: 'Archivo_600SemiBold', fontSize: 13 },
  pctEaten:     { fontFamily: 'Archivo_600SemiBold', fontSize: 13, fontVariant: ['tabular-nums'] },
  gaugeWrap:    { alignItems: 'center', marginTop: 12 },
  date:    { fontSize: 15, fontWeight: '500', marginTop: 8 },
  heroNum: {
    fontSize:      36,
    fontWeight:    '700',
    letterSpacing: -1,
    textAlign:     'center',
    marginTop:     2,
    maxWidth:      176,
    fontVariant:   ['tabular-nums'],
  },
  heroSub: { fontSize: 15, fontWeight: '600', textAlign: 'center', marginTop: 2 },
  macroPanel: {
    flexDirection:   'row',
    marginTop:       16,
    borderRadius:    18,
    borderWidth:     1,
    paddingVertical: 14,
  },
  macroColWrap:  { flex: 1, flexDirection: 'row' },
  macroDivider:  { width: 1, marginVertical: 2 },
  macroCol:      { flex: 1, minWidth: 0, paddingHorizontal: 12 },
  macroLabel:    { fontFamily: 'Archivo_500Medium', fontSize: 12 },
  macroValueRow: { marginTop: 5 },
  macroValue:    { fontFamily: 'Archivo_600SemiBold', fontSize: 19, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  macroGoal:     { fontFamily: 'Archivo_500Medium', fontSize: 12, fontVariant: ['tabular-nums'] },
  macroTicks:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 18, marginTop: 10 },
  macroTick:     { width: 2.5, height: 13, borderRadius: 1.25 },
  macroTickHead: {
    width:         3.5,
    height:        18,
    borderRadius:  1.75,
    shadowOpacity: 0.9,
    shadowRadius:  4,
    shadowOffset:  { width: 0, height: 0 },
  },
});
