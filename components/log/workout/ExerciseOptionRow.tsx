import type { ComponentProps } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSheetColors } from '@/components/ui/sheet-kit';

export type ExerciseOptionMode = 'single' | 'multi';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface ExerciseOptionRowProps {
  name: string;
  icon: IoniconName;
  iconAccent: string;
  selected: boolean;
  mode: ExerciseOptionMode;
  onPress: () => void;
  accentColor: string;
  accentSoft: string;
  textColor: string;
  textFaintColor: string;
  borderColor: string;
  surfaceColor: string;
  isLast?: boolean;
  isCustom?: boolean;
  onRemove?: () => void;
  /** Render as its own rounded card (curved lists) instead of a grouped row. */
  card?: boolean;
}

export function ExerciseOptionRow({
  name,
  icon,
  selected,
  mode,
  onPress,
  isLast = false,
  isCustom = false,
  onRemove,
  card = false,
}: ExerciseOptionRowProps) {
  const C = useSheetColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: mode === 'multi' ? selected : undefined }}
      style={({ pressed }) => [
        s.row,
        card && [s.card, { backgroundColor: C.track, borderColor: selected ? C.accent : 'transparent' }],
        pressed && (card ? s.cardPressed : { backgroundColor: C.hair }),
      ]}
    >
      <View style={[s.iconChip, { backgroundColor: selected ? C.accent : card ? C.raised : C.track }]}>
        <Ionicons name={icon} size={17} color={selected ? '#FFFFFF' : C.label} />
      </View>
      <Text style={[s.name, { color: C.label }, selected && s.nameSelected]} numberOfLines={2}>
        {name}
      </Text>
      {isCustom && (
        <Text style={[s.custom, { color: C.tertiary }]}>Custom</Text>
      )}
      {isCustom && onRemove ? (
        <Pressable
          onPress={onRemove}
          hitSlop={10}
          accessibilityLabel={`Remove ${name}`}
          style={({ pressed }) => [s.removeBtn, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name="trash-outline" size={17} color={C.secondary} />
        </Pressable>
      ) : null}
      {mode === 'multi' ? (
        <View
          style={[
            s.check,
            { borderColor: selected ? C.accent : C.tertiary, backgroundColor: selected ? C.accent : 'transparent' },
          ]}
        >
          {selected && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
        </View>
      ) : !isCustom ? (
        <Ionicons name="chevron-forward" size={17} color={C.tertiary} />
      ) : null}
      {!isLast && !card && <View style={[s.divider, { backgroundColor: C.hair }]} />}
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    paddingHorizontal: 16,
    gap: 10,
  },
  iconChip: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  card: { minHeight: 56, borderRadius: 18, borderWidth: 1.5 },
  cardPressed: { opacity: 0.8, transform: [{ scale: 0.98 }] },
  name: { flex: 1, fontSize: 17, fontWeight: '400', letterSpacing: -0.4 },
  nameSelected: { fontWeight: '600' },
  custom: { fontSize: 13, fontWeight: '500' },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtn: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  divider: { position: 'absolute', left: 60, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
});
