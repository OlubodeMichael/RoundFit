import { useEffect, useRef, useState } from 'react';
import { posthog } from '@/lib/posthog';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';

import { BadgeArt } from '@/components/badges/BadgeArt';
import { modalGlassColors } from '@/components/ui/modal-glass-theme';
import { SheetButton, sheetColors } from '@/components/ui/sheet-kit';
import { BADGE_CATEGORY_LABELS } from '@/constants/badges';
import { useTheme } from '@/hooks/use-theme';
import type { UserBadge } from '@/hooks/use-badges';
import { useRegisterOverlay } from '@/utils/overlay-registry';

const REVIEW_ART_SIZE = 200;
const BADGE_EASE_IN_MS = 680;
const BADGE_EASE_OFFSET_Y = 32;

interface BadgeReviewModalProps {
  badge: UserBadge | null;
  visible: boolean;
  onClose: () => void;
  /** Unlock celebration — shows "Badge unlocked" instead of generic earned copy. */
  celebration?: boolean;
}

function formatEarnedDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
}

export function BadgeReviewModal({
  badge,
  visible,
  onClose,
  celebration = false,
}: BadgeReviewModalProps) {
  const { isDark } = useTheme();
  const colors = modalGlassColors(isDark);
  const C = sheetColors(isDark);
  const backdropOp = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const badgeProgress = useRef(new Animated.Value(0)).current;

  // Keep the native Modal (and its BlurView) mounted until the close animation
  // finishes. Tearing a `UIVisualEffectView` down in the same frame that
  // `visible` flips to false leaves a frozen blurred snapshot over the whole app
  // on iOS (cleared only by the next touch), so we defer the unmount.
  const [mounted, setMounted] = useState(visible);
  useRegisterOverlay(mounted);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      if (badge) {
        posthog.capture('badge_viewed', {
          badge_id: badge.id,
          earned: badge.earned,
          level: badge.times_earned,
          celebration,
          has_progress: badge.progress != null,
        });
      }
      badgeProgress.setValue(0);

      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      const midHaptic = setTimeout(
        () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
        Math.round(BADGE_EASE_IN_MS * 0.45),
      );
      const endHaptic = setTimeout(
        () => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
        BADGE_EASE_IN_MS,
      );

      Animated.parallel([
        Animated.timing(backdropOp, {
          toValue: 1,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(badgeProgress, {
          toValue: 1,
          duration: BADGE_EASE_IN_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();

      return () => {
        clearTimeout(midHaptic);
        clearTimeout(endHaptic);
      };
    }

    badgeProgress.setValue(0);

    Animated.parallel([
        Animated.timing(backdropOp, {
          toValue: 0,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 0.94,
          duration: 140,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        // Only unmount when the close animation ran to completion. A reopen
        // interrupts it (finished === false), so we keep the Modal mounted.
        if (finished) setMounted(false);
      });
  }, [visible, badge?.id, backdropOp, badgeProgress, opacity, scale]);

  // Slow, endless spin for the light rays behind an earned badge.
  const spin = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!visible || !badge?.earned) return;
    spin.setValue(0);
    const rays = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 24000, easing: Easing.linear, useNativeDriver: true }),
    );
    const breathe = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    rays.start();
    breathe.start();
    return () => { rays.stop(); breathe.stop(); };
  }, [visible, badge?.earned, spin, glow]);

  if (!badge) return null;

  const barGrow = badgeProgress;
  const tint = CATEGORY_TINT[badge.category];
  const level = Math.max(badge.earned ? 1 : 0, badge.times_earned);
  const progress = badge.progress;
  const oneShot = progress?.target === 1;
  const complete = oneShot && badge.earned;
  const ratio = progress ? Math.min(1, progress.current / Math.max(1, progress.target)) : 0;
  const earnedDate = badge.earned ? formatEarnedDate(badge.earned_at) : null;
  // Bouncy drop with a little wiggle as it lands.
  const badgeScale = badgeProgress.interpolate({ inputRange: [0, 0.55, 0.78, 1], outputRange: [0.3, 1.14, 0.95, 1] });
  const badgeRotate = badgeProgress.interpolate({
    inputRange: [0, 0.55, 0.78, 1],
    outputRange: ['-14deg', '7deg', '-3deg', '0deg'],
  });
  const badgeOpacity = badgeProgress.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] });
  const badgeTranslateY = badgeProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [BADGE_EASE_OFFSET_Y, 0],
  });
  const raysRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const glowScale = glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.06] });

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={s.overlay}>
        <TouchableWithoutFeedback onPress={onClose}>
          <Animated.View
            style={[s.backdrop, { backgroundColor: colors.backdrop, opacity: backdropOp }]}
          />
        </TouchableWithoutFeedback>

        <Animated.View style={[s.cardOuter, { opacity, transform: [{ scale }] }]}>
          <View style={[s.card, { backgroundColor: C.bg }]}>
            {/* ── Hero ─────────────────────────────────────────────── */}
            <View style={[s.hero, { backgroundColor: badge.earned ? tint : C.track }]}>
              {badge.earned && (
                <>
                  <Animated.View style={[s.raysWrap, { transform: [{ rotate: raysRotate }] }]} pointerEvents="none">
                    <Rays color="#FFFFFF" />
                  </Animated.View>
                  <Animated.View style={[s.glowWrap, { transform: [{ scale: glowScale }] }]} pointerEvents="none">
                    <Glow color="#FFFFFF" />
                  </Animated.View>
                  {celebration && visible ? <Confetti /> : null}
                </>
              )}

              <Animated.View
                style={{
                  opacity: badgeOpacity,
                  transform: [{ translateY: badgeTranslateY }, { scale: badgeScale }, { rotate: badgeRotate }],
                }}
              >
                <BadgeArt
                  badgeId={badge.id}
                  icon={badge.icon}
                  earned={badge.earned}
                  size={REVIEW_ART_SIZE}
                  imageFillRatio={1}
                />
              </Animated.View>

              {badge.earned ? (
                <View style={s.unlockPill}>
                  {celebration && <Ionicons name="sparkles" size={14} color={tint} />}
                  <Text style={[s.unlockText, { color: tint }]}>
                    {celebration
                      ? level > 1 ? `Level ${level} unlocked!` : 'New badge!'
                      : `Level ${level}`}
                  </Text>
                </View>
              ) : (
                <View style={[s.unlockPill, { backgroundColor: C.raised }]}>
                  <Ionicons name="lock-closed" size={13} color={C.secondary} />
                  <Text style={[s.unlockText, { color: C.secondary }]}>Locked</Text>
                </View>
              )}

              <Pressable
                onPress={onClose}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={[s.closeBtn, { backgroundColor: badge.earned ? 'rgba(255,255,255,0.25)' : C.raised }]}
              >
                <Ionicons name="close" size={18} color={badge.earned ? '#FFFFFF' : C.label} />
              </Pressable>
            </View>

            {/* ── Copy ─────────────────────────────────────────────── */}
            <View style={s.body}>
              <Text style={[s.kicker, { color: badge.earned ? tint : C.secondary }]}>
                {BADGE_CATEGORY_LABELS[badge.category]}
              </Text>
              <Text style={[s.name, { color: C.label }]}>{badge.name}</Text>
              <Text style={[s.description, { color: C.secondary }]}>
                {badge.earned
                  ? earnedDate
                    ? `Earned ${earnedDate}${level > 1 ? ` · ${level} times` : ''}`
                    : badge.description
                  : badge.description}
              </Text>

              {/* ── Next level ─────────────────────────────────── */}
              {progress && (
                <View style={[s.progressCard, { backgroundColor: C.track }]}>
                  <View style={s.progressHead}>
                    <Text style={[s.progressTitle, { color: C.label }]} numberOfLines={2}>
                      {complete ? 'Completed' : goalText(badge.id, progress.target, badge.description)}
                    </Text>
                    {!oneShot && (
                      <Text style={[s.progressCount, { color: C.secondary }]}>
                        <Text style={{ color: C.label }}>{Math.min(progress.current, progress.target)}</Text>
                        /{progress.target}
                      </Text>
                    )}
                  </View>
                  <View style={[s.barTrack, { backgroundColor: C.hair }]}>
                    <Animated.View
                      style={[
                        s.barFill,
                        {
                          width: `${Math.max(4, ratio * 100)}%`,
                          backgroundColor: badge.earned || ratio > 0 ? tint : C.tertiary,
                          transform: [{ scaleX: barGrow }],
                        },
                      ]}
                    />
                  </View>
                  {!complete && (
                    <Text style={[s.progressHint, { color: C.secondary }]}>
                      {badge.earned ? `Next: level ${level + 1}` : 'Unlocks this badge'}
                    </Text>
                  )}
                </View>
              )}

              <View style={s.actions}>
                <SheetButton
                  label={celebration && badge.earned ? 'Continue' : 'Done'}
                  onPress={() => {
                    if (celebration) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    onClose();
                  }}
                />
                {badge.earned && (
                  <SheetButton
                    label="Share"
                    variant="secondary"
                    onPress={() => {
                      posthog.capture('badge_shared', { badge_id: badge.id, level });
                      void Share.share({
                        message: `I earned the ${badge.name} badge on RoundFit${level > 1 ? ` (level ${level})` : ''}.`,
                      });
                    }}
                  />
                )}
              </View>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ── Pieces ─────────────────────────────────────────────────────────────────

/** What to do for the next level, phrased as a goal. */
function goalText(id: string, target: number, fallback: string): string {
  if (id.startsWith('streak_')) return `Log ${target} days in a row`;
  if (id.startsWith('active_days_')) return `Log on ${target} different days`;
  if (id === 'perfect_week') return 'Log every day this week';
  if (id === 'workout_10') return `Complete ${target} workouts`;
  if (id === 'food_logs_50') return `Log ${target} meals`;
  if (id === 'good_sleep_streak_7') return `${target} nights of good sleep in a row`;
  if (id.startsWith('good_sleep_')) return `Get ${target} nights of good sleep`;
  return fallback;
}

/** One accent for every category, matching the rest of the app. */
const ACCENT = '#F97316';
const CATEGORY_TINT: Record<UserBadge['category'], string> = {
  starter: ACCENT,
  streak: ACCENT,
  consistency: ACCENT,
  milestone: ACCENT,
  sleep: ACCENT,
};

const CONFETTI_COLORS = ['#FFFFFF', '#FDE047', '#86EFAC', '#93C5FD', '#F9A8D4', '#FDBA74'];
const CONFETTI = Array.from({ length: 22 }, (_, i) => ({
  x: ((i * 37) % 100) / 100,
  delay: (i % 7) * 70,
  drift: ((i % 5) - 2) * 18,
  spin: (i % 2 ? 1 : -1) * (240 + (i % 4) * 90),
  w: i % 3 === 0 ? 6 : 9,
  h: i % 3 === 0 ? 14 : 9,
  color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

/** One burst of confetti falling through the hero. */
function Confetti() {
  const fall = useRef(CONFETTI.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.parallel(
      fall.map((v, i) =>
        Animated.timing(v, {
          toValue: 1,
          duration: 1500 + (i % 4) * 220,
          delay: 250 + CONFETTI[i].delay,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [fall]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {CONFETTI.map((c, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: `${c.x * 100}%`,
            top: -20,
            width: c.w,
            height: c.h,
            borderRadius: c.w === c.h ? c.w / 2 : 2,
            backgroundColor: c.color,
            opacity: fall[i].interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
            transform: [
              { translateY: fall[i].interpolate({ inputRange: [0, 1], outputRange: [0, 330] }) },
              { translateX: fall[i].interpolate({ inputRange: [0, 1], outputRange: [0, c.drift] }) },
              { rotate: fall[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${c.spin}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

const RAYS_SIZE = 520;
const RAY_COUNT = 14;

/** Thin wedges radiating from the centre; rotated slowly behind the art. */
function Rays({ color }: { color: string }) {
  const c = RAYS_SIZE / 2;
  const half = (Math.PI / RAY_COUNT) * 0.42;
  const paths = Array.from({ length: RAY_COUNT }, (_, i) => {
    const a = (i / RAY_COUNT) * Math.PI * 2;
    const x1 = c + Math.cos(a - half) * c;
    const y1 = c + Math.sin(a - half) * c;
    const x2 = c + Math.cos(a + half) * c;
    const y2 = c + Math.sin(a + half) * c;
    return `M${c},${c} L${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)} Z`;
  });
  return (
    <Svg width={RAYS_SIZE} height={RAYS_SIZE}>
      <Defs>
        <RadialGradient id="rayFade" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={0.28} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {paths.map((d, i) => <Path key={i} d={d} fill="url(#rayFade)" />)}
    </Svg>
  );
}

const GLOW_SIZE = 300;

function Glow({ color }: { color: string }) {
  return (
    <Svg width={GLOW_SIZE} height={GLOW_SIZE}>
      <Defs>
        <RadialGradient id="badgeGlow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={color} stopOpacity={0.45} />
          <Stop offset="0.55" stopColor={color} stopOpacity={0.14} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx={GLOW_SIZE / 2} cy={GLOW_SIZE / 2} r={GLOW_SIZE / 2} fill="url(#badgeGlow)" />
    </Svg>
  );
}


const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  backdrop: { ...StyleSheet.absoluteFillObject },
  cardOuter: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.3,
    shadowRadius: 36,
    elevation: 18,
  },
  card: { borderRadius: 32, overflow: 'hidden' },

  hero: {
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  raysWrap: { position: 'absolute', width: RAYS_SIZE, height: RAYS_SIZE },
  glowWrap: { position: 'absolute', width: GLOW_SIZE, height: GLOW_SIZE },
  unlockPill: {
    backgroundColor: '#FFFFFF',
    position: 'absolute',
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 14,
    borderRadius: 15,
  },
  unlockText: { fontSize: 15, fontWeight: '800' },
  closeBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },

  body: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 20, alignItems: 'center' },
  kicker: { fontSize: 13, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  name: { fontSize: 30, fontWeight: '900', letterSpacing: -0.8, textAlign: 'center', marginTop: 4 },
  description: { fontSize: 16, lineHeight: 22, textAlign: 'center', marginTop: 4, paddingHorizontal: 8 },

  progressCard: { alignSelf: 'stretch', borderRadius: 20, padding: 16, marginTop: 18, gap: 10 },
  progressHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  progressTitle: { flex: 1, fontSize: 16, fontWeight: '700', letterSpacing: -0.3 },
  progressCount: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  barTrack: { height: 14, borderRadius: 7, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 7, transformOrigin: 'left' },
  progressHint: { fontSize: 13, fontWeight: '500' },

  actions: { alignSelf: 'stretch', marginTop: 18, gap: 2 },
});
