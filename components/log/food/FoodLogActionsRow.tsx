import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getCardAccent } from '@/components/ui/gradient-card-theme';
import { usePalette } from '@/lib/log-theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const ORANGE = '#F97316';

export interface FoodLogActionsRowProps {
  onPhoto: () => void;
  onManual: () => void;
  onSearch: () => void;
  /**
   * Marks the Pro tiles. Manual entry is never marked: it is the free path that
   * keeps food logging usable without a subscription.
   */
  proLocked?: boolean;
}

/** Quick add: AI Photo as the wide lead action, Manual and Search beneath it. */
export function FoodLogActionsRow({ onPhoto, onManual, onSearch, proLocked = false }: FoodLogActionsRowProps) {
  const P = usePalette();
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';

  return (
    <View style={s.wrap}>
      <Text style={[s.sectionTitle, { color: secondary }]}>Quick add</Text>

      <Tile
        wide
        title="AI Photo"
        subtitle="Snap a meal, get the calories"
        icon="camera"
        color={ORANGE}
        locked={proLocked}
        onPress={onPhoto}
      />

      <View style={s.row}>
        <Tile
          title="Manual"
          subtitle="Type it in"
          icon="create"
          color={getCardAccent('protein', P.isDark).iconBg}
          onPress={onManual}
        />
        <Tile
          title="Search"
          subtitle="Food database"
          icon="search"
          color={getCardAccent('fat', P.isDark).iconBg}
          locked={proLocked}
          onPress={onSearch}
        />
      </View>
    </View>
  );
}

function Tile({
  title,
  subtitle,
  icon,
  color,
  wide = false,
  locked = false,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: IoniconName;
  color: string;
  wide?: boolean;
  locked?: boolean;
  onPress: () => void;
}) {
  const P = usePalette();
  const label = P.isDark ? '#FFFFFF' : '#000000';
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';
  const track = P.isDark ? '#2C2C2E' : '#F2F2F7';

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}${locked ? ', requires RoundFit Pro' : ''}`}
      style={({ pressed }) => [
        s.tile,
        wide ? s.wide : s.half,
        {
          backgroundColor: P.card,
          borderColor: P.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
          shadowOpacity: P.isDark ? 0 : 0.06,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <View style={[wide ? s.iconLg : s.icon, { backgroundColor: `${color}1F` }]}>
        <Ionicons name={icon} size={wide ? 24 : 20} color={color} />
      </View>

      <View style={s.copy}>
        <Text style={[wide ? s.titleLg : s.title, { color: label }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[s.subtitle, { color: secondary }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>

      {locked ? (
        <View style={[s.pro, { backgroundColor: track }, !wide && s.proCorner]}>
          <Ionicons name="lock-closed" size={10} color={secondary} />
          <Text style={[s.proText, { color: secondary }]}>Pro</Text>
        </View>
      ) : wide ? (
        <Ionicons name="chevron-forward" size={18} color={secondary} />
      ) : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '500', marginLeft: 4, marginTop: 8 },
  row: { flexDirection: 'row', gap: 10 },
  tile: {
    borderRadius: 24,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  wide: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 14 },
  half: { flex: 1, minWidth: 0, gap: 12 },
  iconLg: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  titleLg: { fontSize: 17, fontWeight: '600' },
  title: { fontSize: 16, fontWeight: '600' },
  subtitle: { fontSize: 14, fontWeight: '500' },
  pro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  proCorner: { position: 'absolute', top: 14, right: 14 },
  proText: { fontSize: 12, fontWeight: '600' },
});
