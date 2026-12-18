import * as Haptics from 'expo-haptics';
import { posthog } from '@/lib/posthog';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { ChunkyArcGauge } from '@/components/home/ChunkyArcGauge';
import { SegmentedDial } from '@/components/home/SegmentedDial';
import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, useSheetColors, type SheetColors } from '@/components/ui/sheet-kit';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { useUnits } from '@/hooks/use-units';
import type { SessionRecapData, SessionRecapSet } from '@/types/session-recap';
import { fetchHeartRateSamplesDuringWindow } from '@/utils/healthkit';
import type { SessionMetricsSource } from '@/utils/session-metrics';

export interface WorkoutSessionRecapSheetProps {
  visible: boolean;
  data: SessionRecapData | null;
  onDone: () => void;
}

type HrPoint = { timestamp: Date; bpm: number };

// ── Design tokens ──────────────────────────────────────────────────────────

/** Monochrome: zones and exercises are told apart by ink strength, not hue. */
const ZONES = [
  { name: 'Easy',      from: 0.5, ink: 0.18 },
  { name: 'Fat burn',  from: 0.6, ink: 0.34 },
  { name: 'Aerobic',   from: 0.7, ink: 0.52 },
  { name: 'Threshold', from: 0.8, ink: 0.74 },
  { name: 'Max',       from: 0.9, ink: 1 },
] as const;
const EXERCISE_INK = [1, 0.55, 0.3, 0.8, 0.42, 0.2];

/** The app's single accent, used in shades. Everything else is monochrome. */
const EFFORT = '#F97316';
const HEART = EFFORT;

/** A hex colour at a given strength. */
function tint(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function formatDuration(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function sourceLabel(source: SessionMetricsSource): string {
  if (source === 'healthkit') return 'Apple Watch';
  if (source === 'delta') return 'Apple Health';
  return 'an estimate';
}

function effortLevel(score: number): { label: string; note: string } {
  if (score < 25) return { label: 'Light', note: 'Easy on the body. Good for recovery days.' };
  if (score < 50) return { label: 'Moderate', note: 'A solid session that builds fitness.' };
  if (score < 75) return { label: 'Hard', note: 'Big effort. Prioritise sleep and protein tonight.' };
  return { label: 'All out', note: 'Maximum effort. Plan an easier day tomorrow.' };
}

function zoneIndex(bpm: number, maxHr: number): number {
  const pct = bpm / maxHr;
  let idx = 0;
  ZONES.forEach((z, i) => { if (pct >= z.from) idx = i; });
  return idx;
}

/** Minutes in each zone from real samples (each lasts until the next, capped at 1 min). */
function timeInZones(points: HrPoint[], maxHr: number): number[] {
  const out = [0, 0, 0, 0, 0];
  for (let i = 0; i < points.length - 1; i++) {
    const secs = Math.min(60, (points[i + 1].timestamp.getTime() - points[i].timestamp.getTime()) / 1000);
    if (secs > 0) out[zoneIndex(points[i].bpm, maxHr)] += secs / 60;
  }
  return out;
}

/** Average samples into `count` evenly spaced buckets for the bar graph. */
function bucket(points: HrPoint[], count: number): (number | null)[] {
  const start = points[0].timestamp.getTime();
  const span = Math.max(1, points[points.length - 1].timestamp.getTime() - start);
  const sums = new Array<number>(count).fill(0);
  const ns = new Array<number>(count).fill(0);
  for (const p of points) {
    const i = Math.min(count - 1, Math.floor(((p.timestamp.getTime() - start) / span) * count));
    sums[i] += p.bpm;
    ns[i] += 1;
  }
  return sums.map((s, i) => (ns[i] ? s / ns[i] : null));
}

/** 0 to 1 on open, used to grow bars from their baseline. */
function useGrow(visible: boolean, delay = 0) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    v.setValue(0);
    Animated.timing(v, {
      toValue: 1,
      duration: 900,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [visible, v, delay]);
  return v;
}

// ── Sheet ──────────────────────────────────────────────────────────────────

export function WorkoutSessionRecapSheet({ visible, data, onDone }: WorkoutSessionRecapSheetProps) {
  const C = useSheetColors();
  const { isDark } = useTheme();
  const { profile } = useProfile();
  const units = useUnits();
  const gaugeTrack = isDark ? '#3A3A3C' : '#E5E5EA';

  // Real heart-rate samples for the session window, read from Apple Health.
  const [fetched, setFetched] = useState<HrPoint[]>([]);
  useEffect(() => {
    if (!visible || !data || data.heartRatePoints || data.startedAt == null || data.endedAt == null) return;
    let alive = true;
    fetchHeartRateSamplesDuringWindow(new Date(data.startedAt), new Date(data.endedAt))
      .then((pts) => { if (alive) setFetched(pts); })
      .catch(() => {});
    return () => { alive = false; };
  }, [visible, data]);
  const hrPoints = data?.heartRatePoints ?? fetched;

  // Effort gauge counts up, then a soft tap.
  const [effort, setEffort] = useState(0);
  const effortAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible || !data) return;
    posthog.capture('workout_recap_viewed', {
      is_strength: data.isStrength,
      strain: data.strainScore ?? null,
      duration_mins: Math.round(data.durationMs / 60_000),
      has_heart_rate: data.avgHeartRate != null,
      set_count: data.sets?.length ?? 0,
    });
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    effortAnim.setValue(0);
    const id = effortAnim.addListener(({ value }) => setEffort(value));
    Animated.timing(effortAnim, {
      toValue: data.strainScore ?? 0,
      duration: 1100,
      delay: 250,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    });
    return () => effortAnim.removeListener(id);
  }, [visible, data, effortAnim]);

  if (!data) return null;

  const maxHr = profile?.age ? Math.round(208 - 0.7 * profile.age) : 190;
  const minutes = data.durationMs / 60_000;
  const burnRate = data.caloriesBurned > 0 && minutes >= 1 ? data.caloriesBurned / minutes : null;
  const level = effortLevel(data.strainScore ?? 0);
  const timeRange =
    data.startedAt != null && data.endedAt != null
      ? `${formatClock(data.startedAt)} to ${formatClock(data.endedAt)}`
      : 'Workout complete';
  const fmtWeight = (kg: number) => `${Math.round(units.toDisplayWeight(kg)).toLocaleString()} ${units.weightUnit}`;

  return (
    <AppModal visible={visible} onClose={onDone} sheetHeight="auto" openAnimation="spring">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View>
          <Text style={[styles.eyebrow, { color: C.secondary }]}>{timeRange}</Text>
          <Text style={[styles.title, { color: C.label }]} numberOfLines={1}>{data.workoutName}</Text>
        </View>

        {/* Effort */}
        <Card C={C}>
          <View style={styles.gaugeWrap}>
            <ChunkyArcGauge progress={effort / 100} fillColor={EFFORT} trackColor={gaugeTrack}>
              <Text style={[styles.effortValue, { color: C.label }]}>{Math.round(effort)}</Text>
              <Text style={[styles.effortLabel, { color: EFFORT }]}>{level.label} effort</Text>
            </ChunkyArcGauge>
          </View>
          <Text style={[styles.effortNote, { color: C.secondary }]}>{level.note}</Text>
          <View style={[styles.statRow, { borderTopColor: C.hair }]}>
            <Stat label="Time" value={formatDuration(data.durationMs)} C={C} />
            <View style={[styles.statDivider, { backgroundColor: C.hair }]} />
            <Stat label="Calories" value={data.caloriesBurned > 0 ? `${data.caloriesBurned}` : '-'} unit="kcal" C={C} />
            <View style={[styles.statDivider, { backgroundColor: C.hair }]} />
            <Stat
              label={data.isStrength ? 'Volume' : 'Burn rate'}
              value={
                data.isStrength
                  ? data.volumeKg ? Math.round(units.toDisplayWeight(data.volumeKg)).toLocaleString() : '-'
                  : burnRate != null ? burnRate.toFixed(1) : '-'
              }
              unit={data.isStrength ? units.weightUnit : 'kcal/min'}
              C={C}
            />
          </View>
        </Card>

        {/* Heart rate */}
        {hrPoints.length >= 4 ? (
          <HeartRateCard
            points={hrPoints}
            maxHr={maxHr}
            avg={data.avgHeartRate}
            max={data.maxHeartRate}
            visible={visible}
            C={C}
          />
        ) : data.avgHeartRate != null ? (
          <Card C={C}>
            <CardTitle icon="heart" title="Heart rate" C={C} />
            <View style={styles.hrNumbers}>
              <BigNumber label="Average" value={data.avgHeartRate} unit="bpm" C={C} />
              {data.maxHeartRate != null && <BigNumber label="Peak" value={data.maxHeartRate} unit="bpm" C={C} />}
            </View>
            <Text style={[styles.note, { color: C.secondary }]}>
              Mostly in the {ZONES[zoneIndex(data.avgHeartRate, maxHr)].name.toLowerCase()} zone. Wear your Apple Watch to see the full graph.
            </Text>
          </Card>
        ) : null}

        {/* Burn goal (cardio) */}
        {!data.isStrength && data.goalPercent != null && data.goalPercent > 0 && (
          <BurnGoalCard percent={data.goalPercent} calories={data.caloriesBurned} visible={visible} C={C} track={gaugeTrack} />
        )}

        {/* Strength charts */}
        {data.sets && data.sets.length > 0 && (
          <SetsCard sets={data.sets} visible={visible} fmtWeight={fmtWeight} toDisplay={units.toDisplayWeight} C={C} />
        )}

        {data.caloriesBurned > 0 && (
          <Text style={[styles.source, { color: C.tertiary }]}>Calories from {sourceLabel(data.caloriesSource)}</Text>
        )}

        <SheetButton label="Done" onPress={onDone} />
      </ScrollView>
    </AppModal>
  );
}

// ── Heart rate ─────────────────────────────────────────────────────────────

const HR_BARS = 32;
const HR_CHART_H = 120;

function HeartRateCard({ points, maxHr, avg, max, visible, C }: {
  points: HrPoint[];
  maxHr: number;
  avg?: number;
  max?: number;
  visible: boolean;
  C: SheetColors;
}) {
  const grow = useGrow(visible, 300);
  const { bars, lo, hi, avgBpm, peak, zones, total, spanMin } = useMemo(() => {
    const bpms = points.map((p) => p.bpm);
    const zoneMins = timeInZones(points, maxHr);
    return {
      bars: bucket(points, HR_BARS),
      lo: Math.min(...bpms) - 12,
      hi: Math.max(...bpms) + 4,
      avgBpm: avg ?? Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length),
      peak: max ?? Math.max(...bpms),
      zones: zoneMins,
      total: zoneMins.reduce((a, b) => a + b, 0),
      spanMin: Math.round((points[points.length - 1].timestamp.getTime() - points[0].timestamp.getTime()) / 60000),
    };
  }, [points, maxHr, avg, max]);

  const y = (bpm: number) => ((bpm - lo) / (hi - lo)) * HR_CHART_H;
  const topZone = zones.indexOf(Math.max(...zones));

  return (
    <Card C={C}>
      <CardTitle icon="heart" title="Heart rate" C={C} />
      <View style={styles.hrNumbers}>
        <BigNumber label="Average" value={avgBpm} unit="bpm" C={C} />
        <BigNumber label="Peak" value={peak} unit="bpm" C={C} />
      </View>

      {/* Bars coloured by zone, dashed line at the average */}
      <View
        style={styles.hrChart}
        accessible
        accessibilityLabel={`Heart rate graph. Average ${avgBpm}, peak ${peak} beats per minute. Most time in ${ZONES[topZone].name}.`}
      >
        <View style={styles.hrBars}>
          {bars.map((b, i) => (
            <Animated.View
              key={i}
              style={[
                styles.hrBar,
                {
                  height: b == null ? 4 : Math.max(6, y(b)),
                  backgroundColor: b == null ? C.hair : tint(HEART, ZONES[zoneIndex(b, maxHr)].ink),
                  transform: [{ scaleY: grow }],
                },
              ]}
            />
          ))}
        </View>
        <Svg width="100%" height={HR_CHART_H} style={StyleSheet.absoluteFill} pointerEvents="none">
          <Line
            x1="0"
            x2="100%"
            y1={HR_CHART_H - y(avgBpm)}
            y2={HR_CHART_H - y(avgBpm)}
            stroke={C.secondary}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
        </Svg>
      </View>
      <View style={styles.axis}>
        <Text style={[styles.axisText, { color: C.tertiary }]}>0m</Text>
        <Text style={[styles.axisText, { color: C.tertiary }]}>{Math.round(spanMin / 2)}m</Text>
        <Text style={[styles.axisText, { color: C.tertiary }]}>{spanMin}m</Text>
      </View>

      {/* Time in zones */}
      <View style={[styles.zoneList, { borderTopColor: C.hair }]}>
        <Text style={[styles.sectionLabel, { color: C.secondary }]}>Time in zones</Text>
        {ZONES.map((z, i) => {
          const share = total > 0 ? zones[i] / total : 0;
          const top = i === topZone;
          return (
            <View key={z.name} style={styles.zoneRow}>
              <Text style={[styles.zoneName, { color: top ? C.label : C.secondary }]}>{z.name}</Text>
              <View style={[styles.zoneTrack, { backgroundColor: C.hair }]}>
                <Animated.View
                  style={[
                    styles.zoneFill,
                    { width: `${share > 0 ? Math.max(share * 100, 3) : 0}%`, backgroundColor: tint(HEART, z.ink) },
                    { transform: [{ scaleX: grow }] },
                  ]}
                />
              </View>
              <Text style={[styles.zoneMin, { color: top ? C.label : C.secondary }]}>{Math.round(zones[i])}m</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

// ── Burn goal ──────────────────────────────────────────────────────────────

function BurnGoalCard({ percent, calories, visible, C, track }: {
  percent: number;
  calories: number;
  visible: boolean;
  C: SheetColors;
  track: string;
}) {
  const [p, setP] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible) return;
    anim.setValue(0);
    const id = anim.addListener(({ value }) => setP(value));
    Animated.timing(anim, {
      toValue: Math.min(percent, 100) / 100,
      duration: 1000,
      delay: 450,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [visible, percent, anim]);
  const done = percent >= 100;

  return (
    <Card C={C} row>
      <SegmentedDial size={92} progress={p} trackColor={track} fillColor={EFFORT} haloColor={tint(EFFORT, 0.14)} tickCount={30}>
        <View style={styles.dialCenter}>
          <Text style={[styles.dialPct, { color: C.label }]}>
            {Math.round(percent * (p / Math.max(0.0001, Math.min(percent, 100) / 100)))}
            <Text style={[styles.dialUnit, { color: C.secondary }]}>%</Text>
          </Text>
        </View>
      </SegmentedDial>
      <View style={styles.flex}>
        <Text style={[styles.cardTitle, { color: C.label }]}>{done ? 'Burn goal hit' : 'Burn goal'}</Text>
        <Text style={[styles.note, { color: C.secondary }]}>
          {done
            ? `${calories} kcal. This session closed today’s burn goal.`
            : `${calories} kcal got you ${Math.round(percent)}% of the way to today’s burn goal.`}
        </Text>
      </View>
    </Card>
  );
}

// ── Strength ───────────────────────────────────────────────────────────────

const SET_CHART_H = 110;

function SetsCard({ sets, visible, fmtWeight, toDisplay, C }: {
  sets: SessionRecapSet[];
  visible: boolean;
  fmtWeight: (kg: number) => string;
  toDisplay: (kg: number) => number;
  C: SheetColors;
}) {
  const grow = useGrow(visible, 350);
  const names = useMemo(() => [...new Set(sets.map((s) => s.exercise))], [sets]);
  const colorOf = (name: string) => tint(EFFORT, EXERCISE_INK[names.indexOf(name) % EXERCISE_INK.length]);
  const maxReps = Math.max(...sets.map((s) => s.reps), 1);
  const volumeOf = (name: string) =>
    sets.filter((s) => s.exercise === name).reduce((a, s) => a + s.reps * s.weightKg, 0);
  const totalVolume = names.reduce((a, n) => a + volumeOf(n), 0);

  return (
    <Card C={C}>
      <CardTitle icon="barbell" title="Set by set" C={C} />
      <Text style={[styles.note, { color: C.secondary }]}>
        Bar height is reps, the number on top is the weight. Dashed bars are bodyweight.
      </Text>

      <View style={styles.setChart}>
        {sets.map((s, i) => (
          <View key={i} style={styles.setCol}>
            <Text style={[styles.setTop, { color: C.secondary }]} numberOfLines={1}>
              {s.weightKg > 0 ? Math.round(toDisplay(s.weightKg)) : 'BW'}
            </Text>
            <Animated.View
              style={[
                styles.setBar,
                {
                  height: Math.max(10, (s.reps / maxReps) * SET_CHART_H),
                  backgroundColor: colorOf(s.exercise),
                  borderWidth: s.weightKg > 0 ? 0 : 1.5,
                  borderStyle: 'dashed',
                  borderColor: EFFORT,
                  transform: [{ scaleY: grow }],
                },
              ]}
            />
            <Text style={[styles.setReps, { color: C.label }]}>{s.reps}</Text>
          </View>
        ))}
      </View>

      {/* Per-exercise breakdown doubles as the legend */}
      <View style={[styles.exList, { borderTopColor: C.hair }]}>
        {names.map((name) => {
          const mine = sets.filter((s) => s.exercise === name);
          const top = Math.max(...mine.map((s) => s.weightKg));
          const vol = volumeOf(name);
          return (
            <View key={name} style={styles.exRow}>
              <View style={[styles.exDot, { backgroundColor: colorOf(name) }]} />
              <View style={styles.flex}>
                <Text style={[styles.exName, { color: C.label }]} numberOfLines={1}>{name}</Text>
                <Text style={[styles.exMeta, { color: C.secondary }]}>
                  {mine.length} {mine.length === 1 ? 'set' : 'sets'} · {mine.reduce((a, s) => a + s.reps, 0)} reps
                  {totalVolume > 0 && vol > 0 ? ` · ${Math.round((vol / totalVolume) * 100)}% of volume` : ''}
                </Text>
              </View>
              <Text style={[styles.exTop, { color: C.label }]}>{top > 0 ? fmtWeight(top) : 'Bodyweight'}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

// ── Pieces ─────────────────────────────────────────────────────────────────

function Card({ children, C, row }: { children: ReactNode; C: SheetColors; row?: boolean }) {
  return <View style={[styles.card, row && styles.cardRow, { backgroundColor: C.track }]}>{children}</View>;
}

function CardTitle({ icon, title, C }: { icon?: 'heart' | 'barbell'; title: string; C: SheetColors }) {
  return (
    <View style={styles.cardTitleRow}>
      <View style={[styles.cardDot, { backgroundColor: icon === 'heart' ? HEART : EFFORT }]} />
      <Text style={[styles.cardTitle, { color: C.label }]}>{title}</Text>
    </View>
  );
}

function Stat({ label, value, unit, C }: { label: string; value: string; unit?: string; C: SheetColors }) {
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, { color: C.label }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {value}
      </Text>
      <Text style={[styles.statLabel, { color: C.secondary }]} numberOfLines={1}>
        {unit && value !== '-' ? `${label} · ${unit}` : label}
      </Text>
    </View>
  );
}

function BigNumber({ label, value, unit, C }: { label: string; value: number; unit: string; C: SheetColors }) {
  return (
    <View>
      <Text style={[styles.bigLabel, { color: C.secondary }]}>{label}</Text>
      <Text style={[styles.bigValue, { color: C.label }]}>
        {value}
        <Text style={[styles.bigUnit, { color: C.secondary }]}> {unit}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { paddingHorizontal: 20, paddingBottom: 8, gap: 12 },
  flex: { flex: 1 },

  eyebrow: { fontSize: 15, fontWeight: '500' },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.8, marginTop: 1 },

  card: { borderRadius: 24, padding: 16, gap: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardDot: { width: 8, height: 8, borderRadius: 4 },
  cardTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  note: { fontSize: 14, lineHeight: 19 },
  sectionLabel: { fontSize: 13, fontWeight: '600' },

  // No negative margin: the arc's ends dip below the centre line and would cover the note.
  gaugeWrap: { alignItems: 'center', marginTop: 4 },
  effortValue: { fontSize: 60, fontWeight: '600', letterSpacing: -2.2, fontVariant: ['tabular-nums'] },
  effortLabel: { fontSize: 15, fontWeight: '500', marginTop: -4 },
  effortNote: { fontSize: 15, lineHeight: 20, textAlign: 'center', paddingHorizontal: 12, marginTop: -4 },
  statRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  stat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  statDivider: { width: StyleSheet.hairlineWidth, height: 30 },
  statValue: { fontSize: 20, fontWeight: '600', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, fontWeight: '500' },

  hrNumbers: { flexDirection: 'row', gap: 28 },
  bigLabel: { fontSize: 13, fontWeight: '500' },
  bigValue: { fontSize: 26, fontWeight: '600', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  bigUnit: { fontSize: 14, fontWeight: '600', letterSpacing: 0 },

  hrChart: { height: HR_CHART_H },
  hrBars: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: HR_CHART_H },
  hrBar: { flex: 1, borderRadius: 4, transformOrigin: 'bottom' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  axisText: { fontSize: 11, fontWeight: '500', fontVariant: ['tabular-nums'] },

  zoneList: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
  zoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  zoneName: { width: 72, fontSize: 13, fontWeight: '600' },
  zoneTrack: { flex: 1, height: 10, borderRadius: 5, overflow: 'hidden' },
  zoneFill: { height: '100%', borderRadius: 5, transformOrigin: 'left' },
  zoneMin: { width: 34, textAlign: 'right', fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },

  dialCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  dialPct: { fontSize: 22, fontWeight: '600', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  dialUnit: { fontSize: 13, fontWeight: '600' },

  setChart: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, minHeight: SET_CHART_H + 36 },
  setCol: { flex: 1, alignItems: 'center', gap: 4 },
  setTop: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  setBar: { width: '100%', maxWidth: 28, borderRadius: 7, transformOrigin: 'bottom' },
  setReps: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },

  exList: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 12 },
  exRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  exDot: { width: 10, height: 10, borderRadius: 5 },
  exName: { fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
  exMeta: { fontSize: 13, marginTop: 1 },
  exTop: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },

  source: { fontSize: 12, textAlign: 'center' },
});
