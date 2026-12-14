import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { GradientCard, getCardAccent } from '@/components/ui/GradientCard';
import { useHourlySteps } from '@/hooks/use-hourly-steps';
import { useStepsTarget } from '@/hooks/use-steps-target';
import { usePalette } from '@/lib/log-theme';

const CHART_H = 168;
const Y_AXIS_W = 42;
const HOURS = 24;
/** Vertical guides + labels every 6 hours. */
const X_MARKS = [
  { h: 0, label: '12 AM' },
  { h: 6, label: '6 AM' },
  { h: 12, label: '12 PM' },
  { h: 18, label: '6 PM' },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Round step (1, 2, 2.5, 5 × 10ⁿ) so 3 gridlines cover the peak. */
function niceStep(peak: number): number {
  const raw = Math.max(peak, 1) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * mag >= raw) return m * mag;
  }
  return 10 * mag;
}

/**
 * Today's steps by hour, laid out like the Health app's step chart: total on
 * top, gridlines with values on the right, dashed 6-hour guides, one bar per
 * hour. RoundFit colors and type.
 */
export function StepsTodayCard({ delay = 0, refreshKey = 0 }: { delay?: number; refreshKey?: number }) {
  const P = usePalette();
  const stepsGoal = useStepsTarget();
  const { hours, total, currentHour, isConnected, refetch } = useHourlySteps();
  const goalComplete = total >= stepsGoal;
  const accent = getCardAccent('steps', P.isDark, { goalComplete });
  const palette = { card: P.card, cardEdge: P.cardEdge, isDark: P.isDark };

  useEffect(() => {
    if (refreshKey > 0) refetch();
  }, [refreshKey, refetch]);

  const [width, setWidth] = useState(0);
  const plotW = Math.max(width - Y_AXIS_W, 1);
  const slot = plotW / HOURS;
  const barW = Math.max(slot * 0.62, 2);

  const peak = Math.max(...hours, 0);
  const step = niceStep(peak || 300);
  const yMax = step * 3;
  const ticks = [0, step, step * 2, step * 3];

  const dateLabel = useMemo(() => {
    const d = new Date();
    return `Today, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }, []);

  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    grow.setValue(0);
    Animated.timing(grow, {
      toValue: 1,
      duration: 650,
      delay: delay + 120,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [hours, delay, grow]);

  const grid = P.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.10)';
  const guide = P.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';

  return (
    <GradientCard
      variant="steps"
      accentOptions={{ goalComplete }}
      palette={palette}
      layout="full"
      delay={delay}
      contentStyle={s.card}
    >
      <Text style={[s.eyebrow, { color: P.textFaint }]}>TOTAL</Text>
      <Text style={s.valueRow}>
        <Text style={[s.value, { color: P.text, fontFamily: valueFont(P.isDark) }]}>
          {total.toLocaleString()}
        </Text>
        <Text style={[s.unit, { color: P.textFaint }]}> steps</Text>
      </Text>
      <Text style={[s.date, { color: P.textDim }]}>{dateLabel}</Text>

      <View
        style={s.chart}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessibilityLabel={`${total} steps today, by hour`}
      >
        {width > 0 ? (
          <>
            <Svg width={width} height={CHART_H} style={StyleSheet.absoluteFill}>
              {/* Horizontal gridlines */}
              {ticks.map((t) => {
                const y = CHART_H - (t / yMax) * CHART_H;
                const yy = Math.min(Math.max(y, 0.5), CHART_H - 0.5);
                return (
                  <Line key={`h${t}`} x1={0} x2={plotW} y1={yy} y2={yy} stroke={grid} strokeWidth={1} />
                );
              })}
              {/* Dashed 6-hour guides (and the right edge) */}
              {[...X_MARKS.map((m) => m.h), HOURS].map((h) => {
                const x = Math.min(Math.max(h * slot, 0.5), plotW - 0.5);
                return (
                  <Line
                    key={`v${h}`}
                    x1={x}
                    x2={x}
                    y1={0}
                    y2={CHART_H}
                    stroke={guide}
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                );
              })}
            </Svg>

            {/* Bars */}
            {hours.map((n, h) => {
              if (h > currentHour || n <= 0) return null;
              const target = Math.max((n / yMax) * CHART_H, 2);
              const height = grow.interpolate({ inputRange: [0, 1], outputRange: [0, target] });
              return (
                <Animated.View
                  key={h}
                  style={[
                    s.bar,
                    {
                      left: h * slot + (slot - barW) / 2,
                      width: barW,
                      height,
                      backgroundColor: accent.iconBg,
                    },
                  ]}
                />
              );
            })}

            {/* Y axis values, right side */}
            {ticks.map((t) => {
              const y = CHART_H - (t / yMax) * CHART_H;
              return (
                <Text
                  key={`y${t}`}
                  style={[s.yLabel, { color: P.textFaint, top: Math.min(Math.max(y - 8, -6), CHART_H - 10) }]}
                >
                  {t.toLocaleString()}
                </Text>
              );
            })}
          </>
        ) : null}
      </View>

      {/* X axis labels, left-aligned to each guide like Health */}
      <View style={[s.xAxis, { width: plotW }]}>
        {X_MARKS.map(({ h, label }) => (
          <Text key={label} style={[s.xLabel, { color: P.textFaint, left: h * slot + 4 }]}>
            {label}
          </Text>
        ))}
      </View>

      {!isConnected ? (
        <Text style={[s.hint, { color: P.textFaint }]}>Connect Apple Health to see hourly steps</Text>
      ) : null}
    </GradientCard>
  );
}

function valueFont(isDark: boolean): string {
  return isDark ? 'BarlowCondensed_800ExtraBold' : 'BarlowCondensed_700Bold';
}

const s = StyleSheet.create({
  card: {
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  eyebrow: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  valueRow: {
    marginTop: 2,
  },
  value: {
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  unit: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 16,
  },
  date: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 13,
    marginTop: 1,
  },
  chart: {
    height: CHART_H,
    marginTop: 16,
  },
  bar: {
    position: 'absolute',
    bottom: 0,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  yLabel: {
    position: 'absolute',
    right: 0,
    width: Y_AXIS_W - 6,
    textAlign: 'right',
    fontFamily: 'Archivo_500Medium',
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  xAxis: {
    height: 18,
    marginTop: 5,
  },
  xLabel: {
    position: 'absolute',
    fontFamily: 'Archivo_500Medium',
    fontSize: 11,
  },
  hint: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
  },
});
