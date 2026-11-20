import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  ArrowRight,
  Camera,
  Check,
  Info,
  Pencil,
  ScanSearch,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react-native';

import { useFood } from '@/hooks/use-food';
import type { PhotoPreview } from '@/context/food-context';
import { ZeroCaloriesError } from '@/context/food-context';
import {
  ManualMealInputModal,
  type MealLabel,
  type ManualMealInput,
} from '@/components/log/ManualMealInputModal';
import { MEAL_OPTIONS, guessMealLabel } from '@/components/log/MealLabelPicker';
import { usePalette, type Palette } from '@/lib/log-theme';
import { useToast } from '@/components/ui/Toast';

/**
 * Photo → AI nutrition estimate → review → log.
 *
 * Full-screen: the photo is the hero, a solid sheet carries the state. Only data
 * the AI actually returns is shown (name, calories, macros); there is no invented
 * confidence score or portion weight, and the result is labelled as an estimate
 * the user can edit.
 */

type Status = 'analyzing' | 'review' | 'error' | 'retry';

const SHEET_RADIUS = 28;
const SHEET_OVERLAP = 28;

const ANALYZE_STEPS = ['Identifying the food', 'Estimating the portion', 'Calculating nutrition'];

function formatTime(): string {
  const now = new Date();
  let h = now.getHours();
  const m = now.getMinutes().toString().padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function splitFoodName(name: string): { main: string; sub: string | null } {
  const lower = name.toLowerCase();
  for (const w of [' with ', ' & ', ' - ']) {
    const idx = lower.indexOf(w);
    if (idx > 0) return { main: name.slice(0, idx), sub: name.slice(idx + w.length) };
  }
  return { main: name, sub: null };
}

interface Props {
  visible:     boolean;
  imageUri:    string;
  base64Image: string;
  onClose:     () => void;
  onRetry?:    () => void;
}

// ── Photo overlays ───────────────────────────────────────────────────────────

/** Rounded viewfinder corners and a soft sweeping band while the AI works. */
function ScanFrame({ height, color }: { height: number; color: string }) {
  const sweep = useRef(new Animated.Value(0)).current;
  const BAND = 90;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(sweep, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
        Animated.timing(sweep, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const inset = 28;
  const frameH = height - inset * 2 - SHEET_OVERLAP;
  const translateY = sweep.interpolate({ inputRange: [0, 1], outputRange: [-BAND / 2, frameH - BAND / 2] });

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { padding: inset, paddingBottom: inset + SHEET_OVERLAP }]}>
      <View style={{ flex: 1 }}>
        <View style={[sf.corner, sf.tl, { borderColor: color }]} />
        <View style={[sf.corner, sf.tr, { borderColor: color }]} />
        <View style={[sf.corner, sf.bl, { borderColor: color }]} />
        <View style={[sf.corner, sf.br, { borderColor: color }]} />
        <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 18 }]}>
          <Animated.View style={{ height: BAND, transform: [{ translateY }] }}>
            <LinearGradient
              colors={['transparent', `${color}55`, 'transparent']}
              style={StyleSheet.absoluteFill}
            />
            <View style={{ position: 'absolute', top: BAND / 2 - 1, left: 12, right: 12, height: 2, borderRadius: 1, backgroundColor: color, opacity: 0.9 }} />
          </Animated.View>
        </View>
      </View>
    </View>
  );
}

const CORNER = 30;
const sf = StyleSheet.create({
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderWidth: 3 },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 18 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 18 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 18 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 18 },
});

// ── Analyzing panel ──────────────────────────────────────────────────────────

function Skeleton({ style, P }: { style: object; P: Palette }) {
  const pulse = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View style={[{ backgroundColor: P.sunken, borderRadius: 12, opacity: pulse }, style]} />;
}

function AnalyzingPanel({ P }: { P: Palette }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    // Purely visual pacing; the last step stays active until the result arrives.
    const id = setInterval(() => setActive((i) => Math.min(i + 1, ANALYZE_STEPS.length - 1)), 1400);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={s.analyzing}>
      <View style={s.analyzingHead}>
        <View style={[s.analyzingIcon, { backgroundColor: P.caloriesSoft }]}>
          <ScanSearch size={20} color={P.calories} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.stateTitle, { color: P.text }]}>Analyzing your meal</Text>
          <Text style={[s.stateBody, { color: P.textFaint }]}>This takes a few seconds</Text>
        </View>
      </View>

      <View style={{ gap: 12, marginTop: 22 }}>
        {ANALYZE_STEPS.map((label, i) => {
          const done = i < active;
          const current = i === active;
          return (
            <View key={label} style={s.stepRow}>
              <View
                style={[
                  s.stepDot,
                  done && { backgroundColor: P.calories, borderColor: P.calories },
                  current && { borderColor: P.calories },
                  !done && !current && { borderColor: P.cardEdge },
                ]}
              >
                {done && <Check size={11} color="#FFF" strokeWidth={3.2} />}
                {current && <View style={[s.stepDotInner, { backgroundColor: P.calories }]} />}
              </View>
              <Text style={[s.stepLabel, { color: done || current ? P.text : P.textFaint, fontWeight: current ? '700' : '500' }]}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={{ marginTop: 28, gap: 12 }}>
        <Skeleton P={P} style={{ height: 92 }} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Skeleton P={P} style={{ flex: 1, height: 74 }} />
          <Skeleton P={P} style={{ flex: 1, height: 74 }} />
          <Skeleton P={P} style={{ flex: 1, height: 74 }} />
        </View>
      </View>
    </View>
  );
}

// ── Review pieces ────────────────────────────────────────────────────────────

/** Share of the daily calorie budget as a ring. */
function BudgetRing({ pct, P }: { pct: number; P: Palette }) {
  const size = 64;
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const shown = Math.max(0, Math.min(pct, 100));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={P.caloriesTrack} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={P.calories}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          strokeDashoffset={c * (1 - shown / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <Text style={[s.ringPct, { color: P.text }]}>{pct}%</Text>
    </View>
  );
}

function MacroTile({
  label,
  grams,
  kcal,
  share,
  color,
  soft,
  P,
}: {
  label: string;
  grams: number;
  kcal: number;
  share: number;
  color: string;
  soft: string;
  P: Palette;
}) {
  return (
    <View style={[s.macroTile, { backgroundColor: P.sunken, borderColor: P.cardEdge }]}>
      <Text style={[s.macroLabel, { color: P.textFaint }]}>{label}</Text>
      <Text style={[s.macroGrams, { color: P.text }]}>
        {grams}
        <Text style={[s.macroUnit, { color: P.textFaint }]}> g</Text>
      </Text>
      <View style={[s.macroTrack, { backgroundColor: soft }]}>
        <View style={[s.macroFill, { backgroundColor: color, width: `${Math.round(share * 100)}%` }]} />
      </View>
      <Text style={[s.macroKcal, { color: P.textFaint }]}>{kcal} kcal</Text>
    </View>
  );
}

function MealChips({ value, onChange, P }: { value: MealLabel; onChange: (v: MealLabel) => void; P: Palette }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.chipsScroll}
      contentContainerStyle={s.chipsContent}
    >
      {MEAL_OPTIONS.map((m) => {
        const active = m.id === value;
        return (
          <Pressable
            key={m.id}
            onPress={() => onChange(m.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              s.chip,
              {
                backgroundColor: active ? P.text : P.sunken,
                borderColor: active ? P.text : P.cardEdge,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons name={m.icon} size={14} color={active ? P.card : P.textDim} />
            <Text style={[s.chipText, { color: active ? P.card : P.text }]}>{m.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function PhotoAnalysisModal({ visible, imageUri, base64Image, onClose, onRetry }: Props) {
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const P = usePalette();
  const { previewPhoto, addMeal, uploadMealPhoto, mealGoal } = useFood();
  const toast = useToast();

  const imageH = Math.round(screenH * 0.42);

  const [status, setStatus] = useState<Status>('analyzing');
  const [isSaving, setIsSaving] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [logTime, setLogTime] = useState('');
  // Public URL of the uploaded photo, set in the background while the AI
  // analyses, so it's ready by the time the user taps "Add".
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);

  const [editName, setEditName] = useState('');
  const [editMeal, setEditMeal] = useState<MealLabel>(guessMealLabel());
  const [editCals, setEditCals] = useState('');
  const [editProtein, setEditProtein] = useState('');
  const [editCarbs, setEditCarbs] = useState('');
  const [editFat, setEditFat] = useState('');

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
      setStatus('analyzing');
      setIsSaving(false);
      setEditVisible(false);
      setUploadedImageUrl(null);
      reveal.setValue(0);
      return;
    }
    let cancelled = false;

    // Upload the photo in the background (resized + EXIF-stripped) so its URL is
    // ready when the user logs. Failure is non-fatal; the meal still logs.
    (async () => {
      try {
        const resized = await manipulateAsync(
          imageUri,
          [{ resize: { width: 1080 } }],
          { compress: 0.7, format: SaveFormat.JPEG, base64: true },
        );
        if (cancelled || !resized.base64) return;
        const url = await uploadMealPhoto(resized.base64);
        if (!cancelled && url) setUploadedImageUrl(url);
      } catch {
        // ignore: logging proceeds without a photo
      }
    })();

    (async () => {
      try {
        const preview = await previewPhoto(base64Image);
        if (cancelled) return;
        if (!preview) { setStatus('error'); return; }
        populate(preview);
        setStatus('review');
      } catch (err) {
        if (cancelled) return;
        setStatus(err instanceof ZeroCaloriesError ? 'retry' : 'error');
      }
    })();
    return () => { cancelled = true; };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fade/slide the result in when it arrives.
  useEffect(() => {
    if (status === 'analyzing') return;
    reveal.setValue(0);
    Animated.timing(reveal, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [status, reveal]);

  const handleAddToLog = async () => {
    setIsSaving(true);
    try {
      await addMeal({
        name:     editName.trim() || 'Meal',
        label:    editMeal,
        calories: parseInt(editCals,    10) || 0,
        protein:  parseInt(editProtein, 10) || undefined,
        carbs:    parseInt(editCarbs,   10) || undefined,
        fat:      parseInt(editFat,     10) || undefined,
      }, uploadedImageUrl ?? undefined);
      toast.success('Food logged', editName.trim() || 'Meal');
      onClose();
    } catch {
      toast.error('Failed to log', 'Please try again.');
      setIsSaving(false);
    }
  };

  // Edits made in the shared ManualMealInputModal flow back into the review
  // state. Meal type stays controlled by the chips here (the edit modal is opened
  // with a fixed `presetLabel`), so `editMeal` is kept as-is.
  const applyEdits = (entry: ManualMealInput) => {
    setEditName(entry.name);
    setEditCals(String(entry.calories));
    setEditProtein(entry.protein != null ? String(entry.protein) : '');
    setEditCarbs(entry.carbs   != null ? String(entry.carbs)   : '');
    setEditFat(entry.fat       != null ? String(entry.fat)     : '');
  };

  const retake = () => { onClose(); onRetry?.(); };

  const cals    = parseInt(editCals,    10) || 0;
  const protein = parseInt(editProtein, 10) || 0;
  const fat     = parseInt(editFat,     10) || 0;
  const carbs   = parseInt(editCarbs,   10) || 0;
  const hasMacros = protein > 0 || fat > 0 || carbs > 0;
  const macroKcal = protein * 4 + fat * 9 + carbs * 4 || 1;
  const dailyPct  = mealGoal > 0 ? Math.round((cals / mealGoal) * 100) : 0;
  const { main: foodMain, sub: foodSub } = splitFoodName(editName || 'Meal');
  const mealName = MEAL_OPTIONS.find((m) => m.id === editMeal)?.label ?? 'log';

  const revealStyle = {
    opacity: reveal,
    transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="slide"
      onRequestClose={status !== 'analyzing' ? onClose : undefined}
    >
      <View style={[s.root, { backgroundColor: P.card }]}>
        {/* ── Photo hero ── */}
        <View style={{ height: imageH, backgroundColor: '#000' }}>
          <Image source={imageUri} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" />
          <LinearGradient
            colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']}
            style={[s.topShade, { height: insets.top + 90 }]}
            pointerEvents="none"
          />
          {status === 'analyzing' && (
            <>
              <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.22)' }]} pointerEvents="none" />
              <ScanFrame height={imageH} color={P.calories} />
            </>
          )}

          <View style={[s.topBar, { top: insets.top + 8 }]}>
            {status !== 'analyzing' ? (
              <Pressable
                onPress={onClose}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [s.roundBtn, { opacity: pressed ? 0.75 : 1 }]}
              >
                <X size={20} color="#FFF" strokeWidth={2.4} />
              </Pressable>
            ) : <View />}

            {status === 'review' && (
              <Pressable
                onPress={retake}
                accessibilityRole="button"
                style={({ pressed }) => [s.pillBtn, { opacity: pressed ? 0.75 : 1 }]}
              >
                <Camera size={15} color="#FFF" strokeWidth={2.2} />
                <Text style={s.pillBtnText}>Retake</Text>
              </Pressable>
            )}
          </View>
        </View>

        {/* ── Sheet ── */}
        <View style={[s.sheet, { backgroundColor: P.card }]}>
          {status === 'analyzing' && <AnalyzingPanel P={P} />}

          {status === 'review' && (
            <Animated.View style={[{ flex: 1 }, revealStyle]}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={s.reviewContent}
              >
                {/* Badge row */}
                <View style={s.badgeRow}>
                  <View style={[s.aiBadge, { backgroundColor: P.caloriesSoft }]}>
                    <Sparkles size={12} color={P.calories} strokeWidth={2.4} />
                    <Text style={[s.aiBadgeText, { color: P.calories }]}>AI estimate</Text>
                  </View>
                  <Text style={[s.timeText, { color: P.textFaint }]}>{logTime}</Text>
                </View>

                {/* Name + edit */}
                <View style={s.nameRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.foodMain, { color: P.text }]} numberOfLines={2}>{foodMain}</Text>
                    {foodSub ? (
                      <Text style={[s.foodSub, { color: P.textDim }]} numberOfLines={2}>with {foodSub}</Text>
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() => setEditVisible(true)}
                    accessibilityRole="button"
                    accessibilityLabel="Edit food and nutrition"
                    hitSlop={8}
                    style={({ pressed }) => [s.editBtn, { backgroundColor: P.sunken, borderColor: P.cardEdge, opacity: pressed ? 0.75 : 1 }]}
                  >
                    <Pencil size={14} color={P.text} strokeWidth={2.2} />
                    <Text style={[s.editText, { color: P.text }]}>Edit</Text>
                  </Pressable>
                </View>

                {/* Calories */}
                <View style={[s.calCard, { backgroundColor: P.sunken, borderColor: P.cardEdge }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.calLabel, { color: P.textFaint }]}>Calories</Text>
                    <View style={s.calNumRow}>
                      <Text style={[s.calNum, { color: P.text }]}>{cals.toLocaleString()}</Text>
                      <Text style={[s.calUnit, { color: P.textDim }]}>kcal</Text>
                    </View>
                  </View>
                  {dailyPct > 0 && (
                    <View style={s.ringWrap}>
                      <BudgetRing pct={dailyPct} P={P} />
                      <Text style={[s.ringCaption, { color: P.textFaint }]}>of daily{'\n'}budget</Text>
                    </View>
                  )}
                </View>

                {/* Macros */}
                {hasMacros && (
                  <View style={s.macroRow}>
                    <MacroTile label="Protein" grams={protein} kcal={protein * 4} share={(protein * 4) / macroKcal} color={P.protein} soft={P.proteinSoft} P={P} />
                    <MacroTile label="Carbs"   grams={carbs}   kcal={carbs * 4}   share={(carbs * 4) / macroKcal}   color={P.carbs}   soft={P.carbsSoft}   P={P} />
                    <MacroTile label="Fat"     grams={fat}     kcal={fat * 9}     share={(fat * 9) / macroKcal}     color={P.fat}     soft={P.fatSoft}     P={P} />
                  </View>
                )}

                {/* Meal */}
                <Text style={[s.sectionLabel, { color: P.textFaint }]}>Log as</Text>
                <MealChips value={editMeal} onChange={setEditMeal} P={P} />

                {/* Honesty note */}
                <View style={s.noteRow}>
                  <Info size={14} color={P.textFaint} strokeWidth={2} />
                  <Text style={[s.noteText, { color: P.textFaint }]}>
                    Estimated from your photo. Portions can be off, so tap Edit to adjust.
                  </Text>
                </View>
              </ScrollView>

              <View style={[s.footer, { borderTopColor: P.hair, paddingBottom: Math.max(insets.bottom, 14) }]}>
                <Pressable
                  onPress={onClose}
                  disabled={isSaving}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.secondaryBtn, { backgroundColor: P.sunken, borderColor: P.cardEdge, opacity: pressed ? 0.75 : 1 }]}
                >
                  <Text style={[s.secondaryText, { color: P.text }]}>Discard</Text>
                </Pressable>
                <Pressable
                  onPress={handleAddToLog}
                  disabled={isSaving}
                  accessibilityRole="button"
                  accessibilityState={{ busy: isSaving }}
                  style={({ pressed }) => [s.primaryBtn, { backgroundColor: P.calories, opacity: isSaving ? 0.6 : pressed ? 0.88 : 1 }]}
                >
                  <Text style={s.primaryText} numberOfLines={1}>
                    {isSaving ? 'Saving…' : `Add to ${mealName}`}
                  </Text>
                  {!isSaving && <ArrowRight size={18} color="#FFF" strokeWidth={2.4} />}
                </Pressable>
              </View>
            </Animated.View>
          )}

          {(status === 'retry' || status === 'error') && (
            <Animated.View style={[s.stateWrap, revealStyle, { paddingBottom: Math.max(insets.bottom, 14) }]}>
              <View style={s.stateCenter}>
                <View
                  style={[
                    s.stateIcon,
                    { backgroundColor: status === 'retry' ? P.caloriesSoft : P.dangerSoft },
                  ]}
                >
                  {status === 'retry'
                    ? <Camera size={28} color={P.calories} strokeWidth={2} />
                    : <TriangleAlert size={28} color={P.danger} strokeWidth={2} />}
                </View>
                <Text style={[s.stateTitleLg, { color: P.text }]}>
                  {status === 'retry' ? 'No food found' : 'Couldn’t analyze this photo'}
                </Text>
                <Text style={[s.stateBodyLg, { color: P.textDim }]}>
                  {status === 'retry'
                    ? 'Make sure the whole plate is in frame and well lit, then try again.'
                    : 'Something went wrong on our side. Try another photo or add the meal manually.'}
                </Text>
                {status === 'retry' && (
                  <View style={[s.tips, { backgroundColor: P.sunken, borderColor: P.cardEdge }]}>
                    {['Shoot from above, about an arm’s length away', 'Use daylight or a bright room', 'One plate or dish per photo'].map((tip) => (
                      <View key={tip} style={s.tipRow}>
                        <Check size={14} color={P.calories} strokeWidth={2.6} />
                        <Text style={[s.tipText, { color: P.text }]}>{tip}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <View style={s.stateActions}>
                <Pressable
                  onPress={retake}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.primaryBtn, s.fullBtn, { backgroundColor: P.calories, opacity: pressed ? 0.88 : 1 }]}
                >
                  <Camera size={18} color="#FFF" strokeWidth={2.2} />
                  <Text style={s.primaryText}>Retake photo</Text>
                </Pressable>
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  style={({ pressed }) => [s.textBtn, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Text style={[s.secondaryText, { color: P.textDim }]}>Close</Text>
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
            name:     editName,
            calories: cals,
            protein:  protein || undefined,
            carbs:    carbs || undefined,
            fat:      fat || undefined,
          }}
        />
      </View>
    </Modal>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1 },

  topShade: { position: 'absolute', top: 0, left: 0, right: 0 },
  topBar: {
    position: 'absolute', left: 16, right: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  roundBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center', justifyContent: 'center',
  },
  pillBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    height: 40, paddingHorizontal: 16, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  pillBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },

  sheet: {
    flex: 1,
    marginTop: -SHEET_OVERLAP,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    overflow: 'hidden',
  },

  // Analyzing
  analyzing:     { paddingHorizontal: 22, paddingTop: 26 },
  analyzingHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  analyzingIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stateTitle:    { fontFamily: 'Syne_700Bold', fontSize: 20, letterSpacing: -0.3 },
  stateBody:     { fontSize: 13, marginTop: 2 },
  stepRow:       { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepDot:       { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepDotInner:  { width: 8, height: 8, borderRadius: 4 },
  stepLabel:     { fontSize: 15, letterSpacing: -0.2 },

  // Review
  reviewContent: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 12 },
  badgeRow:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  aiBadge:       { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 26, borderRadius: 13 },
  aiBadgeText:   { fontSize: 12, fontWeight: '700' },
  timeText:      { fontSize: 13, fontWeight: '500' },

  nameRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 14, marginBottom: 18 },
  foodMain: { fontFamily: 'Syne_700Bold', fontSize: 28, letterSpacing: -0.7, lineHeight: 33 },
  foodSub:  { fontSize: 15, fontWeight: '500', marginTop: 4, lineHeight: 20 },
  editBtn:  {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, marginTop: 2,
  },
  editText: { fontSize: 14, fontWeight: '700' },

  calCard: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 20, borderWidth: 1, paddingHorizontal: 18, paddingVertical: 16, marginBottom: 10,
  },
  calLabel:   { fontSize: 13, fontWeight: '600', marginBottom: 2 },
  calNumRow:  { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  calNum:     { fontSize: 46, fontWeight: '800', letterSpacing: -2, lineHeight: 52 },
  calUnit:    { fontSize: 17, fontWeight: '600' },
  ringWrap:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ringPct:    { fontSize: 14, fontWeight: '800', letterSpacing: -0.3 },
  ringCaption:{ fontSize: 12, fontWeight: '500', lineHeight: 15 },

  macroRow:   { flexDirection: 'row', gap: 10, marginBottom: 22 },
  macroTile:  { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
  macroLabel: { fontSize: 12, fontWeight: '600' },
  macroGrams: { fontSize: 22, fontWeight: '800', letterSpacing: -0.6, marginTop: 4 },
  macroUnit:  { fontSize: 13, fontWeight: '600' },
  macroTrack: { height: 4, borderRadius: 2, overflow: 'hidden', marginTop: 10 },
  macroFill:  { height: 4, borderRadius: 2 },
  macroKcal:  { fontSize: 11, fontWeight: '500', marginTop: 6 },

  sectionLabel: { fontSize: 13, fontWeight: '600', marginBottom: 10 },
  chipsScroll:  { marginHorizontal: -22 },
  chipsContent: { paddingHorizontal: 22, gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 7,
    height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1,
  },
  chipText: { fontSize: 14, fontWeight: '600' },

  noteRow:  { flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 18 },
  noteText: { flex: 1, fontSize: 12, lineHeight: 17 },

  footer: {
    flexDirection: 'row', gap: 10,
    paddingHorizontal: 22, paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    flex: 2, height: 56, borderRadius: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingHorizontal: 16,
  },
  primaryText:   { color: '#FFF', fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  secondaryBtn:  { flex: 1, height: 56, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '700' },

  // Retry / error
  stateWrap:    { flex: 1, paddingHorizontal: 22, paddingTop: 28 },
  stateCenter:  { flex: 1, alignItems: 'center' },
  stateIcon:    { width: 64, height: 64, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  stateTitleLg: { fontFamily: 'Syne_700Bold', fontSize: 22, letterSpacing: -0.4, textAlign: 'center' },
  stateBodyLg:  { fontSize: 15, lineHeight: 21, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  tips:         { alignSelf: 'stretch', borderRadius: 16, borderWidth: 1, padding: 16, gap: 12, marginTop: 22 },
  tipRow:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tipText:      { flex: 1, fontSize: 14, lineHeight: 19 },
  stateActions: { gap: 4 },
  fullBtn:      { flex: 0, alignSelf: 'stretch' },
  textBtn:      { height: 48, alignItems: 'center', justifyContent: 'center' },
});
