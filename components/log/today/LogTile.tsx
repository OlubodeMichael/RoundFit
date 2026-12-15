import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { usePalette } from '@/lib/log-theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];


/**
 * Bento tile for the Log tab: tinted icon, a round "+" add affordance, then a
 * big value. `wide` tiles span the row and can show a goal progress bar.
 */
export interface LogTileProps {
  icon: IoniconName;
  title: string;
  value: string;
  unit?: string;
  caption: string;
  color: string;
  progress?: number;
  wide?: boolean;
  onPress: () => void;
}

export function LogTile({ icon, title, value, unit, caption, color, progress, wide, onPress }: LogTileProps) {
  const P = usePalette();
  const label = P.isDark ? '#FFFFFF' : '#000000';
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';
  const track = P.isDark ? '#2C2C2E' : '#F2F2F7';
  const empty = value === '—' || value === '0' || value.length === 0;

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${empty ? 'not logged' : `${value} ${unit ?? ''}`}. ${caption}`}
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
      <View style={s.top}>
        <View style={[s.icon, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={icon} size={20} color={color} />
        </View>
        <Text style={[s.title, { color: label }]} numberOfLines={1}>
          {title}
        </Text>
        <View style={[s.add, { backgroundColor: track }]}>
          <Ionicons name="add" size={18} color={label} />
        </View>
      </View>

      <View style={s.valueRow}>
        <Text
          style={[s.value, { color: empty ? secondary : label }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {value}
        </Text>
        {unit && !empty ? <Text style={[s.unit, { color: secondary }]}>{unit}</Text> : null}
      </View>

      <Text style={[s.caption, { color: secondary }]} numberOfLines={1}>
        {caption}
      </Text>

      {typeof progress === 'number' && (
        <View style={[s.bar, { backgroundColor: track }]}>
          <View
            style={{
              width: `${Math.max(0, Math.min(progress, 1)) * 100}%`,
              height: '100%',
              borderRadius: 4,
              backgroundColor: color,
            }}
          />
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  // Hairline edge + soft drop shadow (shadow is light mode only; it can't be
  // seen on the dark background, so the border carries the edge there).
  tile: {
    borderRadius: 24,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  half: { flex: 1 },
  wide: { width: '100%' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 16, fontWeight: '600' },
  add: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 18 },
  value: { fontSize: 30, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'], flexShrink: 1 },
  unit: { fontSize: 15, fontWeight: '600' },
  caption: { fontSize: 13, fontWeight: '500', marginTop: 2 },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 12 },
});
