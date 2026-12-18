import { AppModal } from "@/components/ui/AppModal";
import Ionicons from "@expo/vector-icons/Ionicons";
import { Image } from "expo-image";
import { usePalette } from "@/lib/log-theme";
import { guessMealLabel } from "@/components/log/MealLabelPicker";
import { useEffect, useRef, useState } from "react";
import * as Haptics from "expo-haptics";
import {
    ActivityIndicator,
    Alert,
    Animated,
    Easing,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";

export type MealLabel =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "snack"
  | "pre_workout"
  | "post_workout";

export type ManualMealInput = {
  name: string;
  label: MealLabel;
  calories: number;
  protein?: number;
  carbs?: number;
  fat?: number;
};

export type ManualMealInitialValues = {
  name?: string;
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  /** Photo of a previously-logged meal — shown read-only at the top when editing. */
  imageUrl?: string;
};

type ManualMealInputModalProps = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (value: ManualMealInput) => void | Promise<void>;
  presetLabel?: MealLabel;
  initialValues?: ManualMealInitialValues;
};

/** Same surfaces and text colours as the weigh-in sheet (WeighInSheet.tsx). */
function sheetColors(isDark: boolean) {
  return isDark
    ? { track: "#2C2C2E", label: "#FFFFFF", secondary: "rgba(235,235,245,0.6)", btn: "#FFFFFF", btnText: "#000000" }
    : { track: "#F2F2F7", label: "#000000", secondary: "rgba(60,60,67,0.6)", btn: "#000000", btnText: "#FFFFFF" };
}

const LABELS: { id: MealLabel; title: string }[] = [
  { id: "breakfast",    title: "Breakfast"    },
  { id: "lunch",        title: "Lunch"        },
  { id: "dinner",       title: "Dinner"       },
  { id: "snack",        title: "Snack"        },
  { id: "pre_workout",  title: "Pre-workout"  },
  { id: "post_workout", title: "Post-workout" },
];

const O = '#F97316';

function parseOptionalNumber(value: string): number | undefined {
  const t = value.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(n);
}

function sanitizeNumericInput(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, "");
  return cleaned.replace(/(\..*)\./g, "$1");
}

export function ManualMealInputModal({
  visible,
  onClose,
  onSubmit,
  presetLabel,
  initialValues,
}: ManualMealInputModalProps) {
  const P = usePalette();
  const C = sheetColors(P.isDark);

  const [name,     setName]     = useState("");
  const [label,    setLabel]    = useState<MealLabel>(presetLabel ?? guessMealLabel());
  const [calories, setCalories] = useState("");
  const [protein,  setProtein]  = useState("");
  const [carbs,    setCarbs]    = useState("");
  const [fat,      setFat]      = useState("");

  const isEditing = !!initialValues;
  const photoUri = initialValues?.imageUrl;

  // Save button: spinner while saving, then morphs to orange "Saved" before
  // closing (same beat as the weigh-in sheet and the daily check-in).
  const [phase, setPhase] = useState<"idle" | "saving" | "saved">("idle");
  const savedAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(savedAnim, {
      toValue: phase === "saved" ? 1 : 0,
      duration: phase === "saved" ? 280 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [phase, savedAnim]);

  useEffect(() => {
    if (!visible) return;
    setPhase("idle");
    if (initialValues) {
      setName(initialValues.name ?? "");
      setLabel(presetLabel ?? guessMealLabel());
      setCalories(initialValues.calories != null ? String(initialValues.calories) : "");
      setProtein(initialValues.protein   != null ? String(initialValues.protein)  : "");
      setCarbs(  initialValues.carbs     != null ? String(initialValues.carbs)    : "");
      setFat(    initialValues.fat       != null ? String(initialValues.fat)      : "");
    } else {
      setName("");
      setLabel(presetLabel ?? guessMealLabel());
      setCalories("");
      setProtein("");
      setCarbs("");
      setFat("");
    }
  }, [visible, presetLabel, initialValues]);

  // Editing: Save stays disabled until a field actually differs from the
  // logged meal (compared as numbers, so "42" vs "42.0" is not a change).
  const num = (v: string) => {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : t;
  };
  const hasChanges =
    !isEditing ||
    name.trim() !== (initialValues?.name ?? "").trim() ||
    label !== (presetLabel ?? guessMealLabel()) ||
    num(calories) !== (initialValues?.calories ?? null) ||
    num(protein) !== (initialValues?.protein ?? null) ||
    num(carbs) !== (initialValues?.carbs ?? null) ||
    num(fat) !== (initialValues?.fat ?? null);
  const canSave = phase !== "idle" || hasChanges;

  const submit = async () => {
    if (phase !== "idle" || !hasChanges) return;
    const cleanName = name.trim();
    const cals = Number(calories);
    if (!cleanName) {
      Alert.alert("Meal name required", "Please enter a meal name.");
      return;
    }
    if (!Number.isFinite(cals) || cals <= 0) {
      Alert.alert("Calories required", "Please enter a valid calorie value.");
      return;
    }
    setPhase("saving");
    try {
      await onSubmit({
        name: cleanName,
        label: presetLabel ?? label,
        calories: Math.round(cals),
        protein: parseOptionalNumber(protein),
        carbs:   parseOptionalNumber(carbs),
        fat:     parseOptionalNumber(fat),
      });
    } catch {
      // Callers show their own error toast; just let the user try again.
      setPhase("idle");
      return;
    }
    setPhase("saved");
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await new Promise((r) => setTimeout(r, 800));
    onClose();
  };

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      // Sized to its content (photo square + fields), never full screen.
      sheetHeight="auto"
      surface="solid"
      docked
    >
      <ScrollView
        style={{ flexGrow: 0, flexShrink: 1 }}
        contentContainerStyle={s.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ─────────────────────────────────────────── */}
        <View style={s.header}>
          <View style={{ flex: 1 }}>
            <Text style={[s.eyebrow, { color: C.secondary }]}>
              {isEditing ? 'Edit entry' : 'New entry'}
            </Text>
            <Text style={[s.title, { color: C.label }]}>
              {isEditing ? 'Edit meal' : 'Add manually'}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={[s.closeBtn, { backgroundColor: C.track }]}
          >
            <Ionicons name="close" size={20} color={C.secondary} />
          </Pressable>
        </View>

        {/* ── Meal photo (when editing a logged meal that has one) ── */}
        {photoUri ? (
          // Compact square at the top, centred on the plate.
          <Image
            source={photoUri}
            style={s.heroImage}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : null}

        {/* ── Meal name ───────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.sectionLabel, { color: C.secondary }]}>Meal name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="e.g. Chicken rice bowl"
            placeholderTextColor={C.secondary}
            autoCapitalize="sentences"
            style={[s.textInput, { color: C.label, backgroundColor: C.track }]}
          />
        </View>

        {/* ── Meal type ───────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.sectionLabel, { color: C.secondary }]}>Meal type</Text>
          {presetLabel ? (
            <View style={[s.presetChip, { backgroundColor: 'rgba(249,115,22,0.12)', borderColor: O }]}>
              <Text style={[s.presetChipText, { color: O }]}>
                {LABELS.find((l) => l.id === presetLabel)?.title ?? presetLabel}
              </Text>
            </View>
          ) : (
            <View style={s.chipWrap}>
              {LABELS.map((opt) => {
                const active = opt.id === label;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    onPress={() => setLabel(opt.id)}
                    activeOpacity={0.75}
                    style={[
                      s.chip,
                      active
                        ? { backgroundColor: O, borderColor: O }
                        : { backgroundColor: C.track, borderColor: C.track },
                    ]}
                  >
                    <Text style={[s.chipText, { color: active ? '#fff' : C.label }]}>
                      {opt.title}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* ── Calories ────────────────────────────────────────── */}
        <View style={s.section}>
          <Text style={[s.sectionLabel, { color: C.secondary }]}>Calories</Text>
          <View style={[s.calsBox, { backgroundColor: C.track }]}>
            <TextInput
              value={calories}
              onChangeText={(t) => setCalories(sanitizeNumericInput(t))}
              keyboardType="number-pad"
              placeholder="e.g. 430"
              placeholderTextColor={C.secondary}
              style={[s.calsInput, { color: C.label }]}
            />
            <Text style={[s.calsUnit, { color: C.secondary }]}>kcal</Text>
          </View>
        </View>

        {/* ── Macros ──────────────────────────────────────────── */}
        <View style={s.section}>
          <View style={s.macrosHeader}>
            <Text style={[s.sectionLabel, { color: C.secondary }]}>Macros (grams)</Text>
            <Text style={[s.optionalText, { color: C.secondary }]}>Optional</Text>
          </View>
          <View style={s.macroGrid}>
            <MacroCell
              dot={P.protein}
              label="Protein"
              value={protein}
              onChange={setProtein}
              P={P}
            />
            <MacroCell
              dot={P.carbs}
              label="Carbs"
              value={carbs}
              onChange={setCarbs}
              P={P}
            />
            <MacroCell
              dot={P.fat}
              label="Fat"
              value={fat}
              onChange={setFat}
              P={P}
            />
          </View>
        </View>
      </ScrollView>

      {/* ── Footer ─────────────────────────────────────────────── */}
      <View style={s.footer}>
        <Pressable
          onPress={() => void submit()}
          disabled={phase !== "idle" || !hasChanges}
          accessibilityRole="button"
          accessibilityLabel={phase === "saved" ? "Saved" : isEditing ? "Save changes" : "Add meal"}
          accessibilityState={{ busy: phase === "saving", disabled: !hasChanges }}
        >
          {({ pressed }) => (
            <Animated.View
              style={[
                s.submitBtn,
                {
                  backgroundColor: savedAnim.interpolate({ inputRange: [0, 1], outputRange: [C.btn, O] }),
                  transform: [{ scale: pressed && phase === "idle" ? 0.98 : 1 }],
                  opacity: canSave ? 1 : 0.35,
                },
              ]}
            >
              {phase === "saved" ? (
                <View style={s.savedRow}>
                  <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                  <Text style={[s.submitText, { color: "#FFFFFF" }]}>Saved</Text>
                </View>
              ) : phase === "saving" ? (
                <ActivityIndicator color={C.btnText} size="small" />
              ) : (
                <Text style={[s.submitText, { color: C.btnText }]}>
                  {isEditing ? 'Save changes' : 'Add meal'}
                </Text>
              )}
            </Animated.View>
          )}
        </Pressable>
      </View>
    </AppModal>
  );
}

// ── MacroCell ─────────────────────────────────────────────────────────────────

function MacroCell({
  dot, label, value, onChange, P,
}: {
  dot: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  P: ReturnType<typeof usePalette>;
}) {
  const C = sheetColors(P.isDark);
  return (
    <View style={[s.macroCell, { backgroundColor: C.track }]}>
      <View style={s.macroCellHeader}>
        <View style={[s.macroDot, { backgroundColor: dot }]} />
        <Text style={[s.macroCellLabel, { color: C.secondary }]}>{label}</Text>
      </View>
      <View style={s.macroCellRow}>
        <TextInput
          value={value}
          onChangeText={(t) => onChange(sanitizeNumericInput(t))}
          keyboardType="decimal-pad"
          placeholder="0"
          placeholderTextColor={C.secondary}
          style={[s.macroCellInput, { color: C.label }]}
        />
        <Text style={[s.macroCellUnit, { color: C.secondary }]}>g</Text>
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingBottom:     20,
    gap:               20,
  },

  heroImage: {
    width:        168,
    height:       168,
    borderRadius: 24,
    alignSelf:    'center',
  },

  // Header
  header: {
    flexDirection:  'row',
    alignItems:     'flex-start',
    paddingTop:     4,
  },
  // System font throughout, same scale as the weigh-in sheet.
  eyebrow: {
    fontSize:      15,
    fontWeight:    '500',
    marginBottom:  2,
  },
  title: {
    fontSize:      32,
    fontWeight:    '600',
    letterSpacing: -1,
    lineHeight:    37,
  },
  closeBtn: {
    width:           36,
    height:          36,
    borderRadius:    18,
    alignItems:      'center',
    justifyContent:  'center',
    marginTop:       4,
  },

  // Sections
  section: {
    gap: 10,
  },
  sectionLabel: {
    fontSize:   15,
    fontWeight: '500',
  },

  // Text input (meal name)
  textInput: {
    height:            54,
    borderRadius:      16,
    paddingHorizontal: 16,
    fontSize:          17,
    fontWeight:        '500',
  },

  // Meal type chips
  presetChip: {
    alignSelf:         'flex-start',
    borderWidth:       1,
    borderRadius:      999,
    paddingHorizontal: 14,
    paddingVertical:   8,
  },
  presetChipText: {
    fontSize:   15,
    fontWeight: '600',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap:      'wrap',
    gap:           8,
  },
  chip: {
    borderRadius:      999,
    paddingHorizontal: 16,
    paddingVertical:   10,
  },
  chipText: {
    fontSize:   15,
    fontWeight: '500',
  },

  // Calories
  calsBox: {
    flexDirection:     'row',
    alignItems:        'center',
    borderRadius:      16,
    paddingHorizontal: 16,
    paddingVertical:   10,
    gap:               8,
  },
  calsInput: {
    flex:          1,
    fontSize:      36,
    fontWeight:    '600',
    letterSpacing: -1.2,
    fontVariant:   ['tabular-nums'],
    padding:       0,
  },
  calsUnit: {
    fontSize:   17,
    fontWeight: '500',
  },

  // Macros
  macrosHeader: {
    flexDirection:  'row',
    justifyContent: 'space-between',
    alignItems:     'center',
  },
  optionalText: {
    fontSize:   13,
    fontWeight: '400',
  },
  macroGrid: {
    flexDirection: 'row',
    gap:           10,
  },
  macroCell: {
    flex:          1,
    borderRadius:  16,
    padding:       12,
    gap:           6,
  },
  macroCellHeader: {
    flexDirection: 'row',
    alignItems:    'center',
    gap:           6,
  },
  macroDot: {
    width:        7,
    height:       7,
    borderRadius: 3.5,
  },
  macroCellLabel: {
    fontSize:   13,
    fontWeight: '500',
  },
  macroCellRow: {
    flexDirection: 'row',
    alignItems:    'baseline',
    gap:           4,
  },
  macroCellInput: {
    flex:          1,
    fontSize:      26,
    fontWeight:    '600',
    letterSpacing: -0.8,
    fontVariant:   ['tabular-nums'],
    padding:       0,
  },
  macroCellUnit: {
    fontSize:   15,
    fontWeight: '500',
  },

  // Footer: one black pill, like the weigh-in sheet's Save button.
  footer: {
    paddingHorizontal: 20,
    paddingTop:        12,
    paddingBottom:     12,
  },
  submitBtn: {
    height:         56,
    borderRadius:   28,
    alignItems:     'center',
    justifyContent: 'center',
  },
  savedRow: {
    flexDirection: 'row',
    alignItems:    'center',
    gap:           6,
  },
  submitText: {
    fontSize:      17,
    fontWeight:    '700',
    letterSpacing: -0.2,
  },
});
