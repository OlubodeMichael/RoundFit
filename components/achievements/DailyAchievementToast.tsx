import Ionicons from '@expo/vector-icons/Ionicons';
import { posthog } from '@/lib/posthog';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { useSheetColors } from '@/components/ui/sheet-kit';
import { useTheme } from '@/hooks/use-theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type DailyAchievementKind =
  | 'calories'
  | 'burn'
  | 'protein'
  | 'water'
  | 'steps'
  | 'sleep'
  | 'workout'
  | 'streak'
  | 'all';

export interface DailyAchievement {
  /** Unique per showing, so the same goal can toast again tomorrow. */
  id: string;
  kind: DailyAchievementKind;
  /** e.g. "Protein goal hit" */
  title: string;
  /** e.g. "142 of 140 g today" */
  detail: string;
  /** Goals closed today including this one, for the dot row. */
  closedToday?: number;
  /** Daily goals in total (dot count). */
  totalToday?: number;
  /** Graffiti tag stamped on the corner; defaults per kind. */
  tag?: string;
}

const ICONS: Record<DailyAchievementKind, IoniconName> = {
  calories: 'restaurant',
  burn: 'flame',
  protein: 'nutrition',
  water: 'water',
  steps: 'footsteps',
  sleep: 'moon',
  workout: 'barbell',
  streak: 'flash',
  all: 'trophy',
};

const TAGS: Record<DailyAchievementKind, string> = {
  calories: 'ON POINT',
  burn: 'TORCHED',
  protein: 'SWOLE',
  water: 'SPLASH',
  steps: '10K!',
  sleep: 'RESTED',
  workout: 'BEAST',
  streak: 'ON FIRE',
  all: 'PERFECT',
};

const SHOW_MS = 4600;
const SPLAT_W = 64;
const SPLAT_H = 74;

/** Deterministic pseudo-random so each kind keeps the same splat shape. */
function seeded(seed: number) {
  let t = seed;
  return () => {
    t = (t * 9301 + 49297) % 233280;
    return t / 233280;
  };
}

/** Spray-paint splat: a lumpy blob, a few drips and overspray specks. */
function splatShape(seed: number) {
  const rand = seeded(seed);
  const cx = SPLAT_W / 2;
  const cy = 30;
  const n = 14;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const r = 22 * (0.8 + rand() * 0.32);
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  // Smooth closed curve through the midpoints.
  const mid = (i: number) => {
    const [x1, y1] = pts[i % n];
    const [x2, y2] = pts[(i + 1) % n];
    return [(x1 + x2) / 2, (y1 + y2) / 2];
  };
  const [sx, sy] = mid(0);
  let d = `M ${sx.toFixed(1)} ${sy.toFixed(1)}`;
  for (let i = 1; i <= n; i++) {
    const [px, py] = pts[i % n];
    const [mx, my] = mid(i);
    d += ` Q ${px.toFixed(1)} ${py.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  d += ' Z';
  const drips = [
    { x: cx - 9 + rand() * 4, len: 12 + rand() * 10, w: 4.5 },
    { x: cx + 6 + rand() * 6, len: 8 + rand() * 8, w: 3.5 },
  ];
  const specks = Array.from({ length: 7 }, () => {
    const a = rand() * Math.PI * 2;
    const r = 26 + rand() * 6;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.9, r: 1 + rand() * 1.8 };
  });
  return { d, drips, specks, cy };
}

const SEEDS: Record<DailyAchievementKind, number> = {
  calories: 11, burn: 17, protein: 23, water: 37, steps: 41, sleep: 53, workout: 67, streak: 79, all: 97,
};

/**
 * Small celebratory toast for a daily goal. Drops in from the top, fills an
 * orange ring, pops the icon, buzzes once, then hides itself. Tap to open,
 * swipe up to dismiss early. Mount once near the root of a screen.
 */
export function DailyAchievementToast({
  achievement,
  onPress,
  onHide,
}: {
  achievement: DailyAchievement | null;
  onPress?: (a: DailyAchievement) => void;
  onHide: () => void;
}) {
  const C = useSheetColors();
  const { isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  // Lands in the upper third of the screen; starts fully above it.
  const landTop = Math.max(insets.top + 40, Math.round(screenH * 0.28));
  const offscreen = -(landTop + 220);

  // Keep the last achievement on screen while it animates out.
  const [shown, setShown] = useState<DailyAchievement | null>(achievement);
  const y = useRef(new Animated.Value(-1000)).current;
  const wobble = useRef(new Animated.Value(0)).current;
  const spray = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onHideRef = useRef(onHide);
  onHideRef.current = onHide;

  const hide = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    Animated.timing(y, {
      toValue: offscreen,
      duration: 220,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setShown(null);
        onHideRef.current();
      }
    });
  };

  useEffect(() => {
    if (!achievement) return;
    setShown(achievement);
    posthog.capture('daily_achievement_shown', {
      kind: achievement.kind,
      closed_today: achievement.closedToday ?? null,
    });
    y.setValue(offscreen);
    wobble.setValue(0);
    spray.setValue(0);
    pop.setValue(0);
    stamp.setValue(0);

    // Card drops in, paint sprays on, icon pops, then the tag slams onto the corner.
    // Falls under gravity, bounces on landing, and wobbles like a slapped sticker.
    Animated.timing(y, { toValue: 0, duration: 520, easing: Easing.bounce, useNativeDriver: true }).start();
    Animated.sequence([
      Animated.delay(300),
      Animated.spring(wobble, { toValue: 1, damping: 5, stiffness: 160, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.delay(540),
      Animated.spring(spray, { toValue: 1, damping: 9, stiffness: 220, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.delay(800),
      Animated.spring(pop, { toValue: 1, damping: 8, stiffness: 260, useNativeDriver: true }),
    ]).start();
    Animated.sequence([
      Animated.delay(1080),
      Animated.spring(stamp, { toValue: 1, damping: 11, stiffness: 320, useNativeDriver: true }),
    ]).start();

    // Vibration (ms): landing and bounces, fizzing spray, icon pop, tag slam.
    const at = (ms: number, fn: () => void) => setTimeout(fn, ms);
    const timers = [
      at(190, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)), // lands
      at(380, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)), // bounce
      at(470, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)), // settle
      ...[560, 610, 660, 710, 760].map((ms) => at(ms, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft))),
      at(810, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
      at(1100, () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
      at(1200, () => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
    ];
    hideTimer.current = setTimeout(hide, SHOW_MS);
    return () => {
      timers.forEach(clearTimeout);
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [achievement?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Swipe up to dismiss; the card follows the finger upward only.
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_, g) => y.setValue(Math.min(0, g.dy)),
      onPanResponderRelease: (_, g) => {
        if (g.dy < -24 || g.vy < -0.5) hide();
        else Animated.spring(y, { toValue: 0, damping: 16, stiffness: 220, useNativeDriver: true }).start();
      },
    }),
  ).current;

  if (!shown) return null;

  const splat = splatShape(SEEDS[shown.kind]);
  const tag = shown.tag ?? TAGS[shown.kind];
  const ink = isDark ? '#FFFFFF' : '#000000';
  const total = shown.totalToday ?? 0;
  const closed = Math.min(shown.closedToday ?? 0, total);

  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.View
        {...pan.panHandlers}
        style={[
          styles.wrap,
          // A slight sticker tilt.
          {
            top: landTop,
            transform: [
              { translateY: y },
              { rotate: wobble.interpolate({ inputRange: [0, 1], outputRange: ['6deg', '-1.2deg'] }) },
            ],
          },
        ]}
      >
        <Pressable
          onPress={() => {
            posthog.capture('daily_achievement_tapped', { kind: shown.kind });
            onPress?.(shown);
            hide();
          }}
          accessibilityRole="alert"
          accessibilityLabel={`${shown.title}. ${shown.detail}`}
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: C.bg,
              borderColor: ink,
              shadowOpacity: isDark ? 0.5 : 0.14,
            },
            pressed && styles.pressed,
          ]}
        >
          {/* Spray-paint splat with drips; the icon pops on top */}
          <View style={styles.splat}>
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                {
                  opacity: spray.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 1] }),
                  transform: [{ scale: spray.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }) }],
                },
              ]}
            >
              <Svg width={SPLAT_W} height={SPLAT_H}>
                <Path d={splat.d} fill={C.accent} />
                {splat.drips.map((dp, k) => (
                  <G key={k}>
                    <Rect x={dp.x - dp.w / 2} y={splat.cy + 14} width={dp.w} height={dp.len} fill={C.accent} />
                    <Circle cx={dp.x} cy={splat.cy + 14 + dp.len} r={dp.w * 0.72} fill={C.accent} />
                  </G>
                ))}
                {splat.specks.map((sp, k) => (
                  <Circle key={k} cx={sp.x} cy={sp.y} r={sp.r} fill={C.accent} opacity={0.85} />
                ))}
              </Svg>
            </Animated.View>
            <Animated.View
              style={[
                styles.icon,
                { top: splat.cy - 15 },
                {
                  transform: [
                    { scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) },
                    { rotate: pop.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '-6deg'] }) },
                  ],
                  opacity: pop.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
                },
              ]}
            >
              <Ionicons name={ICONS[shown.kind]} size={26} color="#FFFFFF" />
            </Animated.View>
          </View>

          <View style={styles.copy}>
            <Text style={[styles.title, { color: C.label }]} numberOfLines={1}>{shown.title}</Text>
            <Text style={[styles.detail, { color: C.secondary }]} numberOfLines={1}>{shown.detail}</Text>
          </View>

          {total > 0 && (
            <View style={styles.tally} accessibilityLabel={`${closed} of ${total} goals today`}>
              <View style={styles.dots}>
                {Array.from({ length: total }, (_, i) => (
                  <View key={i} style={[styles.dot, { backgroundColor: i < closed ? C.accent : C.track }]} />
                ))}
              </View>
              <Text style={[styles.tallyText, { color: C.secondary }]}>
                {closed}/{total}
              </Text>
            </View>
          )}

          {/* Overspray in the corner */}
          <View pointerEvents="none" style={styles.overspray}>
            <Svg width={40} height={22}>
              <Circle cx={6} cy={14} r={2.2} fill={C.accent} />
              <Circle cx={14} cy={18} r={1.3} fill={C.accent} />
              <Circle cx={22} cy={12} r={1} fill={C.accent} />
              <Circle cx={30} cy={17} r={1.8} fill={C.accent} />
              <Circle cx={36} cy={9} r={1.1} fill={C.accent} />
            </Svg>
          </View>
        </Pressable>

        {/* The tag, stamped over the top edge */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.tagWrap,
            {
              opacity: stamp.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 1] }),
              transform: [
                { rotate: '-8deg' },
                { skewX: '-10deg' },
                { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) },
              ],
            },
          ]}
        >
          <Text style={[styles.tag, { color: C.accent, textShadowColor: ink }]}>{tag}</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { zIndex: 1000, elevation: 1000 },
  wrap: { position: 'absolute', left: 12, right: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 10,
    paddingBottom: 6,
    paddingLeft: 8,
    paddingRight: 16,
    borderRadius: 22,
    borderWidth: 2.5,
    shadowColor: '#000',
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  pressed: { transform: [{ scale: 0.98 }] },
  splat: { width: SPLAT_W, height: SPLAT_H, marginBottom: -12 },
  icon: { position: 'absolute', left: SPLAT_W / 2 - 15, width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
  overspray: { position: 'absolute', right: 10, bottom: 4, opacity: 0.6 },
  tagWrap: { position: 'absolute', right: 18, top: -18 },
  tag: {
    fontFamily: 'ArchivoBlack_400Regular',
    fontSize: 22,
    letterSpacing: 0.5,
    textShadowOffset: { width: 2.5, height: 2.5 },
    textShadowRadius: 0.1,
  },
  copy: { flex: 1, gap: 1, paddingBottom: 6 },
  title: { fontSize: 17, fontWeight: '800', letterSpacing: -0.4 },
  detail: { fontSize: 14 },
  tally: { alignItems: 'flex-end', gap: 4, paddingBottom: 6 },
  dots: { flexDirection: 'row', gap: 3 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  tallyText: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
