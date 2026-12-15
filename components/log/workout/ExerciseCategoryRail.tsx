import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { useSheetColors } from '@/components/ui/sheet-kit';

interface ExerciseCategoryRailProps {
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

function categoryLabel(category: string): string {
  return category === 'all' ? 'All' : category;
}

export function ExerciseCategoryRail({
  activeCategory,
  onCategoryChange,
  categoryOptions,
}: ExerciseCategoryRailProps) {
  const C = useSheetColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.rail} contentContainerStyle={s.scroll}>
      {categoryOptions.map((cat) => {
        const active = cat === activeCategory;
        return (
          <Pressable
            key={cat}
            onPress={() => onCategoryChange(cat)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={categoryLabel(cat)}
            style={({ pressed }) => [
              s.chip,
              { backgroundColor: active ? C.btn : C.track },
              pressed && s.pressed,
            ]}
          >
            <Text style={[s.label, { color: active ? C.btnText : C.label }]}>{categoryLabel(cat)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  rail: { flexGrow: 0, flexShrink: 0 },
  scroll: { gap: 8, paddingVertical: 2 },
  chip: { height: 38, paddingHorizontal: 16, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  label: { fontSize: 15, fontWeight: '600', letterSpacing: -0.2 },
});
