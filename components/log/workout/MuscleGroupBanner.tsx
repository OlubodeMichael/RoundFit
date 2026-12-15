import { StyleSheet, Text, View } from 'react-native';

import { useSheetColors } from '@/components/ui/sheet-kit';
import { getExerciseCategoryAppearance } from '@/constants/exercise-category-icons';
import { muscleGroupBannerByCategory } from '@/constants/muscle-group-banners';

interface MuscleGroupBannerProps {
  category: string;
  /** Kept for API compatibility; the header has one size. */
  compact?: boolean;
}

/** Section header for a muscle group: name plus a one-line description, no imagery. */
export function MuscleGroupBanner({ category }: MuscleGroupBannerProps) {
  const C = useSheetColors();
  const def = muscleGroupBannerByCategory(category);
  const appearance = getExerciseCategoryAppearance(category);

  return (
    <View style={s.header} accessibilityRole="header">
      <Text style={[s.label, { color: C.label }]}>{def?.label ?? category}</Text>
      <Text style={[s.subtitle, { color: C.secondary }]} numberOfLines={1}>
        {def?.subtitle ?? appearance.subtitle}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  header: { paddingHorizontal: 4, marginBottom: 8, gap: 1 },
  label: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, fontWeight: '500' },
});
