import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useSheetColors } from '@/components/ui/sheet-kit';

import { ExerciseCategoryRail } from './ExerciseCategoryRail';

interface ExercisePickerFiltersProps {
  search: string;
  onSearchChange: (value: string) => void;
  activeCategory: string;
  onCategoryChange: (category: string) => void;
  categoryOptions: string[];
  accentColor: string;
  sunkenColor: string;
  surfaceColor: string;
  borderColor: string;
  textColor: string;
  textFaintColor: string;
}

export function ExercisePickerFilters({
  search,
  onSearchChange,
  activeCategory,
  onCategoryChange,
  categoryOptions,
  accentColor,
  sunkenColor,
  surfaceColor,
  borderColor,
  textColor,
  textFaintColor,
}: ExercisePickerFiltersProps) {
  const C = useSheetColors();
  return (
    <View style={s.wrap}>
      <View style={[s.searchBar, { backgroundColor: C.track }]}>
        <Ionicons name="search" size={17} color={C.secondary} />
        <TextInput
          value={search}
          onChangeText={onSearchChange}
          placeholder="Search exercises"
          placeholderTextColor={C.secondary}
          style={[s.searchInput, { color: C.label }]}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
        />
        {search.length > 0 && (
          <Pressable onPress={() => onSearchChange('')} hitSlop={10} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={17} color={C.tertiary} />
          </Pressable>
        )}
      </View>

      <ExerciseCategoryRail
        activeCategory={activeCategory}
        onCategoryChange={onCategoryChange}
        categoryOptions={categoryOptions}
        accentColor={accentColor}
        sunkenColor={sunkenColor}
        surfaceColor={surfaceColor}
        borderColor={borderColor}
        textColor={textColor}
        textFaintColor={textFaintColor}
      />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: 12,
  },
  searchInput: { flex: 1, fontSize: 17, height: 44, paddingVertical: 0 },
});
