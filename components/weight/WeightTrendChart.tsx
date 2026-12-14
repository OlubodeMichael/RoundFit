import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Circle, Defs, LinearGradient, Line, Stop } from 'react-native-svg';

import type { WeightEntry } from '@/context/weight-context';
import type { usePalette } from '@/lib/log-theme';

// Shared weight trend chart used by both the Weight log screen and the Weight
// history (progress) screen so the two never drift / mismatch.

type RangeKey = '1W' | '1M' | '3M' | 'ALL';
const RANGES: RangeKey[] = ['1W', '1M', '3M', 'ALL'];

const CHART_H = 170;
const Y_AXIS_W = 40; // left column for weight labels
const PLOT_PX = 14; // inner horizontal padding so end dots aren't clipped
const PLOT_PY = 12;
const KG_TO_LB = 2.20462;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function svgLine(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const cpX = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
    d += ` C ${cpX} ${pts[i - 1].y.toFixed(1)},${cpX} ${pts[i].y.toFixed(1)},${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return d;
}

function svgFill(pts: { x: number; y: number }[]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)} ${CHART_H} L ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const cpX = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
    d += ` C ${cpX} ${pts[i - 1].y.toFixed(1)},${cpX} ${pts[i].y.toFixed(1)},${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  d += ` L ${pts[pts.length - 1].x.toFixed(1)} ${CHART_H} Z`;
  return d;
}

function daysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

/** Round step (1, 2, 2.5, 5 x 10^n) so ~3 gridlines cover the span. */
function niceStep(span: number): number {
  const raw = Math.max(span, 0.5) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * mag >= raw) return m * mag;
  return 10 * mag;
}

function shortDate(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export interface WeightTrendChartProps {
  /** Weight entries, newest-first (as provided by useWeight). */
  entries: WeightEntry[];
  /** Accent colour for the line / fill / dots (typically palette.weight). */
  accent: string;
  palette: ReturnType<typeof usePalette>;
  /**
   * Starting point (the onboarding weight). Drawn first, so one weigh-in after
   * onboarding already makes a line.
   */
  baseline?: WeightEntry | null;
  /** Unit for the axis labels. Defaults to kg. */
  unit?: 'lb' | 'kg';
}

export function WeightTrendChart({ entries, accent, palette: P, baseline, unit = 'kg' }: WeightTrendChartProps) {
  const [range, setRange] = useState<RangeKey>('ALL');
  const [chartW, setChartW] = useState(0);
  const toDisplay = (kg: number) => (unit === 'lb' ? kg * KG_TO_LB : kg);

  // Oldest -> newest, with the onboarding weight first when it predates every log.
  const allAsc = useMemo(() => {
    const asc = [...entries].reverse();
    // Strictly older: once the backend stores the onboarding weight as the first
    // entry (same timestamp), the local baseline would just duplicate it.
    if (baseline && (asc.length === 0 || baseline.logged_at < asc[0].logged_at)) {
      return [baseline, ...asc];
    }
    return asc;
  }, [entries, baseline]);

  const series = useMemo(() => {
    const since =
      range === '1W' ? daysAgo(7) : range === '1M' ? daysAgo(30) : range === '3M' ? daysAgo(90) : null;
    const inRange = since ? allAsc.filter((e) => e.logged_at >= since) : allAsc;
    // One point in range: carry in the last earlier point so there is a line.
    if (inRange.length === 1) {
      const idx = allAsc.indexOf(inRange[0]);
      if (idx > 0) return [allAsc[idx - 1], inRange[0]];
    }
    return inRange;
  }, [allAsc, range]);

  // Y scale in display units, snapped to round gridlines.
  const scale = useMemo(() => {
    const vals = series.map((e) => toDisplay(e.weight_kg));
    if (!vals.length) return null;
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    const minSpan = unit === 'lb' ? 2 : 1;
    if (hi - lo < minSpan) {
      const mid = (hi + lo) / 2;
      lo = mid - minSpan / 2;
      hi = mid + minSpan / 2;
    }
    const step = niceStep(hi - lo);
    const yMin = Math.floor(lo / step) * step;
    const yMax = Math.ceil(hi / step) * step;
    const ticks: number[] = [];
    for (let v = yMin; v <= yMax + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
    return { yMin, yMax, ticks, step };
  }, [series, unit]); // eslint-disable-line react-hooks/exhaustive-deps

  const plotW = Math.max(chartW - Y_AXIS_W, 1);
  const yFor = (v: number) =>
    scale ? PLOT_PY + (1 - (v - scale.yMin) / (scale.yMax - scale.yMin || 1)) * (CHART_H - PLOT_PY * 2) : CHART_H / 2;

  const chartPoints = useMemo(() => {
    if (!chartW || !series.length || !scale) return [];
    const n = series.length;
    const innerW = plotW - PLOT_PX * 2;
    return series.map((e, i) => ({
      x: Y_AXIS_W + PLOT_PX + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW),
      y: yFor(toDisplay(e.weight_kg)),
      isLatest: i === n - 1,
    }));
  }, [chartW, series, scale, plotW]); // eslint-disable-line react-hooks/exhaustive-deps

  // X labels: first and last always, a couple in between when there's room.
  const xLabels = useMemo(() => {
    if (!chartPoints.length) return [];
    const n = chartPoints.length;
    const want = Math.min(n, 4);
    const idxs = new Set<number>();
    for (let k = 0; k < want; k++) idxs.add(want === 1 ? 0 : Math.round((k / (want - 1)) * (n - 1)));
    return [...idxs].map((i) => ({
      x: chartPoints[i].x,
      text: series[i] === allAsc[0] && allAsc.length > 1 ? 'Start' : shortDate(series[i].logged_at),
    }));
  }, [chartPoints, series, allAsc]);

  const grid = P.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)';
  const fmt = (v: number) => (scale && scale.step < 1 ? v.toFixed(1) : String(Math.round(v)));

  return (
    <>
      {/* Range segment */}
      <View style={[styles.segment, { backgroundColor: P.sunken, borderColor: P.cardEdge }]}>
        {RANGES.map((r) => {
          const active = r === range;
          return (
            <Pressable
              key={r}
              onPress={() => setRange(r)}
              style={({ pressed }) => [
                styles.segCell,
                active && { backgroundColor: P.card },
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={[styles.segText, { color: active ? P.text : P.textFaint }]}>{r}</Text>
            </Pressable>
          );
        })}
      </View>

      {series.length >= 1 && scale ? (
        <>
          <View
            style={styles.chartWrap}
            onLayout={(e) => setChartW(e.nativeEvent.layout.width)}
            accessible
            accessibilityLabel={`Weight from ${fmt(toDisplay(series[0].weight_kg))} to ${fmt(
              toDisplay(series[series.length - 1].weight_kg),
            )} ${unit}`}
          >
            {chartW > 0 && (
              <Svg width={chartW} height={CHART_H}>
                <Defs>
                  <LinearGradient id="wgFill" x1="0" y1="0" x2="0" y2="1">
                    <Stop offset="0" stopColor={accent} stopOpacity={0.28} />
                    <Stop offset="1" stopColor={accent} stopOpacity={0} />
                  </LinearGradient>
                </Defs>

                {/* Gridlines */}
                {scale.ticks.map((t) => (
                  <Line
                    key={t}
                    x1={Y_AXIS_W}
                    x2={chartW}
                    y1={yFor(t)}
                    y2={yFor(t)}
                    stroke={grid}
                    strokeWidth={1}
                    strokeDasharray="3 4"
                  />
                ))}

                {chartPoints.length >= 2 && (
                  <>
                    <Path d={svgFill(chartPoints)} fill="url(#wgFill)" />
                    <Path
                      d={svgLine(chartPoints)}
                      fill="none"
                      stroke={accent}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}
                {chartPoints.map((p, i) => (
                  <Circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={p.isLatest ? 6 : 4}
                    fill={p.isLatest ? accent : P.card}
                    stroke={accent}
                    strokeWidth={p.isLatest ? 0 : 2}
                  />
                ))}
              </Svg>
            )}

            {/* Y axis labels */}
            {chartW > 0 &&
              scale.ticks.map((t) => (
                <Text
                  key={t}
                  style={[styles.yLabel, { color: P.textFaint, top: yFor(t) - 7 }]}
                  numberOfLines={1}
                >
                  {fmt(t)}
                </Text>
              ))}
          </View>

          {/* X axis labels */}
          <View style={styles.xAxis}>
            {xLabels.map((l, i) => (
              <Text
                key={i}
                style={[styles.xLabel, { color: P.textFaint, left: l.x - 30 }]}
                numberOfLines={1}
              >
                {l.text}
              </Text>
            ))}
          </View>
          <Text style={[styles.unitNote, { color: P.textFaint }]}>Weight in {unit}</Text>
        </>
      ) : (
        <View style={{ paddingVertical: 20, alignItems: 'center' }}>
          <Text style={{ color: P.textFaint, fontSize: 13, fontWeight: '500' }}>
            Log your weight to start your chart
          </Text>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row', padding: 3, borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth, marginBottom: 20,
  },
  segCell: {
    flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 10,
  },
  segText: {
    fontSize: 11, fontWeight: '800', letterSpacing: 0.3,
  },
  chartWrap: {
    height: CHART_H,
  },
  yLabel: {
    position: 'absolute',
    left: 0,
    width: Y_AXIS_W - 8,
    textAlign: 'right',
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  xAxis: {
    height: 16,
    marginTop: 8,
  },
  xLabel: {
    position: 'absolute',
    width: 60,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
  },
  unitNote: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 6,
    textAlign: 'right',
  },
});
