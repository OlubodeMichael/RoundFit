import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

import { SheetButton, useSheetColors } from '@/components/ui/sheet-kit';
import { usePalette } from '@/lib/log-theme';
import { useExerciseLibrary } from '@/hooks/use-exercise-library';
import { ExerciseCustomAddRow } from './ExerciseCustomAddRow';
import { CurvedItem, CurvedScroll } from '@/components/ui/CurvedScroll';
import { getExerciseCategoryAppearance } from '@/constants/exercise-category-icons';
import { ExerciseOptionRow } from './ExerciseOptionRow';
import { ExercisePickerFilters } from './ExercisePickerFilters';
import { MuscleGroupBanner } from './MuscleGroupBanner';
import type { WorkoutType } from './types';

export type ExercisePickerMode = 'single' | 'multi';

interface BaseProps {
  visible: boolean;
  workoutType: WorkoutType;
  onClose: () => void;
  title?: string;
}

interface SingleProps extends BaseProps {
  mode: 'single';
  onSelect: (exercise: string) => void;
}

interface MultiProps extends BaseProps {
  mode: 'multi';
  value: string[];
  onConfirm: (exercises: string[]) => void;
}

export type ExercisePickerProps = SingleProps | MultiProps;

export function ExercisePicker(props: ExercisePickerProps) {
  const { visible, workoutType, onClose, title = 'Choose exercise' } = props;
  const P = usePalette();
  const C = useSheetColors();
  const insets = useSafeAreaInsets();

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');

  useEffect(() => {
    if (!visible) return;
    setSearch('');
    setActiveCategory('all');
  }, [visible]);

  const [localSelected, setLocalSelected] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!visible) return;
    if (props.mode === 'multi') {
      setLocalSelected(new Set(props.value));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const { sections, customNames, addCustomExercise, removeCustomExercise } =
    useExerciseLibrary(workoutType, search);

  const visibleLibrary = useMemo(
    () =>
      activeCategory === 'all'
        ? sections
        : sections.filter((s) => s.category === activeCategory),
    [sections, activeCategory],
  );

  const categoryOptions = useMemo(
    () => ['all', ...sections.map((s) => s.category)],
    [sections],
  );

  const selectedSet =
    props.mode === 'multi' ? localSelected : new Set<string>();

  const handleTap = (name: string) => {
    if (props.mode === 'single') {
      props.onSelect(name);
      onClose();
      return;
    }
    setLocalSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const handleConfirmMulti = () => {
    if (props.mode !== 'multi') return;
    props.onConfirm(Array.from(localSelected));
    onClose();
  };

  const handleAddCustom = async (name: string, category: string) => {
    const result = await addCustomExercise(name, category);
    if (result === 'added') {
      setActiveCategory(category);
    }
    return result;
  };

  const handleRemoveCustom = async (name: string) => {
    await removeCustomExercise(name);
    if (props.mode === 'multi') {
      setLocalSelected((prev) => {
        const next = new Set(prev);
        next.delete(name);
        return next;
      });
    }
  };

  const selectionCount = props.mode === 'multi' ? localSelected.size : 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[s.root, { backgroundColor: C.bg }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={s.header}>
          <View style={s.hdrCopy}>
            <Text style={[s.hdrTitle, { color: C.label }]}>{title}</Text>
            {props.mode === 'multi' && (
              <Text style={[s.hdrSub, { color: C.secondary }]}>
                {selectionCount > 0 ? `${selectionCount} selected` : 'Pick one or more'}
              </Text>
            )}
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [s.closeBtn, { backgroundColor: C.track }, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name="close" size={20} color={C.label} />
          </Pressable>
        </View>

        <View style={s.filters}>
          <ExercisePickerFilters
            search={search}
            onSearchChange={setSearch}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
            categoryOptions={categoryOptions}
            accentColor={P.workout}
            sunkenColor={P.sunken}
            surfaceColor={P.card}
            borderColor={P.cardEdge}
            textColor={P.text}
            textFaintColor={P.textFaint}
          />

          {props.mode === 'multi' && localSelected.size > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={s.selectedScroll}
              contentContainerStyle={s.selectedRow}
            >
              {Array.from(localSelected).map((name) => (
                <Pressable
                  key={name}
                  onPress={() => handleTap(name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${name}`}
                  style={[s.selectedPill, { backgroundColor: C.btn }]}
                >
                  <Text style={[s.selectedPillText, { color: C.btnText }]} numberOfLines={1}>
                    {name}
                  </Text>
                  <Ionicons name="close" size={14} color={C.btnText} />
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        <CurvedScroll
          style={s.list}
          contentContainerStyle={[s.listContent, { paddingBottom: insets.bottom + (props.mode === 'multi' ? 88 : 24) }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {visibleLibrary.length === 0 ? (
            <View style={s.emptyState}>
              <Ionicons name="search" size={28} color={C.tertiary} />
              <Text style={[s.emptyTitle, { color: C.label }]}>
                {search ? 'No matches found' : 'No exercises here'}
              </Text>
              <Text style={[s.emptySub, { color: C.secondary }]}>
                {search
                  ? `Nothing matched "${search}". Try another term or add one below.`
                  : 'Pick a category above or add your own exercise.'}
              </Text>
              {activeCategory !== 'all' && (
                <View style={s.addCustomWrap}>
                  <ExerciseCustomAddRow
                    category={activeCategory}
                    onAdd={handleAddCustom}
                    accentColor={P.workout}
                    sunkenColor={P.sunken}
                    borderColor={P.cardEdge}
                    textColor={P.text}
                    textFaintColor={P.textFaint}
                  />
                </View>
              )}
            </View>
          ) : (
            visibleLibrary.flatMap((section) => [
              <CurvedItem key={`h-${section.category}`} style={s.sectionHead}>
                <MuscleGroupBanner category={section.category} />
              </CurvedItem>,
              ...section.exercises.map((name) => (
                <CurvedItem key={`e-${section.category}-${name}`} style={s.item}>
                  <ExerciseOptionRow
                    card
                    name={name}
                    icon={getExerciseCategoryAppearance(section.category).icon}
                    iconAccent={C.accent}
                    selected={selectedSet.has(name)}
                    mode={props.mode}
                    onPress={() => handleTap(name)}
                    accentColor={C.accent}
                    accentSoft={C.track}
                    textColor={C.label}
                    textFaintColor={C.secondary}
                    borderColor={C.hair}
                    surfaceColor={C.track}
                    isCustom={customNames.has(name)}
                    onRemove={customNames.has(name) ? () => handleRemoveCustom(name) : undefined}
                  />
                </CurvedItem>
              )),
              <CurvedItem key={`a-${section.category}`}>
                <ExerciseCustomAddRow
                  category={section.category}
                  onAdd={handleAddCustom}
                  accentColor={P.workout}
                  sunkenColor={P.sunken}
                  borderColor={P.cardEdge}
                  textColor={P.text}
                  textFaintColor={P.textFaint}
                />
              </CurvedItem>,
            ])
          )}
        </CurvedScroll>

        {props.mode === 'multi' && (
          <View
            style={[
              s.bottomBar,
              { backgroundColor: C.bg, borderTopColor: C.hair, paddingBottom: insets.bottom + 10 },
            ]}
          >
            <SheetButton
              label={selectionCount > 0 ? `Add ${selectionCount} exercise${selectionCount === 1 ? '' : 's'}` : 'Done'}
              onPress={handleConfirmMulti}
            />
          </View>
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  hdrCopy: { flex: 1 },
  hdrTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.8 },
  hdrSub: { fontSize: 15, fontWeight: '500', marginTop: 2 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginTop: 2 },

  filters: { paddingHorizontal: 20, paddingTop: 14, gap: 10 },
  selectedScroll: { flexGrow: 0, flexShrink: 0 },
  selectedRow: { gap: 8 },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    maxWidth: 200,
  },
  selectedPillText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },

  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 6 },
  sectionHead: { marginTop: 22 },
  item: { marginBottom: 8 },
  addCustomWrap: { marginTop: 16, width: '100%' },

  emptyState: { alignItems: 'center', paddingTop: 48, paddingHorizontal: 24, gap: 10 },
  emptyTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.3 },
  emptySub: { fontSize: 15, textAlign: 'center', lineHeight: 20 },

  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
