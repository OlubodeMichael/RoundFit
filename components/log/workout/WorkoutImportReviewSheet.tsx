import { ScrollView, StyleSheet, Text, View, Pressable } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, useSheetColors } from '@/components/ui/sheet-kit';
import { WorkoutActivityGrid } from '@/components/log/workout/WorkoutActivityGrid';
import { WORKOUT_CATALOG_ENTRIES, type WorkoutCatalogEntry } from '@/config/workout-catalog';
import type { WorkoutImportReviewItem } from '@/services/workout-import';

export interface WorkoutImportReviewSheetProps {
  visible: boolean;
  item: WorkoutImportReviewItem | null;
  selectedCatalogId: string | null;
  isSaving: boolean;
  showChangeType: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onChangeType: () => void;
  onSelectType: (entry: WorkoutCatalogEntry) => void;
  onCloseChangeType: () => void;
  onDismiss: () => void;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function WorkoutImportReviewSheet({
  visible,
  item,
  selectedCatalogId,
  isSaving,
  showChangeType,
  onSave,
  onDiscard,
  onChangeType,
  onSelectType,
  onCloseChangeType,
  onDismiss,
}: WorkoutImportReviewSheetProps) {
  const C = useSheetColors();

  if (!item) return null;

  const displayEntry = WORKOUT_CATALOG_ENTRIES.find((e) => e.id === selectedCatalogId) ?? item.catalogEntry;

  if (showChangeType) {
    return (
      <AppModal
        visible={visible}
        onClose={onCloseChangeType}
        title="Change activity type"
        sheetHeight={0.82}
        dismissGestureArea="sheet"
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <WorkoutActivityGrid
            entries={WORKOUT_CATALOG_ENTRIES}
            selectedId={selectedCatalogId}
            onSelect={onSelectType}
          />
        </ScrollView>
      </AppModal>
    );
  }

  const sample = item.sample;
  const start = sample?.startDate ? new Date(sample.startDate) : null;
  const end = sample?.endDate ? new Date(sample.endDate) : null;
  const clock = (d: Date) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const day = start
    ? start.toDateString() === new Date().toDateString()
      ? 'Today'
      : start.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
    : null;
  const when = start && end ? `${day} · ${clock(start)} to ${clock(end)}` : day;
  const source = item.isFromWatch ? item.sourceName ?? 'Apple Watch' : item.sourceName ?? 'Apple Health';

  const stats: { label: string; value: string; unit?: string }[] = [
    {
      label: 'Calories',
      value: item.caloriesBurned != null ? `${Math.round(item.caloriesBurned)}` : '-',
      unit: item.caloriesBurned != null ? 'kcal' : undefined,
    },
    {
      label: 'Avg heart rate',
      value: item.avgHeartRate != null ? `${item.avgHeartRate}` : '-',
      unit: item.avgHeartRate != null ? 'bpm' : undefined,
    },
  ];
  if (sample?.distance != null && sample.distance > 0) {
    stats.push({
      label: 'Distance',
      value: sample.distance >= 10 ? sample.distance.toFixed(1) : sample.distance.toFixed(2),
      unit: sample.distanceUnit ?? undefined,
    });
  }
  if (sample?.maxHeartRate != null) {
    stats.push({ label: 'Peak heart rate', value: `${sample.maxHeartRate}`, unit: 'bpm' });
  }

  return (
    <AppModal visible={visible} onClose={onDismiss} sheetHeight="auto" openAnimation="spring">
      <View style={styles.body}>
        <Text style={[styles.eyebrow, { color: C.secondary }]}>Found in Apple Health</Text>

        {/* Workout card */}
        <View style={[styles.card, { backgroundColor: C.track }]}>
          <View style={styles.headerRow}>
            <View style={[styles.iconWrap, { backgroundColor: C.accent }]}>
              <Ionicons name={displayEntry.icon} size={24} color="#FFFFFF" />
            </View>
            <View style={styles.headerText}>
              <Text style={[styles.title, { color: C.label }]} numberOfLines={1}>
                {item.label}
              </Text>
              <View style={styles.watchRow}>
                <Ionicons name={item.isFromWatch ? 'watch' : 'heart'} size={13} color={C.accent} />
                <Text style={[styles.watchLabel, { color: C.secondary }]} numberOfLines={1}>
                  {when ? `${source} · ${when}` : source}
                </Text>
              </View>
            </View>
          </View>

          <View>
            <Text style={[styles.statLabel, { color: C.secondary }]}>Duration</Text>
            <Text style={[styles.hero, { color: C.label }]}>
              {formatDuration(item.durationMinutes)}
            </Text>
          </View>

          <View style={[styles.grid, { borderTopColor: C.hair }]}>
            {stats.map((st) => (
              <View key={st.label} style={styles.cell}>
                <Text style={[styles.statLabel, { color: C.secondary }]}>{st.label}</Text>
                <Text style={[styles.statValue, { color: C.label }]}>
                  {st.value}
                  {st.unit ? <Text style={[styles.statSuffix, { color: C.secondary }]}> {st.unit}</Text> : null}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Activity type card */}
        <Pressable
          onPress={onChangeType}
          disabled={isSaving}
          accessibilityRole="button"
          accessibilityLabel={`Activity type, ${displayEntry.label}. Change`}
          style={({ pressed }) => [styles.typeRow, { backgroundColor: C.track, opacity: pressed ? 0.6 : 1 }]}
        >
          <View style={styles.typeCopy}>
            <Text style={[styles.statLabel, { color: C.secondary }]}>Logged as</Text>
            <Text style={[styles.typeValue, { color: C.label }]} numberOfLines={1}>
              {displayEntry.label}
            </Text>
          </View>
          <Text style={[styles.change, { color: C.accent }]}>Change</Text>
        </Pressable>

        <View style={styles.actions}>
          <SheetButton label="Save workout" onPress={onSave} loading={isSaving} />
          <SheetButton label="Discard" variant="destructive" onPress={onDiscard} disabled={isSaving} />
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 24 },
  body: { paddingHorizontal: 20, gap: 12 },
  eyebrow: { fontSize: 15, fontWeight: '500' },

  card: { borderRadius: 24, padding: 16, gap: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  headerText: { flex: 1, gap: 2 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  watchRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  watchLabel: { flexShrink: 1, fontSize: 14 },
  hero: {
    fontSize: 52,
    fontWeight: '600',
    letterSpacing: -1.8,
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
  cell: { width: '50%', gap: 2 },
  statLabel: { fontSize: 13, fontWeight: '500' },
  statValue: { fontSize: 22, fontWeight: '600', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  statSuffix: { fontSize: 14, fontWeight: '500', letterSpacing: 0 },

  typeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
  },
  typeCopy: { flex: 1, gap: 2 },
  typeValue: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  change: { fontSize: 17, fontWeight: '600' },
  actions: { gap: 2, marginTop: 4 },
});
