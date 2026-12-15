import { useContext } from 'react';
import { SheetButton, useSheetColors } from '@/components/ui/sheet-kit';
import { AppModal, ModalScrollContext } from '@/components/ui/AppModal';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CurvedItem, CurvedScroll } from '@/components/ui/CurvedScroll';
import { getExerciseCategoryAppearance } from '@/constants/exercise-category-icons';
import { ExerciseOptionRow } from './ExerciseOptionRow';
import { ExercisePickerFilters } from './ExercisePickerFilters';
import { MuscleGroupBanner } from './MuscleGroupBanner';
import type { ExerciseSection, SelectedExercise } from './types';

interface ExerciseSelectionModalProps {
  visible: boolean;
  onClose: () => void;
  textColor: string;
  textDimColor: string;
  textFaintColor: string;
  surfaceColor: string;
  borderColor: string;
  accentColor: string;
  selected: SelectedExercise[];
  search: string;
  onSearchChange: (value: string) => void;
  activeCategory: string;
  onCategoryChange: (category: string) => void;
  categoryOptions: string[];
  visibleLibrary: ExerciseSection[];
  selectedNames: Set<string>;
  onToggleExercise: (name: string) => void;
  onClearFilters: () => void;
}

export function ExerciseSelectionModal({
  visible,
  onClose,
  textColor,
  textDimColor,
  textFaintColor,
  surfaceColor,
  borderColor,
  accentColor,
  selected,
  search,
  onSearchChange,
  activeCategory,
  onCategoryChange,
  categoryOptions,
  visibleLibrary,
  selectedNames,
  onToggleExercise,
  onClearFilters,
}: ExerciseSelectionModalProps) {
  const { onScroll } = useContext(ModalScrollContext);
  const C = useSheetColors();

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Select exercises"
      sheetHeight="full"
      dismissGestureArea="sheet"
    >
      <View style={styles.root}>
        <View style={styles.body}>
          <View style={styles.summaryRow}>
            <View style={[styles.summaryIcon, { backgroundColor: C.accent }]}>
              <Ionicons name="barbell" size={18} color="#FFFFFF" />
            </View>
            <View style={styles.summaryCopy}>
              <Text style={[styles.summaryTitle, { color: textColor }]}>
                {selected.length > 0 ? `${selected.length} selected` : 'Pick your lifts'}
              </Text>
              <Text style={[styles.summarySub, { color: textFaintColor }]}>
                Search or filter by muscle group.
              </Text>
            </View>
            <Pressable
              onPress={onClearFilters}
              hitSlop={8}
              style={({ pressed }) => [styles.clearBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={[styles.clearBtnText, { color: textDimColor }]}>Reset</Text>
            </Pressable>
          </View>

          <ExercisePickerFilters
            search={search}
            onSearchChange={onSearchChange}
            activeCategory={activeCategory}
            onCategoryChange={onCategoryChange}
            categoryOptions={categoryOptions}
            accentColor={accentColor}
            sunkenColor={surfaceColor}
            surfaceColor={surfaceColor}
            borderColor={borderColor}
            textColor={textColor}
            textFaintColor={textFaintColor}
          />

          {selected.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              // A horizontal ScrollView stretches to fill free space in a flex column; pin it to its content.
              style={styles.selectedScroll}
              contentContainerStyle={styles.selectedRow}
            >
              {selected.map((exercise) => (
                <Pressable
                  key={`selected-${exercise.name}`}
                  onPress={() => onToggleExercise(exercise.name)}
                  style={({ pressed }) => [
                    styles.selectedPill,
                    { backgroundColor: C.btn },
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Text style={[styles.selectedText, { color: C.btnText }]} numberOfLines={1}>
                    {exercise.name}
                  </Text>
                  <Ionicons name="close" size={14} color={C.btnText} />
                </Pressable>
              ))}
            </ScrollView>
          )}

          <CurvedScroll
            style={styles.list}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
            onScrollY={onScroll}
          >
            {visibleLibrary.length > 0 ? (
              visibleLibrary.flatMap((section) => [
                <CurvedItem key={`h-${section.category}`} style={styles.sectionHead}>
                  <MuscleGroupBanner category={section.category} />
                </CurvedItem>,
                ...section.exercises.map((name) => (
                  <CurvedItem key={`e-${section.category}-${name}`} style={styles.item}>
                    <ExerciseOptionRow
                      card
                      name={name}
                      icon={getExerciseCategoryAppearance(section.category).icon}
                      iconAccent={C.accent}
                      selected={selectedNames.has(name)}
                      mode="multi"
                      onPress={() => onToggleExercise(name)}
                      accentColor={C.accent}
                      accentSoft={C.track}
                      textColor={C.label}
                      textFaintColor={C.secondary}
                      borderColor={C.hair}
                      surfaceColor={C.track}
                    />
                  </CurvedItem>
                )),
              ])
            ) : (
              <View style={styles.emptyState}>
                <Ionicons name="search-outline" size={24} color={textFaintColor} />
                <Text style={[styles.emptyText, { color: textDimColor }]}>No exercises in this view</Text>
                <Text style={[styles.emptySubText, { color: textFaintColor }]}>
                  Try another category or clear your search.
                </Text>
              </View>
            )}
          </CurvedScroll>

          <SheetButton
            label={selected.length > 0 ? `Add ${selected.length} exercise${selected.length === 1 ? '' : 's'}` : 'Done'}
            onPress={onClose}
          />
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16, gap: 12 },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  summaryCopy: { flex: 1, gap: 2 },
  summaryTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  summarySub: { fontSize: 15 },
  clearBtn: { paddingHorizontal: 4, paddingVertical: 6 },
  clearBtnText: { fontSize: 15, fontWeight: '600' },
  selectedScroll: { flexGrow: 0, flexShrink: 0 },
  selectedRow: { gap: 8 },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    height: 36,
    maxWidth: 220,
  },
  selectedText: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  list: { flex: 1 },
  listContent: { paddingBottom: 16 },
  sectionHead: { marginTop: 18 },
  item: { marginBottom: 8 },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32, gap: 8 },
  emptyText: { fontSize: 17, fontWeight: '600' },
  emptySubText: { fontSize: 15, textAlign: 'center' },
});
