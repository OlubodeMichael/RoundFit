import { Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import * as Haptics from 'expo-haptics';

import {
  HomeCardHeader,
  LIST_TILE,
  ListCard,
  ListDivider,
  SoftButton,
  listColors,
} from '@/components/home/ListCard';
import type { MealItem } from '@/context/food-context';

const MAX_VISIBLE_MEALS = 5;

/** Meal slots shown when nothing is logged: a tappable invitation per meal. */
const SLOTS = [
  { key: 'breakfast', label: 'Breakfast', photo: require('@/assets/images/meals/breakfast.jpg') },
  { key: 'lunch', label: 'Lunch', photo: require('@/assets/images/meals/lunch.jpg') },
  { key: 'dinner', label: 'Dinner', photo: require('@/assets/images/meals/dinner.jpg') },
  { key: 'snack', label: 'Snack', photo: require('@/assets/images/meals/snack.jpg') },
] as const;

export interface MealsCardPalette {
  card: string;
  cardEdge: string;
  text: string;
  textDim: string;
  textFaint: string;
  hair: string;
  sunken: string;
  calories: string;
  caloriesSoft: string;
  proteinSoft: string;
  carbsSoft: string;
  fatSoft: string;
  protein?: string;
  carbs?: string;
  fat?: string;
  isDark: boolean;
}

export interface MealsCardProps {
  P: MealsCardPalette;
  delay?: number;
  meals: MealItem[];
  totalCalories: number;
  title?: string;
  onLogMore?: () => void;
}

export function MealsCard({
  P,
  delay = 0,
  meals,
  totalCalories,
  title = "Today's Meals",
  onLogMore,
}: MealsCardProps) {
  const caption =
    meals.length === 0
      ? onLogMore ? 'Tap a meal to start' : 'Nothing logged'
      : `${meals.length} ${meals.length === 1 ? 'entry' : 'entries'} · ${totalCalories.toLocaleString()} kcal`;

  return (
    <ListCard card={P.card} isDark={P.isDark} delay={delay}>
      <HomeCardHeader
        title={title}
        caption={caption}
        isDark={P.isDark}
        addLabel="Log a meal"
        onPress={onLogMore}
      />

      {meals.length === 0 ? (
        <MealSlots P={P} onPress={onLogMore} />
      ) : (
        <>
          {meals.slice(0, MAX_VISIBLE_MEALS).map((meal, i) => (
            <View key={meal.id}>
              {i > 0 ? <ListDivider isDark={P.isDark} /> : null}
              <MealLogRow meal={meal} P={P} onPress={onLogMore} />
            </View>
          ))}
          {onLogMore ? <SoftButton label="Log another meal" isDark={P.isDark} onPress={onLogMore} /> : <View style={{ height: 8 }} />}
        </>
      )}
    </ListCard>
  );
}

function MealSlots({ P, onPress }: { P: MealsCardPalette; onPress?: () => void }) {
  const c = listColors(P.isDark);
  return (
    <View style={s.slots}>
      {SLOTS.map((slot) => (
        <Pressable
          key={slot.key}
          onPress={() => {
            if (!onPress) return;
            void Haptics.selectionAsync();
            onPress();
          }}
          disabled={!onPress}
          accessibilityRole={onPress ? 'button' : undefined}
          accessibilityLabel={onPress ? `Log ${slot.label.toLowerCase()}` : `${slot.label}, nothing logged`}
          style={({ pressed }) => [s.slot, { transform: [{ scale: pressed ? 0.95 : 1 }] }]}
        >
          <View style={[s.slotPhoto, { backgroundColor: c.track }]}>
            <Image
              source={slot.photo}
              style={[StyleSheet.absoluteFill, { transform: [{ scale: 1.6 }] }]}
              contentFit="cover"
              accessible={false}
            />
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.55)']}
              locations={[0.45, 1]}
              style={StyleSheet.absoluteFill}
            />
            {onPress ? (
              <View style={s.slotAdd}>
                <Ionicons name="add" size={14} color="#000000" />
              </View>
            ) : null}
            <Text style={s.slotLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {slot.label}
            </Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

function MealLogRow({
  meal,
  P,
  onPress,
}: {
  meal: MealItem;
  P: MealsCardPalette;
  onPress?: () => void;
}) {
  const c = listColors(P.isDark);
  const firstFood = meal.name.split(',')[0]?.trim() || meal.name;
  const mealLabel = meal.meal ? meal.meal.charAt(0).toUpperCase() + meal.meal.slice(1).replace(/_/g, ' ') : '';

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityLabel={`${firstFood}, ${meal.cals} calories, ${mealLabel} at ${meal.time}`}
      style={({ pressed }) => [s.row, onPress && pressed && { backgroundColor: c.track }]}
    >
      {meal.imageUrl ? (
        <Image
          source={meal.imageUrl}
          style={s.thumb}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={150}
        />
      ) : (
        <View style={[s.thumb, s.thumbEmpty, { backgroundColor: c.track }]}>
          <Ionicons name="restaurant-outline" size={17} color={c.secondary} />
        </View>
      )}
      <View style={s.rowCopy}>
        <Text style={[s.rowTitle, { color: c.label }]} numberOfLines={1}>
          {firstFood}
        </Text>
        <View style={s.metaRow}>
          <Text style={[s.rowMeta, { color: c.secondary }]} numberOfLines={1}>
            {mealLabel ? `${mealLabel} · ` : ''}
            {meal.time}
          </Text>
          {[
            { k: 'p', v: meal.protein, color: P.protein ?? '#10B981' },
            { k: 'c', v: meal.carbs, color: P.carbs ?? '#D97706' },
            { k: 'f', v: meal.fat, color: P.fat ?? '#7C3AED' },
          ]
            .filter((m) => typeof m.v === 'number')
            .map((m) => (
              <View key={m.k} style={s.macro}>
                <View style={[s.macroDot, { backgroundColor: m.color }]} />
                <Text style={[s.rowMeta, { color: c.secondary }]}>{Math.round(m.v as number)}g</Text>
              </View>
            ))}
        </View>
      </View>
      <Text style={[s.rowValue, { color: c.label }]}>
        {meal.cals.toLocaleString()}
        <Text style={[s.rowUnit, { color: c.secondary }]}> kcal</Text>
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  slots: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingBottom: 16, paddingTop: 2 },
  slot: { flex: 1 },
  slotPhoto: { width: '100%', aspectRatio: 0.82, borderRadius: 18, overflow: 'hidden' },
  slotAdd: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotLabel: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 8,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 60,
  },
  thumb: { width: LIST_TILE, height: LIST_TILE, borderRadius: 14 },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '500', letterSpacing: -0.3 },
  rowMeta: { fontSize: 14, letterSpacing: -0.1, fontVariant: ['tabular-nums'], flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  macro: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  macroDot: { width: 6, height: 6, borderRadius: 3 },
  rowValue: { fontSize: 16, fontWeight: '600', fontVariant: ['tabular-nums'] },
  rowUnit: { fontSize: 14, fontWeight: '400' },
});
