import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { WeightEntry } from "@/context/weight-context";
import { usePalette } from "@/lib/log-theme";

type Unit = "lb" | "kg";
type Phase = "idle" | "saving" | "saved";

const KG_TO_LB = 2.20462;
const TICK_W = 9; // px per 0.1 (about 4 whole units visible, like the reference)
const SPAN: Record<Unit, number> = { lb: 40, kg: 20 };
const FALLBACK: Record<Unit, number> = { lb: 160, kg: 72 };
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NUM_H = 80; // line box of the rolling number
const SAVED_HOLD_MS = 1100;

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Saves the value (in `unit`). Resolve true on success; the sheet then shows "Saved" and closes itself. */
  onLog: (value: number, unit: Unit) => Promise<boolean>;
  unit: Unit;
  /** Newest first, as the weight context returns them. */
  entries: WeightEntry[];
  /** Where the user started (onboarding weight or first log). Used for the "down in N weeks" line after saving. */
  start?: WeightEntry | null;
  /** Used when there are no entries yet (the onboarding/profile weight), in kg. */
  fallbackKg?: number | null;
}

const toUnit = (kg: number, unit: Unit) => (unit === "lb" ? kg * KG_TO_LB : kg);

function sinceLabel(iso: string): string {
  const d = new Date(iso);
  const startOf = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((startOf(new Date()) - startOf(d)) / 86_400_000);
  if (days <= 0) return "since earlier today";
  if (days === 1) return "since yesterday";
  if (days < 7) return `since ${WEEKDAYS[d.getDay()]}`;
  if (days < 14) return "since last week";
  return `since ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
}

function spanLabel(iso: string): string {
  const days = Math.max(
    1,
    Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000),
  );
  if (days < 14) return `${days} ${days === 1 ? "day" : "days"}`;
  const weeks = Math.round(days / 7);
  return `${weeks} weeks`;
}

// ── Rolling number ────────────────────────────────────────────────────────

function RollingDigit({ digit, style }: { digit: number; style: TextStyle[] }) {
  const y = useRef(new Animated.Value(-digit * NUM_H)).current;
  useEffect(() => {
    Animated.spring(y, {
      toValue: -digit * NUM_H,
      damping: 20,
      stiffness: 240,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [digit, y]);
  return (
    <View style={{ height: NUM_H, overflow: "hidden" }}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        {Array.from({ length: 10 }, (_, n) => (
          <Text
            key={n}
            style={[...style, { height: NUM_H, lineHeight: NUM_H }]}
          >
            {n}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

/** Each digit rolls vertically to its new value, like an odometer. */
function RollingNumber({ text, style }: { text: string; style: TextStyle[] }) {
  const chars = text.split("");
  return (
    <View style={{ flexDirection: "row" }} accessible accessibilityLabel={text}>
      {chars.map((c, i) => {
        const key = chars.length - i; // keyed from the right so digits keep identity
        return /\d/.test(c) ? (
          <RollingDigit key={key} digit={Number(c)} style={style} />
        ) : (
          <Text
            key={key}
            style={[...style, { height: NUM_H, lineHeight: NUM_H }]}
          >
            {c}
          </Text>
        );
      })}
    </View>
  );
}

// ── Sheet ─────────────────────────────────────────────────────────────────

/**
 * Weigh-in half sheet: rolling number, a change pill, a ruler in a rounded
 * track, and a Save button that turns into a green "Saved" before closing.
 */
export function WeighInSheet({
  visible,
  onClose,
  onLog,
  unit,
  entries,
  start,
  fallbackKg,
}: Props) {
  const P = usePalette();
  const insets = useSafeAreaInsets();
  const C = P.isDark
    ? {
        bg: "#1C1C1E",
        track: "#2C2C2E",
        tickMinor: "rgba(235,235,245,0.22)",
        tickTall: "rgba(235,235,245,0.4)",
        needle: "#FFFFFF",
        label: "#FFFFFF",
        secondary: "rgba(235,235,245,0.6)",
        tick: "rgba(235,235,245,0.28)",
        tickMajor: "rgba(235,235,245,0.7)",
        btn: "#FFFFFF",
        btnText: "#000000",
      }
    : {
        bg: "#FFFFFF",
        track: "#F2F2F7",
        tickMinor: "#D1D1D6",
        tickTall: "#B4B4BA",
        needle: "#000000",
        label: "#000000",
        secondary: "rgba(60,60,67,0.6)",
        tick: "rgba(60,60,67,0.22)",
        tickMajor: "rgba(60,60,67,0.7)",
        btn: "#000000",
        btnText: "#FFFFFF",
      };
  const GREEN = P.isDark ? "#30D158" : "#248A3D";
  const UP = P.calories;

  const latest = entries[0] ?? null;
  const startValue = useMemo(() => {
    const kg = latest?.weight_kg ?? fallbackKg ?? null;
    return kg === null
      ? FALLBACK[unit]
      : Math.round(toUnit(kg, unit) * 10) / 10;
  }, [latest, fallbackKg, unit]);

  const minT = Math.max(0, Math.round((startValue - SPAN[unit]) * 10));
  const maxT = Math.round((startValue + SPAN[unit]) * 10);
  const ticks = useMemo(
    () => Array.from({ length: maxT - minT + 1 }, (_, i) => minT + i),
    [minT, maxT],
  );

  const [tenths, setTenths] = useState(Math.round(startValue * 10));
  const [rulerW, setRulerW] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [openCount, setOpenCount] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const lastTick = useRef(tenths);
  const userDragged = useRef(false); // ignore scroll events fired while the ruler lays out

  useEffect(() => {
    if (!visible) return;
    const t = Math.round(startValue * 10);
    setTenths(t);
    lastTick.current = t;
    userDragged.current = false;
    setPhase("idle");
    setOpenCount((n) => n + 1);
  }, [visible, startValue]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!userDragged.current || phase !== "idle") return;
    const idx = Math.round(e.nativeEvent.contentOffset.x / TICK_W);
    const t = Math.min(maxT, Math.max(minT, minT + idx));
    if (t !== lastTick.current) {
      lastTick.current = t;
      setTenths(t);
      void Haptics.impactAsync(
        t % 10 === 0
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      );
    }
  };

  const nudge = (dir: 1 | -1) => {
    userDragged.current = false;
    const t = Math.min(maxT, Math.max(minT, tenths + dir));
    setTenths(t);
    lastTick.current = t;
    scrollRef.current?.scrollTo({ x: (t - minT) * TICK_W, animated: true });
  };

  const value = tenths / 10;
  const valueText = value.toFixed(1);

  // Change pill: vs the last weigh-in while picking; total since start once saved.
  const pill = useMemo(() => {
    if (phase === "saved" && start) {
      const d = value - toUnit(start.weight_kg, unit);
      if (Math.abs(d) < 0.05)
        return { text: `Same as when you started`, tone: "flat" as const };
      return {
        text: `${Math.abs(d).toFixed(1)} ${unit} ${d < 0 ? "down" : "up"} in ${spanLabel(start.logged_at)}`,
        tone: d < 0 ? ("down" as const) : ("up" as const),
      };
    }
    if (!latest) return { text: "Your first weigh-in", tone: "flat" as const };
    const d = value - toUnit(latest.weight_kg, unit);
    if (Math.abs(d) < 0.05)
      return { text: "Same as last time", tone: "flat" as const };
    return {
      text: `${Math.abs(d).toFixed(1)} ${unit} ${sinceLabel(latest.logged_at)}`,
      tone: d < 0 ? ("down" as const) : ("up" as const),
    };
  }, [phase, start, latest, value, unit]);
  const pillColor =
    pill.tone === "down" ? GREEN : pill.tone === "up" ? UP : C.secondary;
  const pillBg =
    pill.tone === "flat" ? C.track : `${pillColor}${P.isDark ? "26" : "1A"}`;

  // Sheet slide.
  const [mounted, setMounted] = useState(visible);
  const slide = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.spring(slide, {
        toValue: 1,
        damping: 22,
        stiffness: 260,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(slide, {
        toValue: 0,
        duration: 200,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => finished && setMounted(false));
    }
  }, [visible, slide]);

  // Button morph: dark pill "Save weight" -> green "Saved".
  const done = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(done, {
      toValue: phase === "saved" ? 1 : 0,
      duration: phase === "saved" ? 260 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [phase, done]);
  const btnBg = done.interpolate({
    inputRange: [0, 1],
    outputRange: [C.btn, GREEN],
  });
  const saveY = done.interpolate({ inputRange: [0, 1], outputRange: [0, -18] });
  const savedY = done.interpolate({ inputRange: [0, 1], outputRange: [18, 0] });

  // Nothing to save until the ruler moves off the current weight.
  const unchanged = tenths === Math.round(startValue * 10);
  const idleDisabled = phase === "idle" && unchanged;

  const save = async () => {
    if (phase !== "idle" || unchanged) return;
    setPhase("saving");
    const ok = await onLog(value, unit);
    if (!ok) {
      setPhase("idle");
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPhase("saved");
    setTimeout(onClose, SAVED_HOLD_MS);
  };

  const numStyle: TextStyle[] = [s.number, { color: C.label }];

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={s.overlay}>
        <Animated.View
          style={[StyleSheet.absoluteFill, s.backdrop, { opacity: slide }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            accessibilityLabel="Close"
          />
        </Animated.View>

        <Animated.View
          style={[
            s.sheet,
            {
              backgroundColor: C.bg,
              marginBottom: Math.max(insets.bottom, 8),
              transform: [
                {
                  translateY: slide.interpolate({
                    inputRange: [0, 1],
                    outputRange: [480, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={[s.grabber, { backgroundColor: C.tick }]} />

          <Text style={[s.eyebrow, { color: C.secondary }]}>
            Today&apos;s weigh-in
          </Text>

          <View style={s.valueRow}>
            <RollingNumber text={valueText} style={numStyle} />
            <Text style={[s.unit, { color: C.secondary }]}>{unit}</Text>
          </View>

          <View style={[s.pill, { backgroundColor: pillBg }]}>
            {pill.tone !== "flat" ? (
              <Ionicons
                name={pill.tone === "down" ? "arrow-down" : "arrow-up"}
                size={13}
                color={pillColor}
              />
            ) : null}
            <Text style={[s.pillText, { color: pillColor }]}>{pill.text}</Text>
          </View>

          {/* Ruler in a rounded track */}
          <View
            style={[s.track, { backgroundColor: C.track }]}
            onLayout={(e) => setRulerW(e.nativeEvent.layout.width)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel="Weight"
            accessibilityValue={{
              text: `${valueText} ${unit === "lb" ? "pounds" : "kilograms"}`,
            }}
            accessibilityActions={[
              { name: "increment" },
              { name: "decrement" },
            ]}
            onAccessibilityAction={(e) =>
              nudge(e.nativeEvent.actionName === "increment" ? 1 : -1)
            }
          >
            {rulerW > 0 ? (
              <ScrollView
                key={openCount}
                ref={scrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentOffset={{
                  x: (Math.round(startValue * 10) - minT) * TICK_W,
                  y: 0,
                }}
                onScrollBeginDrag={() => {
                  userDragged.current = true;
                }}
                snapToInterval={TICK_W}
                decelerationRate="fast"
                scrollEventThrottle={16}
                onScroll={onScroll}
                scrollEnabled={phase === "idle"}
                contentContainerStyle={{
                  paddingHorizontal: rulerW / 2 - TICK_W / 2,
                }}
              >
                {ticks.map((t) => {
                  const major = t % 10 === 0;
                  const tall = t % 5 === 0;
                  return (
                    <View key={t} style={s.tickCell}>
                      <View style={s.tickBand}>
                        <View
                          style={{
                            width: 1.5,
                            height: tall ? 22 : 9,
                            borderRadius: 1,
                            backgroundColor: tall ? C.tickTall : C.tickMinor,
                          }}
                        />
                      </View>
                      {major ? (
                        <Text
                          style={[s.tickLabel, { color: C.tickTall }]}
                          numberOfLines={1}
                        >
                          {t / 10}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </ScrollView>
            ) : null}
            {/* Edge fades */}
            <LinearGradient
              pointerEvents="none"
              colors={[C.bg, `${C.bg}D9`, `${C.bg}00`]}
              locations={[0, 0.3, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[s.fade, { left: 0 }]}
            />
            <LinearGradient
              pointerEvents="none"
              colors={[`${C.bg}00`, `${C.bg}D9`, C.bg]}
              locations={[0, 0.7, 1]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[s.fade, { right: 0 }]}
            />
            {/* Needle: a solid rounded bar from the top edge past the ticks */}
            <View
              pointerEvents="none"
              style={[
                s.needle,
                { backgroundColor: C.needle, left: rulerW / 2 - 1.5 },
              ]}
            />
          </View>

          {/* Save -> Saved */}
          <Pressable
            onPress={() => void save()}
            disabled={phase !== "idle" || unchanged}
            accessibilityState={{ disabled: phase !== "idle" || unchanged }}
            accessibilityRole="button"
            accessibilityLabel={
              phase === "saved" ? "Saved" : `Save ${valueText} ${unit}`
            }
          >
            {({ pressed }) => (
              <Animated.View
                style={[
                  s.cta,
                  {
                    backgroundColor: idleDisabled ? C.track : btnBg,
                    transform: [
                      {
                        scale:
                          pressed && phase === "idle" && !unchanged ? 0.98 : 1,
                      },
                    ],
                  },
                ]}
              >
                <Animated.View
                  style={[
                    s.ctaLayer,
                    {
                      opacity: Animated.subtract(1, done),
                      transform: [{ translateY: saveY }],
                    },
                  ]}
                >
                  <Text
                    style={[
                      s.ctaText,
                      {
                        color: idleDisabled ? C.secondary : C.btnText,
                        opacity: phase === "saving" ? 0.6 : 1,
                      },
                    ]}
                  >
                    {phase === "saving" ? "Saving…" : "Save weight"}
                  </Text>
                </Animated.View>
                <Animated.View
                  style={[
                    s.ctaLayer,
                    { opacity: done, transform: [{ translateY: savedY }] },
                  ]}
                >
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  <Text style={[s.ctaText, { color: "#FFFFFF" }]}>Saved</Text>
                </Animated.View>
              </Animated.View>
            )}
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: {
    marginHorizontal: 8,
    borderRadius: 32,
    paddingHorizontal: 22,
    paddingBottom: 22,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
  },
  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    marginTop: 6,
  },
  eyebrow: { fontSize: 15, fontWeight: "500", marginTop: 18 },
  valueRow: { flexDirection: "row", alignItems: "flex-end", marginTop: 2 },
  number: {
    fontSize: 74,
    fontWeight: "600",
    letterSpacing: -2.5,
    fontVariant: ["tabular-nums"],
    includeFontPadding: false,
  },
  unit: { fontSize: 22, fontWeight: "500", marginLeft: 4, marginBottom: 12 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    marginTop: 10,
  },
  pillText: { fontSize: 15, fontWeight: "500", fontVariant: ["tabular-nums"] },
  // Stadium-shaped track; ticks are centred on one line, labels below.
  track: { height: 70, borderRadius: 35, marginTop: 26, overflow: "hidden" },
  tickCell: { width: TICK_W, height: 70, alignItems: "center" },
  tickBand: { height: 46, justifyContent: "center", alignItems: "center" },
  tickLabel: {
    position: "absolute",
    top: 44,
    width: 48,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 0.3,
    fontVariant: ["tabular-nums"],
  },
  fade: { position: "absolute", top: 0, bottom: 0, width: 96 },
  needle: {
    position: "absolute",
    top: 0,
    height: 40,
    width: 3,
    borderRadius: 1.5,
  },
  cta: { height: 56, borderRadius: 28, marginTop: 22, overflow: "hidden" },
  ctaLayer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  ctaText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
});
