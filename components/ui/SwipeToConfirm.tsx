import * as Haptics from 'expo-haptics';
import { ChevronsRight } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  PanResponder,
  StyleSheet,
  View,
} from 'react-native';

const HEIGHT = 56;
const PAD = 4;
const THUMB = HEIGHT - PAD * 2;
/** How far (0..1 of the track) the thumb must travel before release confirms. */
const CONFIRM_AT = 0.55;

export interface SwipeToConfirmProps {
  label: string;
  onConfirm: () => void;
  /** Shows a spinner in the thumb and locks the control. */
  busy?: boolean;
  disabled?: boolean;
  /** Thumb + fill color. */
  color: string;
  /** Empty track color. */
  trackColor: string;
  /** Label color on the empty track. */
  textColor: string;
  /** Icon inside the thumb (defaults to a double chevron). */
  icon?: ReactNode;
}

/**
 * Slide-to-confirm for destructive actions. A deliberate drag replaces "type
 * DELETE": hard to trigger by accident, no keyboard. VoiceOver users confirm
 * with a double-tap (the `activate` accessibility action).
 */
export function SwipeToConfirm({
  label,
  onConfirm,
  busy = false,
  disabled = false,
  color,
  trackColor,
  textColor,
  icon,
}: SwipeToConfirmProps) {
  const x = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  const maxX = Math.max(width - THUMB - PAD * 2, 1);

  // Refs so the PanResponder (created once) always sees current values.
  const maxRef = useRef(maxX);
  maxRef.current = maxX;
  const lockedRef = useRef(disabled || busy);
  lockedRef.current = disabled || busy;
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  const springBack = () =>
    Animated.spring(x, { toValue: 0, friction: 6, tension: 80, useNativeDriver: false }).start();

  const confirm = () => {
    Animated.timing(x, {
      toValue: maxRef.current,
      duration: 140,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onConfirmRef.current();
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !lockedRef.current,
        onMoveShouldSetPanResponder: (_, g) => !lockedRef.current && Math.abs(g.dx) > 3,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        },
        onPanResponderMove: (_, g) => {
          x.setValue(Math.min(Math.max(g.dx, 0), maxRef.current));
        },
        onPanResponderRelease: (_, g) => {
          if (g.dx >= maxRef.current * CONFIRM_AT) confirm();
          else springBack();
        },
        onPanResponderTerminate: springBack,
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // A failed action (busy goes false again) returns the thumb to the start.
  useEffect(() => {
    if (!busy) springBack();
  }, [busy]); // eslint-disable-line react-hooks/exhaustive-deps

  const fillWidth = Animated.add(x, THUMB + PAD * 2);
  const labelOpacity = x.interpolate({
    inputRange: [0, maxX * 0.4],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <View
      style={[s.track, { backgroundColor: trackColor, opacity: disabled ? 0.5 : 1 }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Swipe right, or double tap, to confirm"
      accessibilityState={{ disabled: disabled || busy, busy }}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'activate' && !lockedRef.current) confirm();
      }}
    >
      <Animated.View style={[s.fill, { width: fillWidth, backgroundColor: color }]} />

      <Animated.Text
        style={[s.label, { color: textColor, opacity: labelOpacity }]}
        numberOfLines={1}
      >
        {label}
      </Animated.Text>

      <Animated.View
        {...pan.panHandlers}
        style={[s.thumb, { backgroundColor: color, transform: [{ translateX: x }] }]}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        {busy ? (
          <ActivityIndicator color="#FFF" />
        ) : (
          icon ?? <ChevronsRight size={22} color="#FFF" strokeWidth={2.6} />
        )}
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  track: {
    height: HEIGHT,
    borderRadius: HEIGHT / 2,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: HEIGHT / 2,
    opacity: 0.9,
  },
  label: {
    position: 'absolute',
    left: THUMB + PAD * 2,
    right: PAD * 2,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  thumb: {
    position: 'absolute',
    left: PAD,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
});
