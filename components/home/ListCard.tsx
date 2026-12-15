import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import * as Haptics from 'expo-haptics';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

/** Shared colours for the Home list cards. */
export function listColors(isDark: boolean) {
  return {
    label: isDark ? '#FFFFFF' : '#000000',
    secondary: isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)',
    tertiary: isDark ? 'rgba(235,235,245,0.3)' : 'rgba(60,60,67,0.3)',
    track: isDark ? '#2C2C2E' : '#F2F2F7',
    hair: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(60,60,67,0.18)',
    edge: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
  };
}

/** Row padding 16 + thumb 44 + gap 12: dividers start under the row text. */
export const LIST_INSET = 72;
export const LIST_TILE = 44;

/** Plain white card (hairline edge, soft light-mode shadow) with a fade-and-rise entrance. */
export function ListCard({
  card,
  isDark,
  delay = 0,
  children,
}: {
  card: string;
  isDark: boolean;
  delay?: number;
  children: ReactNode;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 480,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [anim, delay]);
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const c = listColors(isDark);

  return (
    <Animated.View
      style={[
        s.card,
        {
          backgroundColor: card,
          borderColor: c.edge,
          shadowOpacity: isDark ? 0 : 0.06,
          opacity: anim,
          transform: [{ translateY }],
        },
      ]}
    >
      <View style={s.clip}>{children}</View>
    </Animated.View>
  );
}

/** Home card header: bold title, caption, and a round add button. */
export function HomeCardHeader({
  title,
  caption,
  isDark,
  addLabel,
  onPress,
}: {
  title: string;
  caption: string;
  isDark: boolean;
  addLabel: string;
  onPress?: () => void;
}) {
  const c = listColors(isDark);
  return (
    <View style={s.header}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${title}, ${caption}`}
        style={s.headerCopy}
      >
        <Text style={[s.title, { color: c.label }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[s.caption, { color: c.secondary }]} numberOfLines={1}>
          {caption}
        </Text>
      </Pressable>
      {onPress ? (
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            onPress();
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          style={({ pressed }) => [
            s.add,
            { backgroundColor: c.label, transform: [{ scale: pressed ? 0.92 : 1 }] },
          ]}
        >
          <Ionicons name="add" size={22} color={isDark ? '#000000' : '#FFFFFF'} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Hairline between rows, inset to line up with the row text. */
export function ListDivider({ isDark, inset = LIST_INSET }: { isDark: boolean; inset?: number }) {
  return <View style={[s.divider, { marginLeft: inset, marginRight: 16, backgroundColor: listColors(isDark).hair }]} />;
}

/** Full-width soft pill for a secondary "log more" action under a list. */
export function SoftButton({
  label,
  isDark,
  onPress,
}: {
  label: string;
  isDark: boolean;
  onPress: () => void;
}) {
  const c = listColors(isDark);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [s.soft, { backgroundColor: c.track, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
    >
      <Ionicons name="add" size={18} color={c.label} />
      <Text style={[s.softLabel, { color: c.label }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  clip: { borderRadius: 24, overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  headerCopy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.5 },
  caption: { fontSize: 15, letterSpacing: -0.2 },
  add: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  divider: { height: StyleSheet.hairlineWidth },
  soft: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
    marginHorizontal: 16,
    marginTop: 6,
    marginBottom: 16,
  },
  softLabel: { fontSize: 15, fontWeight: '600' },
});
