import { StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/lib/log-theme';

const ORANGE = '#F97316';
const RED = '#EF4444';

export interface FoodLogCaloriesCardProps {
  remaining: number;
  totalCalories: number;
  mealGoal: number;
  eatenPct: number;
  isToday: boolean;
}

/** Calories remaining for the viewed day: hero number, progress bar, and an eaten / remaining / goal strip. */
export function FoodLogCaloriesCard({
  remaining,
  totalCalories,
  mealGoal,
  eatenPct,
  isToday,
}: FoodLogCaloriesCardProps) {
  const P = usePalette();
  const label = P.isDark ? '#FFFFFF' : '#000000';
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';
  const track = P.isDark ? '#2C2C2E' : '#F2F2F7';

  const over = remaining < 0;
  const accent = over ? RED : ORANGE;
  const pct = Math.round(Math.min(Math.max(eatenPct, 0), 1) * 100);

  return (
    <View
      style={[
        s.card,
        {
          backgroundColor: P.card,
          borderColor: P.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
          shadowOpacity: P.isDark ? 0 : 0.06,
        },
      ]}
      accessible
      accessibilityLabel={`${Math.abs(remaining).toLocaleString()} calories ${over ? 'over' : 'remaining'}. ${totalCalories.toLocaleString()} eaten of ${mealGoal.toLocaleString()}. ${pct} percent of goal.`}
    >
      <View style={s.head}>
        <Text style={[s.eyebrow, { color: secondary }]}>
          {over ? 'Over your goal' : 'Calories remaining'}
        </Text>
        <View style={[s.pill, { backgroundColor: `${accent}1F` }]}>
          <Text style={[s.pillText, { color: accent }]}>{pct}% of goal</Text>
        </View>
      </View>

      <Text style={[s.hero, { color: label }]} numberOfLines={1} adjustsFontSizeToFit>
        {Math.abs(remaining).toLocaleString()}
        <Text style={[s.heroUnit, { color: over ? RED : secondary }]}>
          {over ? ' kcal over' : ' kcal left'}
        </Text>
      </Text>

      <View style={[s.bar, { backgroundColor: track }]}>
        <View style={[s.fill, { width: `${pct}%`, backgroundColor: accent }]} />
      </View>

      <View style={[s.stats, { backgroundColor: track }]}>
        <Stat label={isToday ? 'Eaten' : 'Ate'} value={totalCalories} labelColor={secondary} valueColor={label} />
        <View style={[s.vDiv, { backgroundColor: P.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }]} />
        <Stat label="Remaining" value={Math.max(0, remaining)} labelColor={secondary} valueColor={label} />
        <View style={[s.vDiv, { backgroundColor: P.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }]} />
        <Stat label="Goal" value={mealGoal} labelColor={secondary} valueColor={label} />
      </View>
    </View>
  );
}

function Stat({
  label,
  value,
  labelColor,
  valueColor,
}: {
  label: string;
  value: number;
  labelColor: string;
  valueColor: string;
}) {
  return (
    <View style={s.stat}>
      <Text style={[s.statLabel, { color: labelColor }]}>{label}</Text>
      <Text style={[s.statValue, { color: valueColor }]}>{Math.round(value).toLocaleString()}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 18,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  eyebrow: { fontSize: 15, fontWeight: '500' },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  pillText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hero: {
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.5,
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: { fontSize: 17, fontWeight: '500', letterSpacing: 0 },
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 14 },
  fill: { height: '100%', borderRadius: 5 },
  stats: { flexDirection: 'row', borderRadius: 16, paddingVertical: 12, marginTop: 16 },
  vDiv: { width: StyleSheet.hairlineWidth, marginVertical: 2 },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statLabel: { fontSize: 13, fontWeight: '500' },
  statValue: { fontSize: 18, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
