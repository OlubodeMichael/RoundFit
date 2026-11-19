import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  Animated,
  Easing,
  LayoutAnimation,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';

import { SOURCE_GROUPS, SOURCES, type SourceGroupId, type SourceId } from '@/constants/sources';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface SourceListPalette {
  card: string;
  edge: string;
  sunken: string;
  hi: string;
  mid: string;
  accent: string;
}

interface Props {
  groupIds: SourceGroupId[];
  P: SourceListPalette;
  /** Groups expanded on first render. All start collapsed by default. */
  initiallyOpen?: SourceGroupId[];
  /** Stagger the cards in on mount. */
  animateIn?: boolean;
}

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

// iOS system tints, one per topic.
const GROUP_ICON: Record<SourceGroupId, { icon: IconName; tint: string }> = {
  calorieTarget:    { icon: 'fire',               tint: '#FF3B30' },
  macroTargets:     { icon: 'chart-donut',        tint: '#34C759' },
  sleepTarget:      { icon: 'power-sleep',        tint: '#5856D6' },
  activity:         { icon: 'walk',               tint: '#FF9500' },
  hydration:        { icon: 'water',              tint: '#32ADE6' },
  recoveryScore:    { icon: 'heart-pulse',        tint: '#FF2D55' },
  illnessSignals:   { icon: 'thermometer',        tint: '#FFCC00' },
  trainingLoad:     { icon: 'dumbbell',           tint: '#007AFF' },
  sorenessEstimate: { icon: 'arm-flex',           tint: '#AF52DE' },
};

async function openSource(url: string) {
  Haptics.selectionAsync().catch(() => {});
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    Linking.openURL(url).catch(() => {});
  }
}

/** Accordion of citation cards: what RoundFit calculates, then the sources it is based on. */
export function SourceList({ groupIds, P, initiallyOpen = [], animateIn = false }: Props) {
  const [open, setOpen] = useState<Set<SourceGroupId>>(() => new Set(initiallyOpen));

  const toggle = (id: SourceGroupId) => {
    Haptics.selectionAsync().catch(() => {});
    LayoutAnimation.configureNext(
      LayoutAnimation.create(260, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity),
    );
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <View style={s.list}>
      {groupIds.map((id, index) => (
        <GroupCard
          key={id}
          id={id}
          index={index}
          isOpen={open.has(id)}
          onToggle={() => toggle(id)}
          P={P}
          animateIn={animateIn}
        />
      ))}
    </View>
  );
}

function GroupCard({
  id, index, isOpen, onToggle, P, animateIn,
}: {
  id: SourceGroupId;
  index: number;
  isOpen: boolean;
  onToggle: () => void;
  P: SourceListPalette;
  animateIn: boolean;
}) {
  const group = SOURCE_GROUPS[id];
  const { icon, tint } = GROUP_ICON[id];
  const rotate = useRef(new Animated.Value(isOpen ? 1 : 0)).current;
  const enter = useRef(new Animated.Value(animateIn ? 0 : 1)).current;

  useEffect(() => {
    Animated.timing(rotate, {
      toValue: isOpen ? 1 : 0,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [isOpen, rotate]);

  useEffect(() => {
    if (!animateIn) return;
    Animated.timing(enter, {
      toValue: 1,
      duration: 460,
      delay: 220 + index * 110,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [animateIn, enter, index]);

  const chevron = rotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] });
  const enterY = enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });
  const count = group.sources.length;

  return (
    <Animated.View
      style={[
        s.group,
        { backgroundColor: P.card, borderColor: P.edge, opacity: enter, transform: [{ translateY: enterY }] },
      ]}
    >
      <Pressable
        style={({ pressed }) => [s.groupHeader, pressed && s.pressed]}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: isOpen }}
        accessibilityLabel={`${group.title}. ${count} sources.`}
        accessibilityHint={isOpen ? 'Collapses this section' : 'Shows how this is calculated and its sources'}
      >
        <View style={[s.iconTile, { backgroundColor: tint }]}>
          <MaterialCommunityIcons name={icon} size={18} color="#FFFFFF" />
        </View>
        <View style={s.groupHeaderCopy}>
          <Text style={[s.groupTitle, { color: P.hi }]}>{group.title}</Text>
          <Text style={[s.groupCount, { color: P.mid }]}>
            {count} {count === 1 ? 'source' : 'sources'}
          </Text>
        </View>
        <Animated.View style={{ transform: [{ rotate: chevron }] }}>
          <Ionicons name="chevron-down" size={18} color={P.mid} />
        </Animated.View>
      </Pressable>

      {isOpen && (
        <View style={s.groupBody}>
          <View style={[s.howBox, { backgroundColor: P.sunken }]}>
            <Text style={[s.howLabel, { color: P.hi }]}>How we use it</Text>
            <Text style={[s.howWeUseIt, { color: P.mid }]}>{group.howWeUseIt}</Text>
          </View>
          <View>
            {group.sources.map((sourceId, i) => (
              <SourceRow key={sourceId} id={sourceId} n={i + 1} P={P} tint={tint} />
            ))}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

function SourceRow({
  id, n, P, tint,
}: {
  id: SourceId;
  n: number;
  P: SourceListPalette;
  tint: string;
}) {
  const src = SOURCES[id];
  return (
    <Pressable
      style={({ pressed }) => [s.row, n > 1 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: P.edge }, pressed && s.pressed]}
      onPress={() => openSource(src.url)}
      accessibilityRole="link"
      accessibilityLabel={`${src.title}. ${src.authors}, ${src.year}. Opens the source.`}
    >
      <View style={[s.num, { backgroundColor: `${tint}1F` }]}>
        <Text style={[s.numText, { color: tint }]}>{n}</Text>
      </View>
      <View style={s.rowCopy}>
        <Text style={[s.rowTitle, { color: P.hi }]}>{src.title}</Text>
        <Text style={[s.rowMeta, { color: P.mid }]} numberOfLines={2}>
          {src.authors} · {src.year} · {src.publisher}
        </Text>
        <Text style={[s.rowSupports, { color: P.mid }]}>{src.supports}</Text>
      </View>
      <Ionicons name="open-outline" size={15} color={P.mid} style={s.rowIcon} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: { gap: 12 },
  group: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
  },
  pressed: { opacity: 0.6 },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  iconTile: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  groupHeaderCopy: { flex: 1, gap: 1 },
  groupTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
  groupCount: { fontSize: 13 },
  groupBody: { paddingHorizontal: 14, paddingBottom: 6 },
  howBox: { borderRadius: 14, padding: 12, gap: 4, marginBottom: 4 },
  howLabel: { fontSize: 13, fontWeight: '600', letterSpacing: -0.1 },
  howWeUseIt: { fontSize: 13.5, lineHeight: 19 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  numText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rowCopy: { flex: 1, gap: 3 },
  rowTitle: { fontSize: 14, fontWeight: '600', lineHeight: 19, letterSpacing: -0.1 },
  rowMeta: { fontSize: 12, lineHeight: 16 },
  rowSupports: { fontSize: 12, lineHeight: 16 },
  rowIcon: { marginTop: 2 },
});
