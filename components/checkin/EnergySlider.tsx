import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, Text, View } from 'react-native';

/**
 * Stepped energy slider: a big value with a bolt above a pill track. Drag (or
 * tap) the white knob; it snaps to each step, the fill follows it, and every
 * step gives a haptic tick.
 */

const TRACK_H = 60;
const PAD = 6;
const KNOB = TRACK_H - PAD * 2;

// Soft, critically damped settle (no overshoot). Everything runs on the
// native driver so dragging stays smooth even while JS is busy.
const SETTLE = { stiffness: 220, damping: 28, mass: 1, useNativeDriver: true } as const;

export interface EnergySliderOption<T extends string | number> {
  value: T;
  /** Big text above the track (e.g. "7"). */
  label: string;
  /** Small word under it (e.g. "Good"). */
  caption?: string;
}

interface Props<T extends string | number> {
  options: EnergySliderOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  accent: string;
  /** Unselected track / muted colours from the sheet. */
  track: string;
  muted: string;
  dot: string;
}

export function EnergySlider<T extends string | number>({
  options,
  value,
  onChange,
  accent,
  track,
  muted,
  dot,
}: Props<T>) {
  const [width, setWidth] = useState(0);
  const n = options.length;
  const index = value === null ? -1 : options.findIndex((o) => o.value === value);

  const travel = Math.max(width - PAD * 2 - KNOB, 0);
  const stepX = (i: number) => (n > 1 ? (i / (n - 1)) * travel : 0);

  // Knob offset from the left of the travel range.
  const x = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(value === null ? 0 : 1)).current;
  const fillOn = useRef(new Animated.Value(value === null ? 0 : 1)).current;
  const lastIdx = useRef(index);
  const widthRef = useRef(0);
  const dragging = useRef(false);
  widthRef.current = width;

  // Keep the knob on the selected step when not dragging (and after layout).
  useEffect(() => {
    if (dragging.current || !width) return;
    Animated.spring(x, { toValue: index < 0 ? 0 : stepX(index), ...SETTLE }).start();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, width]);

  // Value text eases in gently on every change; fill fades in on first pick.
  useEffect(() => {
    if (index < 0) return;
    pop.setValue(0);
    Animated.timing(pop, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
    Animated.timing(fillOn, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
  }, [index, pop, fillOn]);

  const select = (i: number) => {
    if (i === lastIdx.current) return;
    lastIdx.current = i;
    void Haptics.selectionAsync();
    onChange(options[i].value);
  };

  const fromTouch = (locationX: number) => {
    const t = Math.max(widthRef.current - PAD * 2 - KNOB, 0);
    const raw = Math.min(Math.max(locationX - PAD - KNOB / 2, 0), t);
    const i = n > 1 && t > 0 ? Math.round((raw / t) * (n - 1)) : 0;
    return { raw, i };
  };

  const startX = useRef(0);
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        dragging.current = true;
        const { raw, i } = fromTouch(e.nativeEvent.locationX);
        startX.current = raw;
        x.stopAnimation();
        Animated.timing(x, {
          toValue: raw,
          duration: 180,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
        select(i);
      },
      onPanResponderMove: (_e, g) => {
        const t = Math.max(widthRef.current - PAD * 2 - KNOB, 0);
        const raw = Math.min(Math.max(startX.current + g.dx, 0), t);
        x.setValue(raw);
        const i = n > 1 && t > 0 ? Math.round((raw / t) * (n - 1)) : 0;
        select(i);
      },
      onPanResponderRelease: () => {
        dragging.current = false;
        const t = Math.max(widthRef.current - PAD * 2 - KNOB, 0);
        const i = Math.max(lastIdx.current, 0);
        Animated.spring(x, { toValue: n > 1 ? (i / (n - 1)) * t : 0, ...SETTLE }).start();
      },
      onPanResponderTerminate: () => {
        dragging.current = false;
      },
    }),
  ).current;

  const selected = index >= 0 ? options[index] : null;
  // The fill is a full-length bar slid left behind a clip, so it follows the
  // knob with a transform (native) instead of animating width (JS).
  const fillShift = Animated.subtract(x, travel);
  const popScale = pop.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] });

  return (
    <View>
      {/* Big value + bolt */}
      <View style={s.valueRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {selected ? (
          <Animated.View style={[s.valueInner, { opacity: pop, transform: [{ scale: popScale }] }]}>
            <Text style={[s.value, { color: accent }]}>{selected.label}</Text>
            <Ionicons name="flash" size={34} color={accent} style={{ opacity: 0.85 }} />
            {selected.caption ? (
              <Text style={[s.caption, { color: muted }]}>{selected.caption}</Text>
            ) : null}
          </Animated.View>
        ) : (
          <View style={s.valueInner}>
            <Ionicons name="flash-outline" size={34} color={muted} />
          </View>
        )}
      </View>

      {/* Track */}
      <View
        style={[s.track, { backgroundColor: track }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Energy level"
        accessibilityValue={{
          text: selected ? `${selected.label}${selected.caption ? `, ${selected.caption}` : ''}` : 'Not set',
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const cur = Math.max(lastIdx.current, 0);
          const next =
            e.nativeEvent.actionName === 'increment'
              ? Math.min(cur + (lastIdx.current < 0 ? 0 : 1), n - 1)
              : Math.max(cur - 1, 0);
          select(next);
        }}
        {...responder.panHandlers}
      >
        {width > 0 && (
          <>
            {/* Step dots */}
            {options.map((o, i) => (
              <View
                key={String(o.value)}
                pointerEvents="none"
                style={[s.dot, { backgroundColor: dot, left: PAD + stepX(i) + KNOB / 2 - 3 }]}
              />
            ))}

            {/* Fill (hidden until a value is picked) */}
            <Animated.View
              pointerEvents="none"
              style={[s.fillClip, { width: travel + KNOB, opacity: fillOn }]}
            >
              <Animated.View
                style={[s.fill, { width: travel + KNOB, transform: [{ translateX: fillShift }] }]}
              >
                <LinearGradient
                  colors={[`${accent}CC`, `${accent}8C`]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={StyleSheet.absoluteFill}
                />
              </Animated.View>
            </Animated.View>

            {/* Knob */}
            <Animated.View
              pointerEvents="none"
              style={[s.knob, { transform: [{ translateX: x }] }]}
            />
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  valueRow: { height: 76, alignItems: 'center', justifyContent: 'center' },
  valueInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  value: { fontSize: 52, fontWeight: '700', letterSpacing: -1.5, fontVariant: ['tabular-nums'] },
  caption: { fontSize: 17, fontWeight: '600', marginLeft: 4 },
  track: {
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    justifyContent: 'center',
    marginTop: 6,
  },
  dot: { position: 'absolute', width: 5, height: 5, borderRadius: 2.5, top: TRACK_H / 2 - 2.5 },
  fillClip: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    height: KNOB,
    borderRadius: KNOB / 2,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: KNOB,
    borderRadius: KNOB / 2,
    overflow: 'hidden',
  },
  knob: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
});
