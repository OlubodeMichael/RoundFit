import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps } from 'react';

import { pendingWorkoutDurationMinutes } from '@/components/log/workout/workout-display';
import {
  HomeCardHeader,
  LIST_TILE,
  ListCard,
  ListDivider,
  SoftButton,
  listColors,
} from '@/components/home/ListCard';
import type { Workout } from '@/context/workout-context';
import type { WorkoutImportReviewItem } from '@/services/workout-import';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const WORKOUT_CONFIG: Record<string, { icon: IoniconName; label: string }> = {
  gym: { icon: 'barbell', label: 'Strength' },
  running: { icon: 'footsteps', label: 'Run' },
  cycling: { icon: 'bicycle', label: 'Cycling' },
  hiit: { icon: 'flash', label: 'HIIT' },
  yoga: { icon: 'leaf', label: 'Yoga' },
  swimming: { icon: 'water', label: 'Swimming' },
  walking: { icon: 'footsteps', label: 'Walking' },
  rowing: { icon: 'boat', label: 'Rowing' },
  elliptical: { icon: 'reload', label: 'Elliptical' },
  other: { icon: 'apps', label: 'Workout' },
};

const INTENSITY_DOTS: Record<string, number> = {
  light: 1,
  moderate: 2,
  hard: 3,
};

const ROW_ACCENTS = ['protein', 'water', 'carbs', 'calories', 'fat'] as const;

export interface WorkoutCardPalette {
  card: string;
  cardEdge: string;
  text: string;
  textDim: string;
  textFaint: string;
  hair: string;
  sunken: string;
  protein: string;
  proteinSoft: string;
  water: string;
  waterSoft: string;
  carbs: string;
  carbsSoft: string;
  calories: string;
  caloriesSoft: string;
  fat: string;
  fatSoft: string;
  isDark: boolean;
}

export interface WorkoutCardProps {
  P: WorkoutCardPalette;
  delay?: number;
  workouts: Workout[];
  /** Unsaved Apple Fitness workouts for the displayed day. */
  pendingWorkouts?: WorkoutImportReviewItem[];
  totalCaloriesBurned: number;
  onLogMore?: () => void;
  onOpenPending?: (healthkitUuid: string) => void;
}

function fmtDuration(mins: number): string {
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function WorkoutCard({
  P,
  delay = 0,
  workouts,
  pendingWorkouts = [],
  totalCaloriesBurned,
  onLogMore,
  onOpenPending,
}: WorkoutCardProps) {
  const sessionCount = workouts.length + pendingWorkouts.length;
  const hasAny = sessionCount > 0;
  const caption =
    sessionCount === 0
      ? 'Nothing logged yet'
      : `${sessionCount} session${sessionCount !== 1 ? 's' : ''} · ${totalCaloriesBurned.toLocaleString()} kcal burned`;

  return (
    <ListCard card={P.card} isDark={P.isDark} delay={delay}>
      <HomeCardHeader
        title="Workouts"
        caption={caption}
        isDark={P.isDark}
        addLabel="Log a workout"
        onPress={onLogMore}
      />

      {!hasAny ? <EmptyWorkouts canLog={!!onLogMore} onPress={onLogMore} /> : null}

      {workouts.map((w, i) => {
        const cfg = WORKOUT_CONFIG[w.type] ?? WORKOUT_CONFIG.other;
        const dots = INTENSITY_DOTS[w.intensity ?? 'moderate'] ?? 2;
        const hasSets = w.sets && w.sets.length > 0;
        return (
          <View key={w.id}>
            {i > 0 ? <ListDivider isDark={P.isDark} /> : null}
            <WorkoutRow
              P={P}
              icon={cfg.icon}
              color={P[ROW_ACCENTS[i % ROW_ACCENTS.length]]}
              title={cfg.label}
              meta={[fmtDuration(w.duration_mins), hasSets ? `${w.sets!.length} set${w.sets!.length !== 1 ? 's' : ''}` : null]}
              dots={w.intensity ? dots : 0}
              kcal={w.calories_burned}
              onPress={onLogMore}
            />
          </View>
        );
      })}

      {pendingWorkouts.map((item, i) => {
        const rowIndex = workouts.length + i;
        return (
          <View key={item.sample.uuid}>
            {rowIndex > 0 ? <ListDivider isDark={P.isDark} /> : null}
            <WorkoutRow
              P={P}
              icon={item.catalogEntry.icon}
              color={P[ROW_ACCENTS[rowIndex % ROW_ACCENTS.length]]}
              title={item.label}
              meta={['Apple Fitness', fmtDuration(pendingWorkoutDurationMinutes(item))]}
              dots={0}
              kcal={item.caloriesBurned ?? 0}
              onPress={onOpenPending ? () => onOpenPending(item.sample.uuid) : undefined}
            />
          </View>
        );
      })}

      {hasAny ? (
        onLogMore ? <SoftButton label="Log a workout" isDark={P.isDark} onPress={onLogMore} /> : <View style={{ height: 8 }} />
      ) : null}
    </ListCard>
  );
}

const WORKOUT_PHOTO = require('@/assets/images/meals/workout.jpg');

/** Empty state: a photo banner that invites a session, matching the meal photos. */
function EmptyWorkouts({ canLog, onPress }: { canLog: boolean; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={canLog ? 'Time to move. Log a workout' : 'Rest day. No workouts logged this day'}
      style={({ pressed }) => [s.banner, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Image source={WORKOUT_PHOTO} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(0,0,0,0.62)', 'rgba(0,0,0,0.15)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.bannerCopy}>
        <Text style={s.bannerTitle}>{canLog ? 'Time to move' : 'Rest day'}</Text>
        <Text style={s.bannerSub} numberOfLines={2}>
          {canLog ? 'Log a session or sync\nfrom Apple Fitness' : 'No workouts logged this day'}
        </Text>
      </View>
    </Pressable>
  );
}

function WorkoutRow({
  P,
  icon,
  color,
  title,
  meta,
  dots,
  kcal,
  onPress,
}: {
  P: WorkoutCardPalette;
  icon: IoniconName;
  color: string;
  title: string;
  meta: (string | null)[];
  /** Intensity 1-3, or 0 to hide. */
  dots: number;
  kcal: number;
  onPress?: () => void;
}) {
  const c = listColors(P.isDark);
  const parts = meta.filter(Boolean) as string[];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={`${title}, ${parts.join(', ')}, ${Math.round(kcal)} calories`}
      style={({ pressed }) => [s.row, onPress && pressed && { backgroundColor: c.track }]}
    >
      <View style={[s.tile, { backgroundColor: `${color}26` }]}>
        <Ionicons name={icon} size={21} color={color} />
      </View>
      <View style={s.rowCopy}>
        <Text style={[s.rowTitle, { color: c.label }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={s.meta}>
          <Text style={[s.metaText, { color: c.secondary }]} numberOfLines={1}>
            {parts.join(' · ')}
          </Text>
          {dots > 0 ? (
            <View style={s.intensityDots}>
              {[1, 2, 3].map((d) => (
                <View key={d} style={[s.dot, { backgroundColor: d <= dots ? color : c.track }]} />
              ))}
            </View>
          ) : null}
        </View>
      </View>
      <Text style={[s.rowValue, { color: c.label }]}>
        {Math.round(kcal).toLocaleString()}
        <Text style={[s.rowUnit, { color: c.secondary }]}> kcal</Text>
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 60,
  },
  banner: {
    height: 128,
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 18,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  bannerCopy: { paddingHorizontal: 16, gap: 4 },
  bannerTitle: { color: '#FFFFFF', fontSize: 20, fontWeight: '700', letterSpacing: -0.4 },
  bannerSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '500', lineHeight: 19 },
  tile: {
    width: LIST_TILE,
    height: LIST_TILE,
    borderRadius: LIST_TILE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '500', letterSpacing: -0.3 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { fontSize: 14, letterSpacing: -0.1, flexShrink: 1 },
  intensityDots: { flexDirection: 'row', gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  rowValue: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowUnit: { fontSize: 14, fontWeight: '400' },
});
