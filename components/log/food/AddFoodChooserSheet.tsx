import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, type ComponentProps } from 'react';
import { Animated, Dimensions, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import { usePalette } from '@/lib/log-theme';

/**
 * "Add to Breakfast" sheet shown when a meal card is tapped. Same solid sheet
 * as the weigh-in sheet: one hero action (AI photo) and three quieter tiles
 * (Scan, Search, Manual). The caller runs the chosen action after the sheet
 * has closed, so the camera / manual modal never stacks on top of this one.
 */

export type AddFoodMethod = 'photo' | 'scan' | 'search' | 'manual';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const O = '#F97316';
const O_LIGHT = '#FB923C';

// Content is a fixed size, so size the sheet to it (in points) instead of a
// screen fraction, which left empty space at the bottom on tall phones.
const SHEET_H = 372;

const TILES: { id: Exclude<AddFoodMethod, 'photo'>; title: string; icon: IoniconName; pro: boolean }[] = [
  { id: 'scan', title: 'Scan', icon: 'barcode-outline', pro: true },
  { id: 'search', title: 'Search', icon: 'search', pro: true },
  { id: 'manual', title: 'Manual', icon: 'create-outline', pro: false },
];

interface Props {
  visible: boolean;
  /** Meal name for the eyebrow, e.g. "Breakfast". */
  mealTitle: string | null;
  mealIcon?: IoniconName;
  proLocked: boolean;
  onClose: () => void;
  onChoose: (method: AddFoodMethod) => void;
}

export function AddFoodChooserSheet({ visible, mealTitle, mealIcon, proLocked, onClose, onChoose }: Props) {
  const P = usePalette();
  const C = P.isDark
    ? { track: '#2C2C2E', raised: '#3A3A3C', label: '#FFFFFF', secondary: 'rgba(235,235,245,0.6)' }
    : { track: '#F2F2F7', raised: '#FFFFFF', label: '#000000', secondary: 'rgba(60,60,67,0.6)' };

  // Gentle staggered entrance: header, hero, then the tile row.
  const a = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!visible) return;
    a.forEach((v) => v.setValue(0));
    Animated.stagger(
      50,
      a.map((v) =>
        Animated.timing(v, { toValue: 1, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ),
    ).start();
  }, [visible, a]);
  const enter = (v: Animated.Value) => ({
    opacity: v,
    transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
  });

  const choose = (m: AddFoodMethod) => {
    void Haptics.selectionAsync();
    onChoose(m);
  };

  return (
    <AppModal visible={visible} onClose={onClose} sheetHeight={SHEET_H / Dimensions.get('window').height} surface="solid">
      <View style={s.body}>
        {/* Header */}
        <Animated.View style={[s.header, enter(a[0])]}>
          <View style={{ flex: 1 }}>
            <View style={s.eyebrowRow}>
              {mealIcon ? <Ionicons name={mealIcon} size={14} color={C.secondary} /> : null}
              <Text style={[s.eyebrow, { color: C.secondary }]}>{mealTitle ?? 'Food'}</Text>
            </View>
            <Text style={[s.title, { color: C.label }]}>Add food</Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={({ pressed }) => [s.close, { backgroundColor: C.track, opacity: pressed ? 0.7 : 1 }]}
          >
            <Ionicons name="close" size={20} color={C.secondary} />
          </Pressable>
        </Animated.View>

        {/* Hero: AI photo */}
        <Animated.View style={enter(a[1])}>
          <Pressable
            onPress={() => choose('photo')}
            accessibilityRole="button"
            accessibilityLabel={
              proLocked
                ? 'Snap a photo. AI estimates calories and macros. Requires RoundFit Pro'
                : 'Snap a photo. AI estimates calories and macros'
            }
            style={({ pressed }) => [s.hero, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
          >
            <LinearGradient
              colors={[O, O_LIGHT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={{ flex: 1 }}>
              <View style={s.heroTag}>
                <Ionicons name="sparkles" size={12} color="#FFFFFF" />
                <Text style={s.heroTagText}>{proLocked ? 'AI · Pro' : 'AI'}</Text>
              </View>
              <Text style={s.heroTitle}>Snap a photo</Text>
              <Text style={s.heroSub}>We estimate calories and macros</Text>
            </View>
            <View style={s.heroIcon}>
              <Ionicons name="camera" size={26} color={O} />
            </View>
          </Pressable>
        </Animated.View>

        {/* Other ways */}
        <Animated.View style={[s.tiles, enter(a[2])]}>
          {TILES.map((t) => {
            const locked = t.pro && proLocked;
            return (
              <Pressable
                key={t.id}
                onPress={() => choose(t.id)}
                accessibilityRole="button"
                accessibilityLabel={locked ? `${t.title}, requires RoundFit Pro` : t.title}
                style={({ pressed }) => [
                  s.tile,
                  { backgroundColor: C.track, transform: [{ scale: pressed ? 0.96 : 1 }] },
                ]}
              >
                <View style={[s.tileIcon, { backgroundColor: C.raised }]}>
                  <Ionicons name={t.icon} size={22} color={C.label} />
                </View>
                <Text style={[s.tileTitle, { color: C.label }]}>{t.title}</Text>
                {locked ? (
                  <View style={s.lock}>
                    <Ionicons name="lock-closed" size={11} color={C.secondary} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </Animated.View>
      </View>
    </AppModal>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'flex-start' },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  eyebrow: { fontSize: 15, fontWeight: '500' },
  title: { fontSize: 32, fontWeight: '600', letterSpacing: -1, lineHeight: 37, marginTop: 2 },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },

  hero: {
    marginTop: 20,
    height: 112,
    borderRadius: 24,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  heroTagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  heroTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: '700', letterSpacing: -0.5, marginTop: 8 },
  heroSub: { color: 'rgba(255,255,255,0.85)', fontSize: 14, fontWeight: '500', marginTop: 2 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  tiles: { flexDirection: 'row', gap: 10, marginTop: 10 },
  tile: {
    flex: 1,
    height: 104,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  tileIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  tileTitle: { fontSize: 15, fontWeight: '600' },
  lock: { position: 'absolute', top: 10, right: 12 },
});
