import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { SegmentedDial } from '@/components/home/SegmentedDial';
import { usePalette } from '@/lib/log-theme';

/**
 * "Today" rings: the same segmented dials used on the food result and Home
 * Macros card, one per daily goal. Each ring opens its log.
 */

export interface LogRing {
  key: string;
  label: string;
  /** Short value under the label, e.g. "1,240 kcal". */
  value: string;
  /** 0..1 (clamped). */
  progress: number;
  color: string;
  onPress: () => void;
}

const DIAL = 88;

function Ring({ ring, delay, track, label, secondary }: {
  ring: LogRing;
  delay: number;
  track: string;
  label: string;
  secondary: string;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const [p, setP] = useState(0);
  const target = Math.max(0, Math.min(ring.progress, 1));

  useEffect(() => {
    const id = anim.addListener(({ value }) => setP(value));
    Animated.timing(anim, {
      toValue: target,
      duration: 900,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [anim, target, delay]);

  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        ring.onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${ring.label}, ${ring.value}, ${Math.round(target * 100)} percent of goal`}
      style={({ pressed }) => [s.ring, { transform: [{ scale: pressed ? 0.96 : 1 }] }]}
    >
      <SegmentedDial
        size={DIAL}
        progress={p}
        trackColor={track}
        fillColor={ring.color}
        haloColor={`${ring.color}24`}
        tickCount={30}
      >
        <View style={s.center}>
          <Text style={[s.pct, { color: label }]}>
            {Math.round(p * 100)}
            <Text style={[s.pctUnit, { color: secondary }]}>%</Text>
          </Text>
        </View>
      </SegmentedDial>
      <Text style={[s.label, { color: label }]}>{ring.label}</Text>
      <Text style={[s.value, { color: secondary }]} numberOfLines={1}>
        {ring.value}
      </Text>
    </Pressable>
  );
}

export function LogRingsCard({ rings }: { rings: LogRing[] }) {
  const P = usePalette();
  const label = P.isDark ? '#FFFFFF' : '#000000';
  const secondary = P.isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';
  const track = P.isDark ? '#3A3A3C' : '#E5E5EA';

  return (
    <View
      style={[
        s.card,
        {
          backgroundColor: P.card,
          borderColor: P.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
          shadowOpacity: P.isDark ? 0 : 0.06,
        },
      ]}
    >
      <Text style={[s.heading, { color: secondary }]}>Daily goals</Text>
      <View style={s.row}>
        {rings.map((r, i) => (
          <Ring key={r.key} ring={r} delay={120 + i * 90} track={track} label={label} secondary={secondary} />
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 28,
    paddingTop: 16,
    paddingBottom: 18,
    paddingHorizontal: 8,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  heading: { fontSize: 15, fontWeight: '500', paddingHorizontal: 12 },
  row: { flexDirection: 'row', marginTop: 14 },
  ring: { flex: 1, alignItems: 'center' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pct: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  pctUnit: { fontSize: 13, fontWeight: '600' },
  label: { fontSize: 15, fontWeight: '600', marginTop: 10 },
  value: { fontSize: 13, fontWeight: '500', marginTop: 2, fontVariant: ['tabular-nums'] },
});
