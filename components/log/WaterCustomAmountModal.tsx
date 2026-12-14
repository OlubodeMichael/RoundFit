import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  StickerBottle,
  StickerDrop,
  StickerGlass,
} from "@/components/log/water-sticker-icons";
import { useUnits } from "@/hooks/use-units";
import { usePalette } from "@/lib/log-theme";

const ML_PER_OZ = 29.5735;
const MAX_ML = 5000;
type Unit = "oz" | "ml";

interface Props {
  visible: boolean;
  onClose: () => void;
  onAdd: (ml: number) => void;
}

function parseAmount(raw: string): number | null {
  const n = parseFloat(raw.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** iOS system grouped colors, so the sheet reads as a native Apple sheet. */
function sheetColors(isDark: boolean) {
  return isDark
    ? {
        bg: "#1C1C1E",
        cell: "#2C2C2E",
        segTrack: "#2C2C2E",
        segOn: "#636366",
        sep: "rgba(84,84,88,0.65)",
        label: "#FFFFFF",
        secondary: "rgba(235,235,245,0.6)",
        disabled: "rgba(235,235,245,0.3)",
      }
    : {
        bg: "#F2F2F7",
        cell: "#FFFFFF",
        segTrack: "rgba(118,118,128,0.12)",
        segOn: "#FFFFFF",
        sep: "rgba(60,60,67,0.29)",
        label: "#000000",
        secondary: "rgba(60,60,67,0.6)",
        disabled: "rgba(60,60,67,0.3)",
      };
}

/**
 * Custom water amount as an iOS-style half sheet that rides just above the
 * keyboard: close and add are round icon buttons in the header (so the
 * keyboard never covers them), then one big number, an oz/ml segmented
 * control and a one-line conversion.
 */
export function WaterCustomAmountModal({ visible, onClose, onAdd }: Props) {
  const P = usePalette();
  const C = sheetColors(P.isDark);
  const { profileUnit } = useUnits();
  const defaultUnit: Unit = profileUnit === "imperial" ? "oz" : "ml";

  const [unit, setUnit] = useState<Unit>(defaultUnit);
  const [input, setInput] = useState("");
  const inputRef = useRef<TextInput>(null);
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();

  // Keep the Modal mounted until the slide-out finishes.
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
      }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
  }, [visible, slide]);

  useEffect(() => {
    if (visible) {
      setInput("");
      setUnit(defaultUnit);
    }
  }, [visible, defaultUnit]);

  const amount = useMemo(() => parseAmount(input), [input]);
  const ml =
    amount === null
      ? null
      : Math.round(unit === "oz" ? amount * ML_PER_OZ : amount);
  const tooMuch = ml !== null && ml > MAX_ML;
  const canAdd = ml !== null && !tooMuch;

  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  const add = () => {
    if (!canAdd || ml === null) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Keyboard.dismiss();
    onAdd(ml);
    onClose();
  };

  const switchUnit = (next: Unit) => {
    if (next === unit) return;
    void Haptics.selectionAsync();
    // Keep the same volume when switching units.
    if (amount !== null) {
      const converted = next === "oz" ? amount / ML_PER_OZ : amount * ML_PER_OZ;
      setInput(
        next === "oz"
          ? String(Math.round(converted * 10) / 10)
          : String(Math.round(converted)),
      );
    }
    setUnit(next);
  };

  const Sticker =
    ml === null || ml <= 180
      ? StickerDrop
      : ml <= 400
        ? StickerGlass
        : StickerBottle;
  const otherUnit =
    ml === null
      ? unit === "oz"
        ? "0 ml"
        : "0 oz"
      : unit === "oz"
        ? `${ml.toLocaleString()} ml`
        : `${(ml / ML_PER_OZ).toFixed(1)} oz`;
  const sameAs =
    ml === null
      ? "Enter an amount"
      : ml <= 180
        ? "A few sips"
        : ml <= 400
          ? "About a glass"
          : ml <= 750
            ? "About a bottle"
            : `About ${Math.round(ml / 500)} bottles`;

  const summary =
    ml === null ? "Type how much you drank" : `${otherUnit}  ·  ${sameAs}`;

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Animated.View
          style={[StyleSheet.absoluteFill, s.backdrop, { opacity: slide }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={close}
            accessibilityLabel="Close"
          />
        </Animated.View>

        <Animated.View
          style={[
            s.sheet,
            {
              backgroundColor: C.bg,
              height: Math.round(screenH * 0.5),
              marginBottom: Math.max(insets.bottom, 8),
              transform: [
                {
                  translateY: slide.interpolate({
                    inputRange: [0, 1],
                    outputRange: [420, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={[s.grabber, { backgroundColor: C.disabled }]} />

          {/* Header: round close / add buttons */}
          <View style={s.header}>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={({ pressed }) => [
                s.roundBtn,
                { backgroundColor: C.segTrack, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="close" size={20} color={C.label} />
            </Pressable>
            <Text
              style={[s.title, { color: C.label }]}
              accessibilityRole="header"
            >
              Custom Amount
            </Text>
            <Pressable
              onPress={add}
              disabled={!canAdd}
              accessibilityRole="button"
              accessibilityLabel="Add water"
              accessibilityState={{ disabled: !canAdd }}
              style={({ pressed }) => [
                s.roundBtn,
                {
                  backgroundColor: canAdd ? P.water : C.segTrack,
                  transform: [{ scale: pressed ? 0.94 : 1 }],
                },
              ]}
            >
              <Ionicons
                name="checkmark"
                size={22}
                color={canAdd ? "#04263A" : C.disabled}
              />
            </Pressable>
          </View>

          <View style={s.body}>
            {/* Amount */}
            <Pressable
              style={s.hero}
              onPress={() => inputRef.current?.focus()}
              accessible={false}
            >
              <View style={s.sticker}>
                <Sticker size={48} />
              </View>
              <View style={s.amountRow}>
                <TextInput
                  ref={inputRef}
                  value={input}
                  onChangeText={(t) =>
                    setInput(
                      t.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"),
                    )
                  }
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={C.disabled}
                  selectionColor={P.water}
                  autoFocus
                  maxLength={6}
                  accessibilityLabel={`Amount in ${unit === "oz" ? "fluid ounces" : "milliliters"}`}
                  style={[s.amountInput, { color: C.label }]}
                />
                <Text style={[s.amountUnit, { color: C.secondary }]}>
                  {unit}
                </Text>
              </View>
            </Pressable>

            {/* Unit segmented control */}
            <View
              style={[s.segTrack, { backgroundColor: C.segTrack }]}
              accessibilityRole="tablist"
            >
              {(["oz", "ml"] as const).map((u) => {
                const on = u === unit;
                return (
                  <Pressable
                    key={u}
                    onPress={() => switchUnit(u)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    style={[
                      s.segItem,
                      on && [s.segOn, { backgroundColor: C.segOn }],
                    ]}
                  >
                    <Text
                      style={[
                        s.segText,
                        { color: C.label, fontWeight: on ? "600" : "500" },
                      ]}
                    >
                      {u === "oz" ? "fl oz" : "ml"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text
              style={[s.summary, { color: tooMuch ? "#FF453A" : C.secondary }]}
            >
              {tooMuch
                ? "More than 5 liters at once. Try a smaller amount."
                : summary}
            </Text>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  sheet: {
    marginHorizontal: 8,
    borderRadius: 32,
    paddingHorizontal: 16,
    paddingBottom: 20,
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
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.4,
  },
  body: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 8,
  },
  hero: {
    alignItems: "center",
    gap: 14,
    paddingBottom: 22,
  },
  sticker: {
    width: 84,
    height: 84,
    borderRadius: 26,
    backgroundColor: "#BAE6FD",
    alignItems: "center",
    justifyContent: "center",
  },
  amountRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  amountInput: {
    fontFamily: "BarlowCondensed_800ExtraBold",
    fontSize: 80,
    lineHeight: 86,
    minWidth: 52,
    textAlign: "center",
    padding: 0,
    fontVariant: ["tabular-nums"],
  },
  amountUnit: {
    fontSize: 20,
    fontWeight: "600",
  },
  segTrack: {
    flexDirection: "row",
    alignSelf: "center",
    width: 220,
    height: 38,
    borderRadius: 9,
    padding: 2,
  },
  segItem: {
    flex: 1,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  segOn: {
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  segText: {
    fontSize: 13,
  },
  summary: {
    fontSize: 16,
    textAlign: "center",
    marginTop: 16,
    fontVariant: ["tabular-nums"],
  },
});
