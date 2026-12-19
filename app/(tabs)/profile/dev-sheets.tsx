/**
 * Dev-only gallery: opens every bottom sheet / modal in the app with sample
 * data, so each can be checked against the v1.1 sheet design without hunting
 * for the flow that normally triggers it.
 *
 * Note: sheets that save (profile, targets, password, export) still talk to
 * the real backend when you press their save button.
 */
import { useRouter } from 'expo-router';
import {
  Activity,
  AlarmClock,
  Award,
  BedDouble,
  Bell,
  BellRing,
  ChevronLeft,
  Download,
  Dumbbell,
  Filter,
  Flame,
  KeyRound,
  ListChecks,
  Megaphone,
  Play,
  Rocket,
  Search,
  Target,
  Timer,
  Trophy,
  UserPen,
  Watch,
  Beef,
  Droplets,
  Utensils,
  Footprints,
  Medal,
  type LucideIcon,
  Compass,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BadgeReviewModal } from '@/components/badges/BadgeReviewModal';
import { DailyAchievementToast, type DailyAchievement } from '@/components/achievements/DailyAchievementToast';
import { BurnActivityPicker } from '@/components/home/burn-activity-picker';
import { DEFAULT_INSIGHT_FILTERS, InsightFilterMenu } from '@/components/insights/InsightFilterMenu';
import { SleepTimePicker } from '@/components/log/SleepTimePicker';
import { WaterReminderModal } from '@/components/log/WaterReminderModal';
import { EXERCISE_LIBRARY } from '@/components/log/workout/constants';
import { ExercisePicker } from '@/components/log/workout/ExercisePicker';
import { ExerciseSelectionModal } from '@/components/log/workout/ExerciseSelectionModal';
import {
  createExerciseSetDraft,
  ExerciseSetsEditorModal,
  type ExerciseSetDraft,
} from '@/components/log/workout/ExerciseSetsEditorModal';
import { LiveSessionSheet } from '@/components/log/workout/LiveSessionSheet';
import { WorkoutImportReviewSheet } from '@/components/log/workout/WorkoutImportReviewSheet';
import { WorkoutLauncher } from '@/components/log/workout/WorkoutLauncher';
import { useUnits } from '@/hooks/use-units';
import { WorkoutSessionRecapSheet } from '@/components/log/workout/WorkoutSessionRecapSheet';
import { NotificationDetailModal } from '@/components/notifications/NotificationDetailModal';
import { NotificationInboxFilterBar } from '@/components/notifications/NotificationInboxFilterBar';
import { EditTargetsSheet } from '@/components/onboarding/EditTargetsSheet';
import { ChangePasswordModal } from '@/components/profile/ChangePasswordModal';
import { DailyTargetsModal } from '@/components/profile/DailyTargetsModal';
import { EditProfileModal } from '@/components/profile/EditProfileModal';
import { ExportDataModal } from '@/components/profile/ExportDataModal';
import { GoalsActivityModal } from '@/components/profile/GoalsActivityModal';
import {
  HeaderButton,
  ProfileDivider,
  ProfileGroup,
  ProfileHeader,
  ProfileRow,
} from '@/components/profile/profile-ui';
import { useSettingsPalette } from '@/components/profile/settings-ui';
import { AnnouncementModal } from '@/components/ui/AnnouncementModal';
import { useTour } from '@/context/tour-context';
import { WORKOUT_CATALOG_ENTRIES } from '@/config/workout-catalog';
import { BADGE_CATALOGUE } from '@/constants/badges';
import type { UserBadge } from '@/hooks/use-badges';
import type { WorkoutImportReviewItem } from '@/services/workout-import';
import type { InboxNotification } from '@/types/notification-inbox';
import type { SessionRecapData } from '@/types/session-recap';
import type { HealthKitWorkoutSample } from '@/utils/healthkit';
import { DEFAULT_NOTIFICATION_INBOX_FILTERS } from '@/utils/notification-inbox-filters';

type SheetKey =
  | 'burn' | 'exerciseSelect' | 'setsEditor' | 'importReview' | 'recap' | 'recapStrength' | 'exercisePicker'
  | 'launcher' | 'live' | 'water' | 'sleep' | 'editProfile' | 'password' | 'targets'
  | 'goals' | 'export' | 'editTargets' | 'notification' | 'badge' | 'announcement';

// ── Sample data ──────────────────────────────────────────────────────────────

const RUN = WORKOUT_CATALOG_ENTRIES.find((e) => e.id === 'run') ?? WORKOUT_CATALOG_ENTRIES[0];

const SAMPLE_IMPORT: WorkoutImportReviewItem = {
  sample: {
    uuid: 'dev-sample',
    workoutActivityType: 37,
    startDate: new Date(Date.now() - 50 * 60_000),
    endDate: new Date(Date.now() - 10 * 60_000),
    durationSeconds: 40 * 60,
    caloriesBurned: 412,
    avgHeartRate: 148,
    sourceName: 'Apple Watch',
  } as HealthKitWorkoutSample,
  catalogId: RUN.id,
  catalogEntry: RUN,
  label: 'Outdoor run',
  durationMinutes: 40,
  caloriesBurned: 412,
  avgHeartRate: 148,
  sourceName: 'Apple Watch',
  isFromWatch: true,
};

const SAMPLE_RECAP: SessionRecapData = {
  workoutName: 'Outdoor run',
  durationMs: 42 * 60_000 + 18_000,
  caloriesBurned: 436,
  caloriesSource: 'healthkit',
  avgHeartRate: 151,
  strainScore: 13.4,
  goalPercent: 87,
  isStrength: false,
  maxHeartRate: 172,
  startedAt: Date.now() - (42 * 60_000 + 18_000),
  endedAt: Date.now(),
  // Warm-up, steady middle, two surges and a cool-down, one sample every 20 s.
  heartRatePoints: Array.from({ length: 127 }, (_, i) => {
    const t = i / 126;
    const base = t < 0.12 ? 105 + t * 330 : t > 0.9 ? 168 - (t - 0.9) * 450 : 146 + Math.sin(t * 9) * 6;
    const surge = Math.exp(-(((t - 0.55) / 0.05) ** 2)) * 20 + Math.exp(-(((t - 0.8) / 0.04) ** 2)) * 16;
    return {
      timestamp: new Date(Date.now() - (42 * 60_000 + 18_000) + i * 20_000),
      bpm: Math.round(base + surge + Math.sin(i * 1.7) * 3),
    };
  }),
};

const SAMPLE_STRENGTH_RECAP: SessionRecapData = {
  workoutName: 'Upper body',
  durationMs: 51 * 60_000,
  caloriesBurned: 312,
  caloriesSource: 'met',
  avgHeartRate: 118,
  maxHeartRate: 149,
  strainScore: 41,
  isStrength: true,
  volumeKg: 6420,
  startedAt: Date.now() - 51 * 60_000,
  endedAt: Date.now(),
  exercises: [
    { name: 'Bench press', sets: 4, reps: 32, topWeightKg: 80 },
    { name: 'Barbell row', sets: 3, reps: 30, topWeightKg: 60 },
    { name: 'Pull up', sets: 3, reps: 24, topWeightKg: 0 },
  ],
  sets: [
    { exercise: 'Bench press', reps: 10, weightKg: 60 },
    { exercise: 'Bench press', reps: 8, weightKg: 70 },
    { exercise: 'Bench press', reps: 8, weightKg: 75 },
    { exercise: 'Bench press', reps: 6, weightKg: 80 },
    { exercise: 'Barbell row', reps: 10, weightKg: 55 },
    { exercise: 'Barbell row', reps: 10, weightKg: 60 },
    { exercise: 'Barbell row', reps: 10, weightKg: 60 },
    { exercise: 'Pull up', reps: 8, weightKg: 0 },
    { exercise: 'Pull up', reps: 8, weightKg: 0 },
    { exercise: 'Pull up', reps: 8, weightKg: 0 },
  ],
};

const SAMPLE_NOTIFICATION: InboxNotification = {
  id: 'dev-notification',
  title: 'Your daily insight is ready',
  body: 'You slept 7h 40m and your readiness is high. A great day for a harder session.',
  screen: 'insight',
  receivedAt: new Date().toISOString(),
  read: false,
};

const SAMPLE_BADGE: UserBadge = {
  ...BADGE_CATALOGUE[0],
  earned: true,
  earned_at: new Date().toISOString(),
  times_earned: 2,
  progress: { current: 4, target: 6 },
};

const SAMPLE_ACHIEVEMENTS: Record<string, Omit<DailyAchievement, 'id'>> = {
  calories: { kind: 'calories', title: 'Calories on target', detail: '1,980 of 2,000 kcal eaten', closedToday: 1, totalToday: 5 },
  burn: { kind: 'burn', title: 'Burn goal closed', detail: '520 kcal burned today', closedToday: 2, totalToday: 5 },
  workout: { kind: 'workout', title: 'Workout done', detail: 'Upper body, 51 min', closedToday: 3, totalToday: 5 },
  sleep: { kind: 'sleep', title: 'Slept like a pro', detail: '7h 52m, above your 7h 30m goal', closedToday: 1, totalToday: 5 },
  protein: { kind: 'protein', title: 'Protein goal hit', detail: '142 of 140 g today', closedToday: 2, totalToday: 5 },
  water: { kind: 'water', title: 'Fully hydrated', detail: '2.5 L, right on target', closedToday: 3, totalToday: 5 },
  steps: { kind: 'steps', title: '10,000 steps', detail: 'Step goal closed at 4:12 PM', closedToday: 4, totalToday: 5 },
  all: { kind: 'all', title: 'Every goal closed', detail: 'A perfect day. Keep it rolling tomorrow.', closedToday: 5, totalToday: 5 },
};

// ── Screen ───────────────────────────────────────────────────────────────────

export default function DevSheetsScreen() {
  const P = useSettingsPalette();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [open, setOpen] = useState<SheetKey | null>(null);
  const close = () => setOpen(null);
  const units = useUnits();

  // Stateful sheets keep their sample state here.
  const [sets, setSets] = useState<ExerciseSetDraft[]>(() => [createExerciseSetDraft(), createExerciseSetDraft()]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [picked, setPicked] = useState<string[]>([]);
  const [showChangeType, setShowChangeType] = useState(false);
  const [achievement, setAchievement] = useState<DailyAchievement | null>(null);
  const toast = (key: keyof typeof SAMPLE_ACHIEVEMENTS) =>
    setAchievement({ ...SAMPLE_ACHIEVEMENTS[key], id: `${key}-${Date.now()}` });
  const [insightFilters, setInsightFilters] = useState(DEFAULT_INSIGHT_FILTERS);
  const [inboxFilters, setInboxFilters] = useState(DEFAULT_NOTIFICATION_INBOX_FILTERS);

  const library = EXERCISE_LIBRARY.strength;
  const categories = useMemo(() => ['All', ...library.map((s) => s.category)], [library]);
  const visibleLibrary = useMemo(
    () =>
      library
        .filter((s) => category === 'All' || s.category === category)
        .map((s) => ({
          ...s,
          exercises: s.exercises.filter((e) => e.toLowerCase().includes(search.toLowerCase())),
        }))
        .filter((s) => s.exercises.length > 0),
    [library, category, search],
  );

  const tour = useTour();
  const row = (key: SheetKey, icon: LucideIcon, label: string, iconBg: string, first = false) => (
    <View key={key}>
      {!first && <ProfileDivider P={P} />}
      <ProfileRow P={P} icon={icon} label={label} iconBg={iconBg} onPress={() => setOpen(key)} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: P.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 }}>
        <ProfileHeader
          P={P}
          title="Sheet gallery"
          left={<HeaderButton P={P} icon={ChevronLeft} onPress={() => router.back()} accessibilityLabel="Back" />}
        />
        <Text style={[s.note, { color: P.dim }]}>
          Every sheet with sample data. Saving in profile sheets still writes to your real account.
        </Text>

        <ProfileGroup P={P} title="App tour">
          <ProfileRow
            P={P}
            icon={Compass}
            label="Reset tour"
            iconBg="#34C759"
            onPress={() => {
              tour?.devReset();
              router.push('/(tabs)' as never);
            }}
          />
        </ProfileGroup>

        <ProfileGroup P={P} title="Home">
          {row('burn', Flame, 'Burn activity picker', '#F97316', true)}
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Bell} label="Coach and status popups (on Home)" iconBg="#8E8E93" onPress={() => router.push('/(tabs)')} />
        </ProfileGroup>

        <ProfileGroup P={P} title="Daily achievements">
          <ProfileRow P={P} icon={Utensils} label="Calories goal toast" iconBg="#F97316" onPress={() => toast('calories')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Flame} label="Burn goal toast" iconBg="#F97316" onPress={() => toast('burn')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Dumbbell} label="Workout toast" iconBg="#F97316" onPress={() => toast('workout')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={BedDouble} label="Sleep goal toast" iconBg="#F97316" onPress={() => toast('sleep')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Beef} label="Protein goal toast" iconBg="#F97316" onPress={() => toast('protein')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Droplets} label="Water goal toast" iconBg="#F97316" onPress={() => toast('water')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Footprints} label="Steps goal toast" iconBg="#F97316" onPress={() => toast('steps')} />
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Medal} label="All goals closed toast" iconBg="#F97316" onPress={() => toast('all')} />
        </ProfileGroup>

        <ProfileGroup P={P} title="Workouts">
          {row('launcher', Rocket, 'Workout launcher', '#34C759', true)}
          {row('exercisePicker', Search, 'Exercise picker', '#34C759')}
          {row('exerciseSelect', ListChecks, 'Exercise selection', '#34C759')}
          {row('setsEditor', Dumbbell, 'Sets editor', '#34C759')}
          {row('importReview', Watch, 'Apple Fitness import review', '#34C759')}
          {row('recap', Trophy, 'Session recap (cardio)', '#34C759')}
          {row('recapStrength', Trophy, 'Session recap (strength)', '#34C759')}
          {row('live', Play, 'Live session', '#34C759')}
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={Activity} label="Log workout sheet (on Workout log)" iconBg="#8E8E93" onPress={() => router.push('/(tabs)/log/workout')} />
        </ProfileGroup>

        <ProfileGroup P={P} title="Water and sleep">
          {row('water', AlarmClock, 'Water reminders', '#0A84FF', true)}
          {row('sleep', BedDouble, 'Sleep time picker', '#5856D6')}
        </ProfileGroup>

        <ProfileGroup P={P} title="Profile">
          {row('editProfile', UserPen, 'Edit profile', '#FF9F0A', true)}
          {row('password', KeyRound, 'Change password', '#FF9F0A')}
          {row('targets', Target, 'Daily targets', '#FF9F0A')}
          {row('goals', Timer, 'Goals and activity', '#FF9F0A')}
          {row('export', Download, 'Export data', '#FF9F0A')}
          {row('editTargets', Target, 'Edit targets (onboarding)', '#FF9F0A')}
          <ProfileDivider P={P} />
          <ProfileRow P={P} icon={BellRing} label="Notification time picker (on Notifications)" iconBg="#8E8E93" onPress={() => router.push('/(tabs)/profile/notifications')} />
        </ProfileGroup>

        <ProfileGroup P={P} title="Notifications, badges and more">
          {row('notification', Bell, 'Notification detail', '#FF3B30', true)}
          {row('badge', Award, 'Badge review', '#FF3B30')}
          {row('announcement', Megaphone, 'Announcement', '#FF3B30')}
        </ProfileGroup>

        <ProfileGroup P={P} title="Filter menus (tap the icon)">
          <View style={s.inline}>
            <Filter size={18} color={P.dim} />
            <Text style={[s.inlineLabel, { color: P.text }]}>Insight filter</Text>
            <InsightFilterMenu filters={insightFilters} onChange={setInsightFilters} anchorTop={insets.top + 120} />
          </View>
          <ProfileDivider P={P} />
          <View style={[s.inline, { paddingVertical: 10 }]}>
            <NotificationInboxFilterBar
              P={P}
              filters={inboxFilters}
              onChange={setInboxFilters}
              unreadCount={3}
              anchorTop={insets.top + 120}
            />
          </View>
        </ProfileGroup>
      </ScrollView>

      {/* ── Sheets ── */}
      <BurnActivityPicker
        visible={open === 'burn'}
        onClose={close}
        caloriesToBurn={320}
        weightKg={75}
        onSelect={close}
      />
      <WorkoutLauncher visible={open === 'launcher'} onClose={close} intent="log" onLiveStart={close} onLogSave={close} />
      {open === 'exercisePicker' && (
        <ExercisePicker visible mode="single" workoutType="strength" onClose={close} onSelect={close} />
      )}
      <ExerciseSelectionModal
        visible={open === 'exerciseSelect'}
        onClose={close}
        textColor={P.text}
        textDimColor={P.dim}
        textFaintColor={P.faint}
        surfaceColor={P.card}
        borderColor={P.edge}
        accentColor="#F97316"
        selected={picked.map((name) => ({ name, sets: [] }))}
        search={search}
        onSearchChange={setSearch}
        activeCategory={category}
        onCategoryChange={setCategory}
        categoryOptions={categories}
        visibleLibrary={visibleLibrary}
        selectedNames={new Set(picked)}
        onToggleExercise={(n) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]))}
        onClearFilters={() => {
          setSearch('');
          setCategory('All');
        }}
      />
      <ExerciseSetsEditorModal
        visible={open === 'setsEditor'}
        exercise="Bench press"
        sets={sets}
        weightUnit={units.weightUnit}
        onChange={setSets}
        onClose={close}
      />
      <WorkoutImportReviewSheet
        visible={open === 'importReview'}
        item={SAMPLE_IMPORT}
        selectedCatalogId={RUN.id}
        isSaving={false}
        showChangeType={showChangeType}
        onSave={close}
        onDiscard={close}
        onChangeType={() => setShowChangeType(true)}
        onSelectType={() => setShowChangeType(false)}
        onCloseChangeType={() => setShowChangeType(false)}
        onDismiss={close}
      />
      <WorkoutSessionRecapSheet visible={open === 'recap'} data={SAMPLE_RECAP} onDone={close} />
      <WorkoutSessionRecapSheet visible={open === 'recapStrength'} data={SAMPLE_STRENGTH_RECAP} onDone={close} />
      {open === 'live' && <LiveSessionSheet visible onClose={close} selection={{ entry: RUN, intent: 'live' }} />}
      <WaterReminderModal visible={open === 'water'} onClose={close} />
      <SleepTimePicker visible={open === 'sleep'} bedtime="11:00 PM" wakeup="7:00 AM" onConfirm={close} onCancel={close} />
      <EditProfileModal visible={open === 'editProfile'} onClose={close} />
      <ChangePasswordModal visible={open === 'password'} onClose={close} />
      <DailyTargetsModal visible={open === 'targets'} onClose={close} />
      <GoalsActivityModal visible={open === 'goals'} onClose={close} />
      <ExportDataModal visible={open === 'export'} onClose={close} />
      <EditTargetsSheet
        visible={open === 'editTargets'}
        input={{ sex: 'male', age: 30, heightCm: 178, weightKg: 78, activityLevel: 'moderately_active', goal: 'lose_weight' }}
        current={{ calorieBudget: 2200, proteinTarget: 150 }}
        recommended={{ calorieBudget: 2150, proteinTarget: 155 }}
        onCancel={close}
        onSave={close}
      />
      <NotificationDetailModal item={SAMPLE_NOTIFICATION} visible={open === 'notification'} P={P} onClose={close} onAction={close} />
      <BadgeReviewModal badge={SAMPLE_BADGE} visible={open === 'badge'} onClose={close} celebration />
      <AnnouncementModal
        visible={open === 'announcement'}
        onClose={close}
        icon="sparkles"
        iconColor="#F97316"
        iconBg="rgba(249,115,22,0.12)"
        title="Meet your new coach"
        description="Every morning RoundFit picks one thing to focus on, based on your sleep, training and food."
        primaryLabel="Show me"
        onPrimary={close}
      />
      <DailyAchievementToast achievement={achievement} onHide={() => setAchievement(null)} />
    </View>
  );
}

const s = StyleSheet.create({
  note: { fontSize: 15, paddingHorizontal: 32, marginTop: 12, lineHeight: 20 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, minHeight: 52 },
  inlineLabel: { flex: 1, fontSize: 17, letterSpacing: -0.4 },
});
