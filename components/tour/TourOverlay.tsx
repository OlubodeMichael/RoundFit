import { useEffect, useRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Mask, Rect } from 'react-native-svg';

import { useTour } from '@/context/tour-context';
import { useReduceMotion } from '@/hooks/use-reduce-motion';
import { HOME_TOUR, PAGE_HINTS, isPageHint } from '@/lib/tour/hints';
import { usePalette } from '@/lib/log-theme';

import { MascotTooltip } from './MascotTooltip';
import { WelcomeIntro } from './WelcomeIntro';

const AnimatedRect = Animated.createAnimatedComponent(Rect);

const PAD = 8;          // space between the target and the edge of the cut-out
const RADIUS = 18;
const GAP = 14;         // between the cut-out and the tooltip
const TOOLTIP_ROOM = 190;
const DIM = 'rgba(0,0,0,0.66)';
const MOVE_MS = 340;

/**
 * The app tour's spotlight, drawn above the tab screens and the tab bar.
 *
 * A dim layer with a rounded cut-out around the part being explained, and the
 * mascot's card beside it. The cut-out glides from one part to the next. The
 * whole screen is blocked while it is up: the user reads, then taps Next.
 */
export function TourOverlay() {
  const tour = useTour();
  const active = tour?.active ?? null;
  const { width: W, height: H } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const P = usePalette();

  const rect = active?.rect ?? null;
  const hole = rect
    ? {
        x: Math.max(rect.x - PAD, 4),
        y: rect.y - PAD,
        w: Math.min(rect.width + PAD * 2, W - 8),
        h: rect.height + PAD * 2,
      }
    : null;

  // Animated cut-out geometry.
  const hx = useSharedValue(hole?.x ?? 0);
  const hy = useSharedValue(hole?.y ?? 0);
  const hw = useSharedValue(hole?.w ?? 0);
  const hh = useSharedValue(hole?.h ?? 0);
  const hasHole = !!hole;
  const moving = tour?.moving ?? false;
  // The first cut-out appears in place; later ones glide from the previous.
  const hadHole = useRef(false);
  useEffect(() => {
    if (!hole) {
      hadHole.current = false;
      return;
    }
    const jump = reduceMotion || !hadHole.current;
    hadHole.current = true;
    const to = (v: typeof hx, n: number) => {
      v.value = jump ? n : withTiming(n, { duration: MOVE_MS, easing: Easing.out(Easing.cubic) });
    };
    if (moving) {
      // Close the cut-out to a point while Home scrolls underneath it.
      to(hx, hole.x + hole.w / 2);
      to(hy, hole.y + hole.h / 2);
      to(hw, 0);
      to(hh, 0);
      return;
    }
    to(hx, hole.x);
    to(hy, hole.y);
    to(hw, hole.w);
    to(hh, hole.h);
  }, [hasHole, moving, hole?.x, hole?.y, hole?.w, hole?.h, reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  const holeProps = useAnimatedProps(() => {
    const r = Math.min(RADIUS, hh.value / 2, hw.value / 2);
    return { x: hx.value, y: hy.value, width: hw.value, height: hh.value, rx: r, ry: r };
  });

  const ringStyle = useAnimatedStyle(() => ({
    left: hx.value,
    top: hy.value,
    width: hw.value,
    height: hh.value,
    borderRadius: Math.min(RADIUS, hh.value / 2, hw.value / 2),
  }));

  // Soft pulse on the ring so the eye finds the cut-out.
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!hasHole || reduceMotion) {
      cancelAnimation(pulse);
      pulse.value = 0;
      return;
    }
    pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(pulse);
  }, [hasHole, reduceMotion, pulse]);
  const pulseStyle = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * pulse.value }));

  if (!tour || !active) return null;

  // ── Welcome: centred card, nothing spotlit ──────────────────────────────
  if (!hole) {
    return (
      <Animated.View
        entering={FadeIn.duration(260)}
        exiting={FadeOut.duration(180)}
        style={[StyleSheet.absoluteFill, s.center, { backgroundColor: DIM }]}
      >
        <View style={s.welcomeWrap}>
          <WelcomeIntro onStart={tour.startTour} onSkip={tour.skipTour} />
        </View>
      </Animated.View>
    );
  }

  // ── What the card says ──────────────────────────────────────────────────
  let card: ReactNode = null;
  if (active.id === 'home_tour') {
    const step = HOME_TOUR[active.step];
    const last = tour.tourPosition >= tour.tourLength;
    card = (
      <MascotTooltip
        title={step.title}
        body={step.body}
        mascot={step.mascot}
        counter={`${tour.tourPosition} of ${tour.tourLength}`}
        primaryLabel={last ? 'Done' : 'Next'}
        onPrimary={tour.next}
        secondaryLabel="Skip"
        onSecondary={tour.skipTour}
      />
    );
  } else if (isPageHint(active.id)) {
    const hint = PAGE_HINTS[active.id];
    card = (
      <MascotTooltip
        title={hint.title}
        body={hint.body}
        mascot={hint.mascot}
        primaryLabel="Got it"
        onPrimary={() => tour.gotIt(hint.id)}
        secondaryLabel="Skip tips"
        onSecondary={tour.skipAll}
      />
    );
  }

  // Card above the cut-out if there is room, else below, else over the bottom.
  const roomAbove = hole.y - insets.top;
  const roomBelow = H - insets.bottom - (hole.y + hole.h);
  const tooltipPos =
    roomBelow >= TOOLTIP_ROOM && (roomBelow >= roomAbove || roomAbove < TOOLTIP_ROOM)
      ? { top: hole.y + hole.h + GAP }
      : roomAbove >= TOOLTIP_ROOM
        ? { bottom: H - hole.y + GAP }
        : { bottom: insets.bottom + 16 };

  return (
    <Animated.View
      entering={FadeIn.duration(260)}
      exiting={FadeOut.duration(180)}
      style={StyleSheet.absoluteFill}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={W} height={H}>
          <Defs>
            <Mask id="tour-hole" x={0} y={0} width={W} height={H}>
              <Rect x={0} y={0} width={W} height={H} fill="#fff" />
              <AnimatedRect animatedProps={holeProps} fill="#000" />
            </Mask>
          </Defs>
          <Rect x={0} y={0} width={W} height={H} fill={DIM} mask="url(#tour-hole)" />
        </Svg>
        <Animated.View style={[s.ring, { borderColor: P.calories }, ringStyle, pulseStyle]} />
      </View>

      {/* Nothing underneath is tappable while the tour is up. */}
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => {}} />

      {!moving && (
        <Animated.View
          key={`${active.id}:${active.step}`}
          entering={FadeIn.duration(220).delay(reduceMotion ? 0 : 120)}
          exiting={FadeOut.duration(120)}
          style={[s.tooltip, tooltipPos]}
        >
          {card}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const s = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  welcomeWrap: {
    width: '100%',
    maxWidth: 400,
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  tooltip: {
    position: 'absolute',
    left: 16,
    right: 16,
  },
});
