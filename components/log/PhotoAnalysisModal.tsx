import React, { useEffect, useRef, useState } from "react";
import { deleteLocalFile, stagePendingPhoto } from "@/utils/meal-photo-store";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  LayoutAnimation,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import {
  Camera,
  Check,
  Flame,
  Info,
  Pencil,
  Scale,
  ScanSearch,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react-native";

import { useFood } from "@/hooks/use-food";
import type { PhotoPreview } from "@/context/food-context";
import { ProRequiredError, ZeroCaloriesError } from "@/context/food-context";
import { router } from "expo-router";
import {
  ManualMealInputModal,
  type MealLabel,
  type ManualMealInput,
} from "@/components/log/ManualMealInputModal";
import { MEAL_OPTIONS, guessMealLabel } from "@/components/log/MealLabelPicker";
import { usePalette } from "@/lib/log-theme";
import { SegmentedDial } from "@/components/home/SegmentedDial";
import { useToast } from "@/components/ui/Toast";
import { useRegisterOverlay } from '@/utils/overlay-registry';

/**
 * Photo → AI nutrition estimate → review → log.
 *
 * Full-screen: the photo is the hero, a solid sheet carries the state. Only data
 * the AI actually returns is shown (name, calories, macros); there is no invented
 * confidence score or portion weight, and the result is labelled as an estimate
 * the user can edit.
 */

type Status = "analyzing" | "review" | "error" | "retry";

const SHEET_RADIUS = 28;
const SHEET_OVERLAP = 28;

const ANALYZE_STEPS = [
  "Identifying the food",
  "Estimating the portion",
  "Calculating nutrition",
];

const O = "#F97316";

/** Same surfaces and text colours as the weigh-in sheet (WeighInSheet.tsx). */
function sheetColors(isDark: boolean) {
  return isDark
    ? {
        bg: "#1C1C1E",
        track: "#2C2C2E",
        raised: "#3A3A3C",
        label: "#FFFFFF",
        secondary: "rgba(235,235,245,0.6)",
        btn: "#FFFFFF",
        btnText: "#000000",
      }
    : {
        bg: "#FFFFFF",
        track: "#F2F2F7",
        raised: "#FFFFFF",
        label: "#000000",
        secondary: "rgba(60,60,67,0.6)",
        btn: "#000000",
        btnText: "#FFFFFF",
      };
}
type SheetColors = ReturnType<typeof sheetColors>;

/** Dev preview (Settings > Dev): sample photo + result, nothing is uploaded or saved. */
export const DEV_PREVIEW_IMAGE =
  "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=1080&q=70";
const DEV_PREVIEW_RESULT: PhotoPreview = {
  name: "Grilled chicken bowl with quinoa & avocado",
  cals: 640,
  protein: 42,
  carbs: 58,
  fat: 24,
};

function formatTime(): string {
  const now = new Date();
  let h = now.getHours();
  const m = now.getMinutes().toString().padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function splitFoodName(name: string): { main: string; sub: string | null } {
  const lower = name.toLowerCase();
  for (const w of [" with ", " & ", " - "]) {
    const idx = lower.indexOf(w);
    if (idx > 0)
      return { main: name.slice(0, idx), sub: name.slice(idx + w.length) };
  }
  return { main: name, sub: null };
}

interface Props {
  visible: boolean;
  imageUri: string;
  base64Image: string;
  onClose: () => void;
  onRetry?: () => void;
  /** Dev only: fake the analysis with a sample result and never save. */
  devPreview?: boolean;
}

// ── Photo overlays ───────────────────────────────────────────────────────────

/** Respect the system Reduce Motion setting for the looping scan effects. */
function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => {
      if (alive) setReduce(v);
    });
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduce,
    );
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

/**
 * Photo overlay while the AI works: thin white viewfinder corners, a glowing
 * scan line that sweeps top to bottom, and a small glass "AI scanning" pill.
 */
function ScanFrame({ height, color }: { height: number; color: string }) {
  const reduce = useReduceMotion();
  const sweep = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const GLOW = 120;

  useEffect(() => {
    if (reduce) return;
    const scan = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(150),
        Animated.timing(sweep, {
          toValue: 0,
          duration: 0,
          useNativeDriver: true,
        }),
      ]),
    );
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    scan.start();
    pulse.start();
    return () => {
      scan.stop();
      pulse.stop();
    };
  }, [reduce, sweep, breathe]);

  const inset = 32;
  const frameH = height - inset * 2 - SHEET_OVERLAP;
  const translateY = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-GLOW, frameH],
  });
  const lineOpacity = sweep.interpolate({
    inputRange: [0, 0.08, 0.92, 1],
    outputRange: [0, 1, 1, 0],
  });
  const dotOpacity = breathe.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        { padding: inset, paddingBottom: inset + SHEET_OVERLAP },
      ]}
    >
      <View style={{ flex: 1 }}>
        <View
          style={[
            StyleSheet.absoluteFill,
            { overflow: "hidden", borderRadius: 22 },
          ]}
        >
          {!reduce && (
            <Animated.View
              style={{
                height: GLOW,
                opacity: lineOpacity,
                transform: [{ translateY }],
              }}
            >
              {/* Soft trail above the line, brightest at the line itself. */}
              <LinearGradient
                colors={["rgba(255,255,255,0)", `${color}40`]}
                style={StyleSheet.absoluteFill}
              />
              <View style={[sf.line, { shadowColor: color }]} />
            </Animated.View>
          )}
        </View>
        <View style={[sf.corner, sf.tl]} />
        <View style={[sf.corner, sf.tr]} />
        <View style={[sf.corner, sf.bl]} />
        <View style={[sf.corner, sf.br]} />

        <View style={sf.pillWrap}>
          <View style={sf.pill}>
            <Animated.View
              style={[
                sf.pillDot,
                { backgroundColor: color, opacity: reduce ? 1 : dotOpacity },
              ]}
            />
            <Text style={sf.pillText}>AI scanning</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const CORNER = 26;
const sf = StyleSheet.create({
  corner: {
    position: "absolute",
    width: CORNER,
    height: CORNER,
    borderColor: "rgba(255,255,255,0.95)",
    borderWidth: 2.5,
  },
  tl: {
    top: 0,
    left: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 22,
  },
  tr: {
    top: 0,
    right: 0,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 22,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 22,
  },
  br: {
    bottom: 0,
    right: 0,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 22,
  },
  line: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 0,
    height: 2,
    borderRadius: 1,
    backgroundColor: "#FFFFFF",
    shadowOpacity: 1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  pillWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 16,
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.5)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.25)",
  },
  pillDot: { width: 7, height: 7, borderRadius: 3.5 },
  pillText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    letterSpacing: 0.2,
  },
});

// ── AI badge ─────────────────────────────────────────────────────────────────

/**
 * Orange gradient capsule with a sparkle and a light sheen that sweeps across:
 * once when the result lands, or on a slow loop while the AI is still working.
 */
function AiBadge({ label, loop = false }: { label: string; loop?: boolean }) {
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);
  const sheen = useRef(new Animated.Value(0)).current;
  const twinkle = useRef(new Animated.Value(0)).current;
  const SHEEN_W = 36;

  useEffect(() => {
    if (!w || reduce) return;
    sheen.setValue(0);
    const sweep = Animated.timing(sheen, {
      toValue: 1,
      duration: 900,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });
    const anim = loop
      ? Animated.loop(Animated.sequence([sweep, Animated.delay(1100)]))
      : Animated.sequence([Animated.delay(250), sweep]);
    const tw = Animated.sequence([
      Animated.timing(twinkle, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.back(3)),
        useNativeDriver: true,
      }),
      Animated.timing(twinkle, {
        toValue: 0,
        duration: 260,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]);
    const twAnim = loop
      ? Animated.loop(Animated.sequence([tw, Animated.delay(1520)]))
      : Animated.sequence([Animated.delay(250), tw]);
    anim.start();
    twAnim.start();
    return () => {
      anim.stop();
      twAnim.stop();
    };
  }, [w, loop, reduce, sheen, twinkle]);

  return (
    <View style={s.aiBadgeGlow}>
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={s.aiBadge}
        accessibilityRole="text"
        accessibilityLabel={label}
      >
        <LinearGradient
          colors={["#FB923C", O, "#EA580C"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        {/* Top highlight gives the capsule a little depth. */}
        <LinearGradient
          colors={["rgba(255,255,255,0.28)", "rgba(255,255,255,0)"]}
          style={[StyleSheet.absoluteFill, { bottom: "50%" }]}
        />
        {w > 0 && !reduce && (
          <Animated.View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: -6,
              bottom: -6,
              width: SHEEN_W,
              transform: [
                {
                  translateX: sheen.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-SHEEN_W, w + SHEEN_W],
                  }),
                },
                { rotate: "20deg" },
              ],
            }}
          >
            <LinearGradient
              colors={[
                "rgba(255,255,255,0)",
                "rgba(255,255,255,0.55)",
                "rgba(255,255,255,0)",
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
        <Animated.View
          style={{
            transform: [
              {
                scale: twinkle.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.25],
                }),
              },
              {
                rotate: twinkle.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "15deg"],
                }),
              },
            ],
          }}
        >
          <Sparkles
            size={13}
            color="#FFFFFF"
            strokeWidth={2.4}
            fill="#FFFFFF"
          />
        </Animated.View>
        <Text style={s.aiBadgeText}>{label}</Text>
      </View>
    </View>
  );
}

// ── Analyzing panel ──────────────────────────────────────────────────────────

const STEP_ICONS = [ScanSearch, Scale, Flame] as const;
const STEP_HINTS = [
  "Looking at what is on the plate",
  "Working out how much is there",
  "Adding up calories and macros",
];

/** Gentle opacity pulse for placeholder content while the AI works. */
function usePulse(reduce: boolean) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, {
          toValue: 0.45,
          duration: 800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(v, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [reduce, v]);
  return v;
}

/**
 * Analyzing state, built from the same parts as the result so the hand-off
 * feels like the screen "filling in": an orange progress dial in the calories
 * card slot with the three steps beside it, then ghost macro dials that pulse
 * where the real ones will land.
 */
function AnalyzingPanel({
  C,
  macroColors,
}: {
  C: SheetColors;
  macroColors: string[];
}) {
  const reduce = useReduceMotion();
  const [active, setActive] = useState(0);
  const hint = useRef(new Animated.Value(1)).current;
  const prog = useRef(new Animated.Value(0)).current;
  const [pct, setPct] = useState(0);
  const pulse = usePulse(reduce);

  useEffect(() => {
    // Purely visual pacing; the last step stays active until the result arrives.
    const id = setInterval(
      () => setActive((i) => Math.min(i + 1, ANALYZE_STEPS.length - 1)),
      1600,
    );
    const lid = prog.addListener(({ value }) => setPct(value));
    Animated.timing(prog, {
      toValue: 0.92,
      duration: 6500,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => {
      clearInterval(id);
      prog.removeListener(lid);
    };
  }, [prog]);

  useEffect(() => {
    hint.setValue(0);
    Animated.timing(hint, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [active, hint]);

  return (
    <View style={s.analyzing}>
      <AiBadge label="AI working" loop />
      <Text style={[s.analyzingTitle, { color: C.label }]}>
        Analyzing your meal
      </Text>
      <Animated.Text
        style={[
          s.analyzingHint,
          {
            color: C.secondary,
            opacity: hint,
            transform: [
              {
                translateY: hint.interpolate({
                  inputRange: [0, 1],
                  outputRange: [4, 0],
                }),
              },
            ],
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        {STEP_HINTS[active]}
      </Animated.Text>

      {/* Progress card: same slot and dial as the calories card. */}
      <View
        style={[s.progCard, { backgroundColor: C.track }]}
        accessibilityRole="progressbar"
        accessibilityLabel={`Analyzing, ${Math.round(pct * 100)} percent`}
      >
        <View style={s.progSteps}>
          {ANALYZE_STEPS.map((label, i) => {
            const done = i < active;
            const current = i === active;
            const Icon = STEP_ICONS[i];
            return (
              <View key={label} style={s.progStepRow}>
                <View style={s.progStatus}>
                  {done ? (
                    <View style={[s.stepCheck, { backgroundColor: O }]}>
                      <Check size={11} color="#FFFFFF" strokeWidth={3.4} />
                    </View>
                  ) : current ? (
                    <ActivityIndicator size="small" color={O} />
                  ) : (
                    <Icon
                      size={15}
                      color={C.secondary}
                      strokeWidth={2}
                      style={{ opacity: 0.6 }}
                    />
                  )}
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    s.progStepText,
                    {
                      color: done || current ? C.label : C.secondary,
                      fontWeight: current ? "600" : "500",
                    },
                  ]}
                >
                  {label}
                </Text>
              </View>
            );
          })}
        </View>
        <SegmentedDial
          size={MACRO_DIAL}
          progress={pct}
          trackColor={`${O}33`}
          fillColor={O}
          haloColor={`${O}24`}
          tickCount={30}
        >
          <View style={s.dialCenter}>
            <Text style={[s.dialGrams, { color: C.label }]}>
              {Math.round(pct * 100)}
              <Text style={[s.dialUnit, { color: C.secondary }]}>%</Text>
            </Text>
          </View>
        </SegmentedDial>
      </View>

      {/* Ghost macro dials: where the real ones will appear. */}
      <Animated.View
        style={[
          s.dialCard,
          { backgroundColor: C.track, marginBottom: 0, opacity: pulse },
        ]}
      >
        {["Protein", "Carbs", "Fat"].map((label, i) => (
          <View key={label} style={s.dialCol}>
            <SegmentedDial
              size={MACRO_DIAL}
              progress={0}
              trackColor={`${macroColors[i]}2E`}
              fillColor={macroColors[i]}
              haloColor="transparent"
              tickCount={30}
            >
              <View style={s.dialCenter}>
                <View style={[s.ghostBar, { backgroundColor: C.bg }]} />
              </View>
            </SegmentedDial>
            <View style={s.dialFoot}>
              <View style={[s.macroDot, { backgroundColor: macroColors[i] }]} />
              <Text style={[s.dialLabel, { color: C.secondary }]}>{label}</Text>
            </View>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

// ── Review pieces ────────────────────────────────────────────────────────────

/**
 * Calories hero, in the same family as the macro dials: count-up number on the
 * left, an orange segmented dial for share of the daily budget on the right,
 * and a plain-language line about what's left today.
 */
function CaloriesCard({
  cals,
  budget,
  remainingBefore,
  C,
}: {
  cals: number;
  budget: number;
  remainingBefore: number;
  C: SheetColors;
}) {
  const share = budget > 0 ? cals / budget : 0;
  const anim = useRef(new Animated.Value(0)).current;
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value }) => setT(value));
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 800,
      delay: 100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [anim, cals, budget]);

  const shown = Math.round(cals * t);
  const left = remainingBefore - cals;
  const leftLine =
    budget <= 0
      ? null
      : left >= 0
        ? `Leaves ${left.toLocaleString()} kcal for today`
        : `Puts you ${Math.abs(left).toLocaleString()} kcal over today`;

  return (
    <View
      style={[s.calCard, { backgroundColor: C.track }]}
      accessible
      accessibilityLabel={`${cals} calories, ${Math.round(share * 100)} percent of your daily budget. ${leftLine ?? ""}`}
    >
      <View style={{ flex: 1 }}>
        <View style={s.calHead}>
          <View style={[s.calIcon, { backgroundColor: `${O}24` }]}>
            <Flame size={14} color={O} strokeWidth={2.4} fill={O} />
          </View>
          <Text style={[s.calLabel, { color: C.secondary }]}>Calories</Text>
        </View>
        <View style={s.calNumRow}>
          <Text style={[s.calNum, { color: C.label }]}>
            {shown.toLocaleString()}
          </Text>
          <Text style={[s.calUnit, { color: C.secondary }]}>kcal</Text>
        </View>
        {leftLine ? (
          <Text
            style={[s.calLeft, { color: left >= 0 ? C.secondary : O }]}
            numberOfLines={1}
          >
            {leftLine}
          </Text>
        ) : null}
      </View>
      {budget > 0 && (
        <View style={s.calDialCol}>
          <SegmentedDial
            size={MACRO_DIAL}
            progress={share * t}
            trackColor={`${O}33`}
            fillColor={O}
            haloColor={`${O}24`}
            tickCount={30}
          >
            <View style={s.dialCenter}>
              <Text style={[s.dialGrams, { color: C.label }]}>
                {Math.round(share * 100 * t)}
                <Text style={[s.dialUnit, { color: C.secondary }]}>%</Text>
              </Text>
            </View>
          </SegmentedDial>
          <Text style={[s.calDialCaption, { color: C.secondary }]}>
            of daily
          </Text>
        </View>
      )}
    </View>
  );
}

/**
 * Macros as the same segmented ring dials used on the Home "Macros" card, so
 * the result reads like something users already know. Each ring fills to that
 * macro's share of the meal's calories; grams sit in the middle.
 */
const MACRO_DIAL = 80;

function MacroDial({
  label,
  grams,
  share,
  color,
  soft,
  track,
  delay,
  C,
}: {
  label: string;
  grams: number;
  share: number;
  color: string;
  soft: string;
  track: string;
  delay: number;
  C: SheetColors;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value }) => setProgress(value));
    Animated.timing(anim, {
      toValue: share,
      duration: 800,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => anim.removeListener(id);
  }, [anim, share, delay]);

  return (
    <View style={s.dialCol}>
      <SegmentedDial
        size={MACRO_DIAL}
        progress={progress}
        trackColor={track}
        fillColor={color}
        haloColor={soft}
        tickCount={30}
      >
        <View style={s.dialCenter}>
          <Text style={[s.dialGrams, { color: C.label }]}>
            {grams}
            <Text style={[s.dialUnit, { color: C.secondary }]}>g</Text>
          </Text>
        </View>
      </SegmentedDial>
      <View style={s.dialFoot}>
        <View style={[s.macroDot, { backgroundColor: color }]} />
        <Text style={[s.dialLabel, { color: C.label }]}>{label}</Text>
        <Text style={[s.dialPct, { color }]}>{Math.round(share * 100)}%</Text>
      </View>
    </View>
  );
}

function MacroDials({
  items,
  C,
}: {
  items: {
    label: string;
    grams: number;
    kcal: number;
    color: string;
    soft: string;
    track: string;
  }[];
  C: SheetColors;
}) {
  const total = items.reduce((sum, m) => sum + m.kcal, 0) || 1;
  return (
    <View
      style={[s.dialCard, { backgroundColor: C.track }]}
      accessible
      accessibilityLabel={items
        .map(
          (m) =>
            `${m.label} ${m.grams} grams, ${Math.round((m.kcal / total) * 100)} percent of calories`,
        )
        .join(", ")}
    >
      {items.map((m, i) => (
        <MacroDial
          key={m.label}
          label={m.label}
          grams={m.grams}
          share={m.kcal / total}
          color={m.color}
          soft={m.soft}
          track={m.track}
          delay={150 + i * 80}
          C={C}
        />
      ))}
    </View>
  );
}

/**
 * Meal picker: 3 x 2 segmented grid on one grey track (no horizontal scroll, so
 * nothing gets clipped). A single orange pill glides to the picked cell on the
 * native driver, so it stays smooth.
 */
const MEAL_COLS = 3;
const CELL_H = 40;
const GRID_PAD = 4;
const GRID_GAP = 4;

function MealChips({
  value,
  onChange,
  C,
}: {
  value: MealLabel;
  onChange: (v: MealLabel) => void;
  C: SheetColors;
}) {
  const [w, setW] = useState(0);
  const pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const placed = useRef(false);
  const cellW =
    w > 0 ? (w - GRID_PAD * 2 - GRID_GAP * (MEAL_COLS - 1)) / MEAL_COLS : 0;
  const rows = Math.ceil(MEAL_OPTIONS.length / MEAL_COLS);

  useEffect(() => {
    if (!cellW) return;
    const idx = Math.max(
      0,
      MEAL_OPTIONS.findIndex((m) => m.id === value),
    );
    const to = {
      x: (idx % MEAL_COLS) * (cellW + GRID_GAP),
      y: Math.floor(idx / MEAL_COLS) * (CELL_H + GRID_GAP),
    };
    if (!placed.current) {
      pos.setValue(to);
      placed.current = true;
      return;
    }
    Animated.spring(pos, {
      toValue: to,
      stiffness: 260,
      damping: 26,
      mass: 1,
      useNativeDriver: true,
    }).start();
  }, [value, cellW, pos]);

  return (
    <View
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityRole="radiogroup"
      style={[
        s.mealGrid,
        {
          backgroundColor: C.track,
          height: GRID_PAD * 2 + rows * CELL_H + (rows - 1) * GRID_GAP,
        },
      ]}
    >
      {cellW > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            s.mealPill,
            {
              width: cellW,
              height: CELL_H,
              backgroundColor: O,
              transform: pos.getTranslateTransform(),
            },
          ]}
        />
      )}
      {cellW > 0 &&
        MEAL_OPTIONS.map((m, idx) => {
          const active = m.id === value;
          return (
            <Pressable
              key={m.id}
              onPress={() => {
                if (active) return;
                void Haptics.selectionAsync();
                onChange(m.id);
              }}
              accessibilityRole="radio"
              accessibilityLabel={m.label}
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                s.mealCell,
                {
                  width: cellW,
                  height: CELL_H,
                  left: GRID_PAD + (idx % MEAL_COLS) * (cellW + GRID_GAP),
                  top:
                    GRID_PAD +
                    Math.floor(idx / MEAL_COLS) * (CELL_H + GRID_GAP),
                  opacity: pressed && !active ? 0.6 : 1,
                },
              ]}
            >
              <Ionicons
                name={m.icon}
                size={14}
                color={active ? "#FFFFFF" : C.secondary}
              />
              <Text
                style={[
                  s.mealCellText,
                  {
                    color: active ? "#FFFFFF" : C.label,
                    fontWeight: active ? "600" : "500",
                  },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.85}
              >
                {m.label}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function PhotoAnalysisModal({
  visible,
  imageUri,
  base64Image,
  onClose,
  onRetry,
  devPreview = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const P = usePalette();
  const C = sheetColors(P.isDark);
  const { previewPhoto, addMeal, uploadMealPhoto, mealGoal, remaining } =
    useFood();
  const toast = useToast();
  useRegisterOverlay(visible);

  const [status, setStatusRaw] = useState<Status>("analyzing");
  // The photo is tall while scanning, then eases shorter so the whole result
  // fits on screen without scrolling.
  const setStatus = (next: Status) => {
    LayoutAnimation.configureNext(
      LayoutAnimation.create(320, "easeInEaseOut", "opacity"),
    );
    setStatusRaw(next);
  };
  const imageH = Math.round(screenH * (status === "analyzing" ? 0.42 : 0.34));
  // Only scroll when the result genuinely doesn't fit (small phones, big text).
  const [reviewViewH, setReviewViewH] = useState(0);
  const [reviewContentH, setReviewContentH] = useState(0);

  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  // Add button: spinner while saving, then morphs to orange "Saved".
  const savedAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(savedAnim, {
      toValue: saved ? 1 : 0,
      duration: saved ? 280 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [saved, savedAnim]);
  const [editVisible, setEditVisible] = useState(false);
  const [logTime, setLogTime] = useState("");
  // Public URL of the uploaded photo, set in the background while the AI
  // analyses, so it's ready by the time the user taps "Add".
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  // The in-flight photo upload. Saving waits on it, otherwise a quick "Add to
  // log" saves the meal before the photo URL exists and the photo is lost.
  const uploadRef = useRef<Promise<string | null> | null>(null);
  // On-device copy of the photo, kept after logging so it never re-downloads.
  const localPhotoRef = useRef<string | null>(null);
  const savedRef = useRef(false);

  const [editName, setEditName] = useState("");
  const [editMeal, setEditMeal] = useState<MealLabel>(guessMealLabel());
  const [editCals, setEditCals] = useState("");
  const [editProtein, setEditProtein] = useState("");
  const [editCarbs, setEditCarbs] = useState("");
  const [editFat, setEditFat] = useState("");

  const reveal = useRef(new Animated.Value(0)).current;

  const populate = (p: PhotoPreview) => {
    setEditName(p.name);
    setEditMeal(guessMealLabel());
    setEditCals(String(p.cals));
    setEditProtein(String(p.protein));
    setEditCarbs(String(p.carbs));
    setEditFat(String(p.fat));
    setLogTime(formatTime());
  };

  useEffect(() => {
    if (!visible) {
      setStatus("analyzing");
      setIsSaving(false);
      setSaved(false);
      setEditVisible(false);
      setUploadedImageUrl(null);
      uploadRef.current = null;
      // Closed without logging: drop the staged copy.
      if (localPhotoRef.current && !savedRef.current) deleteLocalFile(localPhotoRef.current);
      localPhotoRef.current = null;
      savedRef.current = false;
      reveal.setValue(0);
      return;
    }
    let cancelled = false;

    if (devPreview) {
      const t = setTimeout(() => {
        if (cancelled) return;
        populate(DEV_PREVIEW_RESULT);
        setStatus("review");
      }, 3200);
      return () => {
        cancelled = true;
        clearTimeout(t);
      };
    }

    // Upload the photo in the background (resized + EXIF-stripped) so its URL is
    // ready when the user logs. Failure is non-fatal; the meal still logs.
    uploadRef.current = (async () => {
      try {
        const resized = await manipulateAsync(
          imageUri,
          [{ resize: { width: 1080 } }],
          { compress: 0.7, format: SaveFormat.JPEG, base64: true },
        );
        if (cancelled || !resized.base64) return null;
        localPhotoRef.current = stagePendingPhoto(resized.uri);
        // ~240px list thumbnail (a few KB) so rows never pull the full photo.
        const thumb = await manipulateAsync(
          resized.uri,
          [{ resize: { width: 240 } }],
          { compress: 0.6, format: SaveFormat.JPEG, base64: true },
        ).catch(() => null);
        if (cancelled) return null;
        const url = await uploadMealPhoto(resized.base64, thumb?.base64 ?? undefined);
        if (!cancelled && url) setUploadedImageUrl(url);
        return url;
      } catch {
        // ignore: logging proceeds without a photo
        return null;
      }
    })();

    (async () => {
      try {
        const preview = await previewPhoto(base64Image);
        if (cancelled) return;
        if (!preview) {
          setStatus("error");
          return;
        }
        populate(preview);
        setStatus("review");
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ProRequiredError) {
          // Free uses are spent: this attempt meets the paywall.
          onClose();
          router.push({ pathname: "/paywall", params: { source: "food_photo" } } as never);
          return;
        }
        setStatus(err instanceof ZeroCaloriesError ? "retry" : "error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fade/slide the result in when it arrives.
  useEffect(() => {
    if (status === "analyzing") return;
    reveal.setValue(0);
    Animated.timing(reveal, {
      toValue: 1,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [status, reveal]);

  const handleAddToLog = async () => {
    if (isSaving || saved) return;
    setIsSaving(true);
    try {
      if (devPreview) {
        await new Promise((r) => setTimeout(r, 1200));
      } else {
        // Wait for the photo upload if it is still running (capped, so a slow
        // network never blocks logging; the meal saves without the photo then).
        let imageUrl = uploadedImageUrl;
        if (!imageUrl && uploadRef.current) {
          imageUrl = await Promise.race([
            uploadRef.current,
            new Promise<null>((r) => setTimeout(() => r(null), 15000)),
          ]);
        }
        await addMeal(
          {
            name: editName.trim() || "Meal",
            label: editMeal,
            calories: parseInt(editCals, 10) || 0,
            protein: parseInt(editProtein, 10) || undefined,
            carbs: parseInt(editCarbs, 10) || undefined,
            fat: parseInt(editFat, 10) || undefined,
          },
          imageUrl ?? undefined,
          localPhotoRef.current ?? undefined,
        );
        savedRef.current = true;
      }
    } catch {
      toast.error("Failed to log", "Please try again.");
      setIsSaving(false);
      return;
    }
    setIsSaving(false);
    setSaved(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await new Promise((r) => setTimeout(r, 900));
    if (!devPreview) toast.success("Food logged", editName.trim() || "Meal");
    onClose();
  };

  // Edits made in the shared ManualMealInputModal flow back into the review
  // state. Meal type stays controlled by the chips here (the edit modal is opened
  // with a fixed `presetLabel`), so `editMeal` is kept as-is.
  const applyEdits = (entry: ManualMealInput) => {
    setEditName(entry.name);
    setEditCals(String(entry.calories));
    setEditProtein(entry.protein != null ? String(entry.protein) : "");
    setEditCarbs(entry.carbs != null ? String(entry.carbs) : "");
    setEditFat(entry.fat != null ? String(entry.fat) : "");
  };

  const retake = () => {
    onClose();
    onRetry?.();
  };

  const cals = parseInt(editCals, 10) || 0;
  const protein = parseInt(editProtein, 10) || 0;
  const fat = parseInt(editFat, 10) || 0;
  const carbs = parseInt(editCarbs, 10) || 0;
  const hasMacros = protein > 0 || fat > 0 || carbs > 0;
  const { main: foodMain, sub: foodSub } = splitFoodName(editName || "Meal");
  const mealName = MEAL_OPTIONS.find((m) => m.id === editMeal)?.label ?? "log";

  const revealStyle = {
    opacity: reveal,
    transform: [
      {
        translateY: reveal.interpolate({
          inputRange: [0, 1],
          outputRange: [12, 0],
        }),
      },
    ],
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="slide"
      onRequestClose={status !== "analyzing" ? onClose : undefined}
    >
      <View style={[s.root, { backgroundColor: C.bg }]}>
        {/* ── Photo hero ── */}
        {/* In review the photo takes whatever space the result doesn't need, so
            the button sits right under the details with no dead gap. */}
        <View
          style={[
            { backgroundColor: "#000" },
            status === "review"
              ? { flex: 1, minHeight: Math.round(screenH * 0.24) }
              : { height: imageH },
          ]}
        >
          <Image
            source={imageUri}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
          />
          <LinearGradient
            colors={["rgba(0,0,0,0.55)", "rgba(0,0,0,0)"]}
            style={[s.topShade, { height: insets.top + 90 }]}
            pointerEvents="none"
          />
          {status === "analyzing" && (
            <>
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: "rgba(0,0,0,0.18)" },
                ]}
                pointerEvents="none"
              />
              <ScanFrame height={imageH} color={O} />
            </>
          )}

          <View style={[s.topBar, { top: insets.top + 8 }]}>
            {status !== "analyzing" ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [
                  s.roundBtn,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <X size={20} color="#FFF" strokeWidth={2.4} />
              </Pressable>
            ) : (
              <View />
            )}

            {status === "review" && (
              <Pressable
                onPress={retake}
                accessibilityRole="button"
                style={({ pressed }) => [
                  s.pillBtn,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <Camera size={15} color="#FFF" strokeWidth={2.2} />
                <Text style={s.pillBtnText}>Retake</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* ── Sheet ── */}
        <View
          style={[
            s.sheet,
            status === "review" ? { flexShrink: 1 } : { flex: 1 },
            { backgroundColor: C.bg },
          ]}
        >
          <View style={[s.grabber, { backgroundColor: C.track }]} />
          {status === "analyzing" && (
            <AnalyzingPanel C={C} macroColors={[P.protein, P.carbs, P.fat]} />
          )}

          {status === "review" && (
            <Animated.View style={[{ flexShrink: 1 }, revealStyle]}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                style={{ flexGrow: 0, flexShrink: 1 }}
                contentContainerStyle={s.reviewContent}
                scrollEnabled={reviewContentH > reviewViewH + 1}
                bounces={false}
                onLayout={(e) => setReviewViewH(e.nativeEvent.layout.height)}
                onContentSizeChange={(_, h) => setReviewContentH(h)}
              >
                {/* Badge row */}
                <View style={s.badgeRow}>
                  <AiBadge label="AI estimate" />
                  <View style={[s.timeChip, { backgroundColor: C.track }]}>
                    <Ionicons
                      name="time-outline"
                      size={13}
                      color={C.secondary}
                    />
                    <Text style={[s.timeText, { color: C.secondary }]}>
                      {logTime}
                    </Text>
                  </View>
                </View>

                {/* Name + edit */}
                <View style={s.nameRow}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[s.foodMain, { color: C.label }]}
                      numberOfLines={2}
                    >
                      {foodMain}
                    </Text>
                    {foodSub ? (
                      <Text
                        style={[s.foodSub, { color: C.secondary }]}
                        numberOfLines={1}
                      >
                        with {foodSub}
                      </Text>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => setEditVisible(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Edit food and nutrition"
                    hitSlop={8}
                    style={({ pressed }) => [
                      s.editBtn,
                      {
                        backgroundColor: C.track,
                        transform: [{ scale: pressed ? 0.96 : 1 }],
                      },
                    ]}
                  >
                    <Pencil size={14} color={C.label} strokeWidth={2.2} />
                    <Text style={[s.editText, { color: C.label }]}>Edit</Text>
                  </Pressable>
                </View>

                {/* Calories */}
                <CaloriesCard
                  cals={cals}
                  budget={mealGoal}
                  remainingBefore={remaining}
                  C={C}
                />

                {/* Macros */}
                {hasMacros && (
                  <MacroDials
                    C={C}
                    items={[
                      {
                        label: "Protein",
                        grams: protein,
                        kcal: protein * 4,
                        color: P.protein,
                        soft: P.proteinSoft,
                        track: `${P.protein}33`,
                      },
                      {
                        label: "Carbs",
                        grams: carbs,
                        kcal: carbs * 4,
                        color: P.carbs,
                        soft: P.carbsSoft,
                        track: `${P.carbs}33`,
                      },
                      {
                        label: "Fat",
                        grams: fat,
                        kcal: fat * 9,
                        color: P.fat,
                        soft: P.fatSoft,
                        track: `${P.fat}33`,
                      },
                    ]}
                  />
                )}

                {/* Meal */}
                <Text style={[s.sectionLabel, { color: C.secondary }]}>
                  Log as
                </Text>
                <MealChips value={editMeal} onChange={setEditMeal} C={C} />

                {/* Honesty note */}
                <View style={s.noteRow}>
                  <Info size={14} color={C.secondary} strokeWidth={2} />
                  <Text style={[s.noteText, { color: C.secondary }]}>
                    Estimated from your photo. Tap Edit to adjust.
                  </Text>
                </View>
              </ScrollView>

              <View
                style={[
                  s.footer,
                  { paddingBottom: Math.max(insets.bottom - 6, 12) },
                ]}
              >
                <Pressable
                  onPress={() => void handleAddToLog()}
                  disabled={isSaving || saved}
                  accessibilityRole="button"
                  accessibilityLabel={saved ? "Saved" : `Add to ${mealName}`}
                  accessibilityState={{ busy: isSaving }}
                >
                  {({ pressed }) => (
                    <Animated.View
                      style={[
                        s.primaryBtn,
                        {
                          backgroundColor: savedAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: [C.btn, O],
                          }),
                          transform: [
                            {
                              scale: pressed && !isSaving && !saved ? 0.98 : 1,
                            },
                          ],
                        },
                      ]}
                    >
                      {saved ? (
                        <>
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color="#FFFFFF"
                          />
                          <Text style={[s.primaryText, { color: "#FFFFFF" }]}>
                            Saved
                          </Text>
                        </>
                      ) : isSaving ? (
                        <ActivityIndicator color={C.btnText} size="small" />
                      ) : (
                        <Text
                          style={[s.primaryText, { color: C.btnText }]}
                          numberOfLines={1}
                        >
                          Add to {mealName}
                        </Text>
                      )}
                    </Animated.View>
                  )}
                </Pressable>
              </View>
            </Animated.View>
          )}

          {(status === "retry" || status === "error") && (
            <Animated.View
              style={[
                s.stateWrap,
                revealStyle,
                { paddingBottom: Math.max(insets.bottom, 14) },
              ]}
            >
              <View style={s.stateCenter}>
                <View
                  style={[
                    s.stateIcon,
                    {
                      backgroundColor:
                        status === "retry" ? `${O}1F` : P.dangerSoft,
                    },
                  ]}
                >
                  {status === "retry" ? (
                    <Camera size={28} color={O} strokeWidth={2} />
                  ) : (
                    <TriangleAlert size={28} color={P.danger} strokeWidth={2} />
                  )}
                </View>
                <Text style={[s.stateTitleLg, { color: C.label }]}>
                  {status === "retry"
                    ? "No food found"
                    : "Couldn’t analyze this photo"}
                </Text>
                <Text style={[s.stateBodyLg, { color: C.secondary }]}>
                  {status === "retry"
                    ? "Make sure the whole plate is in frame and well lit, then try again."
                    : "Something went wrong on our side. Try another photo or add the meal manually."}
                </Text>
                {status === "retry" && (
                  <View style={[s.tips, { backgroundColor: C.track }]}>
                    {[
                      "Shoot from above, about an arm’s length away",
                      "Use daylight or a bright room",
                      "One plate or dish per photo",
                    ].map((tip) => (
                      <View key={tip} style={s.tipRow}>
                        <Check size={14} color={O} strokeWidth={2.6} />
                        <Text style={[s.tipText, { color: C.label }]}>
                          {tip}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={s.stateActions}>
                <Pressable
                  onPress={retake}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.primaryBtn,
                    {
                      backgroundColor: C.btn,
                      transform: [{ scale: pressed ? 0.98 : 1 }],
                    },
                  ]}
                >
                  <Camera size={18} color={C.btnText} strokeWidth={2.2} />
                  <Text style={[s.primaryText, { color: C.btnText }]}>
                    Retake photo
                  </Text>
                </Pressable>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.textBtn,
                    { opacity: pressed ? 0.6 : 1 },
                  ]}
                >
                  <Text style={[s.secondaryText, { color: C.secondary }]}>
                    Close
                  </Text>
                </Pressable>
              </View>
            </Animated.View>
          )}
        </View>

        {/* Edit the detected food in the shared edit-meal modal. */}
        <ManualMealInputModal
          visible={editVisible}
          onClose={() => setEditVisible(false)}
          onSubmit={applyEdits}
          presetLabel={editMeal}
          initialValues={{
            name: editName,
            calories: cals,
            protein: protein || undefined,
            carbs: carbs || undefined,
            fat: fat || undefined,
            imageUrl: imageUri,
          }}
        />
      </View>
    </Modal>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1 },

  topShade: { position: "absolute", top: 0, left: 0, right: 0 },
  topBar: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  roundBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  pillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  pillBtnText: { color: "#FFF", fontSize: 14, fontWeight: "700" },

  sheet: {
    marginTop: -SHEET_OVERLAP,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: "hidden",
  },

  grabber: {
    alignSelf: "center",
    width: 36,
    height: 5,
    borderRadius: 3,
    marginTop: 8,
  },

  // Analyzing (system font throughout, weigh-in sheet scale)
  analyzing: { paddingHorizontal: 22, paddingTop: 14 },
  analyzingTitle: {
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -0.8,
    lineHeight: 33,
    marginTop: 12,
  },
  analyzingHint: { fontSize: 16, marginTop: 4 },
  progCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginTop: 20,
    marginBottom: 10,
  },
  progSteps: { flex: 1, gap: 10, marginRight: 12 },
  progStepRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  progStatus: {
    width: 22,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  progStepText: { flex: 1, fontSize: 15 },
  stepCheck: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostBar: { width: 28, height: 10, borderRadius: 5 },

  // Review
  reviewContent: { paddingHorizontal: 22, paddingTop: 14, paddingBottom: 12 },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 6,
    paddingLeft: 10,
    paddingRight: 12,
    height: 28,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.35)",
  },
  // Shadow lives on a wrapper: iOS clips shadows on views with overflow hidden.
  aiBadgeGlow: {
    alignSelf: "flex-start",
    borderRadius: 14,
    shadowColor: O,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  aiBadgeText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  timeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  timeText: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },

  nameRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    marginBottom: 14,
  },
  foodMain: {
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -0.8,
    lineHeight: 33,
  },
  foodSub: { fontSize: 16, fontWeight: "400", marginTop: 4, lineHeight: 21 },
  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    marginTop: 2,
  },
  editText: { fontSize: 15, fontWeight: "600" },

  calCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 22,
    paddingHorizontal: 18,
    paddingVertical: 12,
    marginBottom: 10,
  },
  calLabel: { fontSize: 15, fontWeight: "500" },
  calNumRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  calNum: {
    fontSize: 46,
    fontWeight: "600",
    letterSpacing: -1.8,
    lineHeight: 52,
    fontVariant: ["tabular-nums"],
  },
  calUnit: { fontSize: 20, fontWeight: "500" },
  calHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  calIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  calLeft: { fontSize: 13, fontWeight: "500", marginTop: 2 },
  calDialCol: { alignItems: "center", marginLeft: 12 },
  calDialCaption: { fontSize: 12, fontWeight: "500", marginTop: 4 },

  dialCard: {
    flexDirection: "row",
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginBottom: 18,
  },
  dialCol: { flex: 1, alignItems: "center" },
  dialCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  dialGrams: {
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },
  dialUnit: { fontSize: 13, fontWeight: "600" },
  dialFoot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 8,
  },
  dialLabel: { fontSize: 13, fontWeight: "600" },
  dialPct: { fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
  macroDot: { width: 7, height: 7, borderRadius: 3.5 },

  sectionLabel: { fontSize: 15, fontWeight: "500", marginBottom: 10 },
  chipsScroll: { marginHorizontal: -22 },
  chipsContent: { paddingHorizontal: 22, gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  chipText: { fontSize: 15, fontWeight: "500" },
  mealGrid: { borderRadius: 22 },
  mealPill: {
    position: "absolute",
    top: GRID_PAD,
    left: GRID_PAD,
    borderRadius: 18,
  },
  mealCell: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    paddingHorizontal: 6,
  },
  mealCellText: { fontSize: 14, flexShrink: 1 },

  noteRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 14,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18 },

  // Footer: one black pill (weigh-in sheet), Discard as a quiet text action.
  footer: {
    paddingHorizontal: 22,
    paddingTop: 10,
  },
  primaryBtn: {
    height: 56,
    borderRadius: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryText: { fontSize: 17, fontWeight: "700", letterSpacing: -0.2 },
  secondaryText: { fontSize: 15, fontWeight: "500" },

  // Retry / error
  stateWrap: { flex: 1, paddingHorizontal: 22, paddingTop: 28 },
  stateCenter: { flex: 1, alignItems: "center" },
  stateIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  stateTitleLg: {
    fontSize: 24,
    fontWeight: "600",
    letterSpacing: -0.6,
    textAlign: "center",
  },
  stateBodyLg: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 320,
  },
  tips: {
    alignSelf: "stretch",
    borderRadius: 20,
    padding: 16,
    gap: 12,
    marginTop: 22,
  },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  tipText: { flex: 1, fontSize: 14, lineHeight: 19 },
  stateActions: { gap: 4 },
  textBtn: { height: 44, alignItems: "center", justifyContent: "center" },
});
