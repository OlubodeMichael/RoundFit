import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, Pressable, Switch,
  Animated, Easing, ScrollView, ActivityIndicator,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';

import { AppModal } from '@/components/ui/AppModal';
import { useCheckin } from '@/hooks/use-checkin';
import type { EnergyLevel } from '@/hooks/use-checkin';
import { EnergySlider } from '@/components/checkin/EnergySlider';
import { usePalette } from '@/lib/log-theme';
import { useTheme } from '@/hooks/use-theme';
import { getLocalDateString } from '@/utils/date';

// ── Data ───────────────────────────────────────────────────────────────────

const SLEEP_OPTIONS = [
  { value: 1, label: 'Poor',  fill: 0.00 },
  { value: 2, label: 'Light', fill: 0.25 },
  { value: 3, label: 'OK',    fill: 0.50 },
  { value: 4, label: 'Good',  fill: 0.75 },
  { value: 5, label: 'Great', fill: 1.00 },
] as const;

// 1 to 10 on screen; check-ins still store low / medium / high (readiness, RIS
// and pattern logic are built on those three), via energyBucket().
const ENERGY_CAPTIONS = ['Drained', 'Very low', 'Low', 'Meh', 'Okay', 'Decent', 'Good', 'Strong', 'Great', 'Charged'];
const ENERGY_OPTIONS = ENERGY_CAPTIONS.map((caption, i) => ({
  value: i + 1,
  label: String(i + 1),
  caption,
}));

function energyBucket(score: number): EnergyLevel {
  if (score <= 3) return 'low';
  if (score <= 7) return 'medium';
  return 'high';
}

const O = '#F97316';

function getDayName() {
  return new Date().toLocaleDateString('en-US', { weekday: 'long' });
}

function greetingIcon(): React.ComponentProps<typeof Ionicons>['name'] {
  const h = new Date().getHours();
  if (h < 12) return 'sunny';
  if (h < 17) return 'partly-sunny';
  return 'moon';
}

function greetingBadgeLabel() {
  const h = new Date().getHours();
  if (h < 12) return 'Morning check-in';
  if (h < 17) return 'Afternoon check-in';
  return 'Evening check-in';
}

/** Same surfaces and text colours as the weigh-in sheet (WeighInSheet.tsx). */
function sheetColors(isDark: boolean) {
  return isDark
    ? { track: '#2C2C2E', raised: '#3A3A3C', label: '#FFFFFF', secondary: 'rgba(235,235,245,0.6)', btn: '#FFFFFF', btnText: '#000000' }
    : { track: '#F2F2F7', raised: '#FFFFFF', label: '#000000', secondary: 'rgba(60,60,67,0.6)', btn: '#000000', btnText: '#FFFFFF' };
}

function todayLong() {
  const now = new Date();
  const date = now.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  let h = now.getHours();
  const m = now.getMinutes().toString().padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${date} · ${h}:${m} ${ampm}`;
}

// ── Circle-fill sleep icon ─────────────────────────────────────────────────

function SleepCircle({ fill, active }: { fill: number; active: boolean }) {
  const SIZE  = 18;
  const color = active ? '#FFFFFF' : '#999999';
  if (fill >= 1) {
    return <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, backgroundColor: color }} />;
  }
  return (
    <View style={{
      width: SIZE, height: SIZE, borderRadius: SIZE / 2,
      borderWidth: 1.5, borderColor: color, overflow: 'hidden',
      backgroundColor: 'transparent',
    }}>
      {fill > 0 && (
        <View style={{
          position: 'absolute', right: 0, top: 0, bottom: 0,
          width: `${fill * 100}%`, backgroundColor: color,
        }} />
      )}
    </View>
  );
}

// ── Main modal ─────────────────────────────────────────────────────────────

interface Props {
  visible: boolean;
  onClose: () => void;
  /**
   * Dev preview (Settings > Dev): always shows the full flow, even if today is
   * already checked in, and never saves or skips anything on the server.
   */
  preview?: boolean;
}

export function CheckinModal({ visible, onClose, preview = false }: Props) {
  const P              = usePalette();
  const { isDark }     = useTheme();
  const checkin        = useCheckin();
  const { submitMorningCheckin, skipCheckin } = checkin;
  const hasCheckedInToday = preview ? false : checkin.hasCheckedInToday;
  const C = sheetColors(isDark);

  const [sleepQuality,   setSleepQuality]   = useState<number | null>(null);
  const [energyScore,    setEnergyScore]    = useState<number | null>(null);
  const energyLevel = energyScore === null ? null : energyBucket(energyScore);
  const [plannedWorkout, setPlannedWorkout] = useState(false);
  const [isSaving,       setIsSaving]       = useState(false);
  const [saved,          setSaved]          = useState(false);

  const anim0 = useRef(new Animated.Value(0)).current;
  const anim1 = useRef(new Animated.Value(0)).current;
  const anim2 = useRef(new Animated.Value(0)).current;
  const anim3 = useRef(new Animated.Value(0)).current;
  const anim4 = useRef(new Animated.Value(0)).current;

  const sleepScales = useRef(SLEEP_OPTIONS.map(() => new Animated.Value(1))).current;

  // Log check-in button: spinner while saving, then morphs to orange "Saved"
  // (same beat as the weigh-in sheet's green "Saved") before the success view.
  const savedAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(savedAnim, {
      toValue: saved ? 1 : 0,
      duration: saved ? 280 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [saved, savedAnim]);
  const submitBg = savedAnim.interpolate({ inputRange: [0, 1], outputRange: [C.btn, O] });

  const todayStr  = getLocalDateString();
  const canSubmit = sleepQuality !== null && energyLevel !== null && !isSaving && !saved;

  useEffect(() => {
    if (!visible) return;
    setSleepQuality(null); setEnergyScore(null); setPlannedWorkout(false);
    setIsSaving(false); setSaved(false);
    [anim0, anim1, anim2, anim3, anim4].forEach((a) => a.setValue(0));

    Animated.sequence([
      Animated.delay(80),
      Animated.stagger(55, [anim0, anim1, anim2, anim3, anim4].map((a) =>
        Animated.timing(a, { toValue: 1, duration: 340, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      )),
    ]).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  function fadeUp(a: Animated.Value) {
    return {
      opacity:   a,
      transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
    };
  }

  const handleSleepSelect = (value: number) => {
    setSleepQuality(value);
    void Haptics.selectionAsync();
    const i = value - 1;
    Animated.sequence([
      Animated.timing(sleepScales[i], { toValue: 1.06, duration: 110, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.spring(sleepScales[i], { toValue: 1, stiffness: 260, damping: 22, mass: 1, useNativeDriver: true }),
    ]).start();
  };

  const handleWorkoutToggle = () => {
    setPlannedWorkout((v) => !v);
    void Haptics.selectionAsync();
  };

  const handleSubmit = useCallback(async () => {
    if (hasCheckedInToday || !canSubmit || sleepQuality === null || energyLevel === null) return;
    setIsSaving(true);
    try {
      if (preview) {
        await new Promise((r) => setTimeout(r, 1400));
      } else {
        await submitMorningCheckin({
          date: todayStr, sleep_quality: sleepQuality,
          energy_level: energyLevel, planned_workout: plannedWorkout,
        });
      }
    } catch {
      setIsSaving(false);
      onClose();
      return;
    }
    // Show the orange "Saved" for a beat, then close (no success screen).
    setIsSaving(false);
    setSaved(true);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await new Promise((r) => setTimeout(r, 900));
    onClose();
  }, [preview, hasCheckedInToday, canSubmit, sleepQuality, energyLevel, plannedWorkout, todayStr, submitMorningCheckin, onClose]);

  const handleSkip = useCallback(async () => {
    if (hasCheckedInToday || preview) {
      onClose();
      return;
    }
    try { await skipCheckin(todayStr); } catch { /* best-effort */ }
    onClose();
  }, [preview, hasCheckedInToday, skipCheckin, todayStr, onClose]);

  const selectedSleepLabel  = sleepQuality ? SLEEP_OPTIONS[sleepQuality - 1].label : null;

  return (
    <AppModal visible={visible} onClose={onClose} sheetHeight={0.76} openAnimation="ease" surface="solid">
      <View style={s.body}>

        {(
          <View style={s.form}>
            <ScrollView
              style={s.scroll}
              contentContainerStyle={s.scrollContent}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* ── Header ─────────────────────────────────── */}
              <Animated.View style={[s.header, fadeUp(anim0)]}>
                <View style={[s.badge, { backgroundColor: P.caloriesSoft }]}>
                  <Ionicons name={greetingIcon()} size={11} color={P.calories} />
                  <Text style={[s.badgeText, { color: P.calories }]}>{greetingBadgeLabel()}</Text>
                </View>
                <Text style={[s.titleLine1, { color: C.label }]}>{"How's your"}</Text>
                <Text style={[s.titleLine2, { color: C.secondary }]}>{getDayName()} starting?</Text>
                <Text style={[s.titleDate, { color: C.secondary }]}>{todayLong()}</Text>
              </Animated.View>

              {/* ── Sleep quality ───────────────────────────── */}
              <Animated.View style={fadeUp(anim1)}>
                <View style={s.sectionRow}>
                  <Text style={[s.sectionLabel, { color: C.secondary }]}>How did you sleep?</Text>
                  {selectedSleepLabel && (
                    <Text style={[s.sectionValue, { color: C.label }]}>{selectedSleepLabel}</Text>
                  )}
                </View>
                <View style={s.sleepRow}>
                  {SLEEP_OPTIONS.map((opt, idx) => {
                    const active = sleepQuality === opt.value;
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => handleSleepSelect(opt.value)}
                        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1, alignItems: 'center', flex: 1 })}
                      >
                        <Animated.View style={[
                          s.sleepCell,
                          active
                            ? { backgroundColor: O, borderWidth: 0 }
                            : { backgroundColor: C.track },
                          { transform: [{ scale: sleepScales[idx] }] },
                        ]}>
                          <SleepCircle fill={opt.fill} active={active} />
                        </Animated.View>
                        <Text style={[
                          s.sleepCellLabel,
                          { color: active ? O : C.secondary },
                        ]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </Animated.View>

              {/* ── Energy level ────────────────────────────── */}
              <Animated.View style={[{ marginTop: 18 }, fadeUp(anim2)]}>
                <View style={s.sectionRow}>
                  <Text style={[s.sectionLabel, { color: C.secondary }]}>Energy level</Text>
                </View>
                <EnergySlider
                  options={ENERGY_OPTIONS}
                  value={energyScore}
                  onChange={setEnergyScore}
                  accent={O}
                  track={C.track}
                  muted={C.secondary}
                  dot={isDark ? 'rgba(235,235,245,0.3)' : 'rgba(60,60,67,0.25)'}
                />
              </Animated.View>

              {/* ── Planned workout ─────────────────────────── */}
              <Animated.View style={[{ marginTop: 12 }, fadeUp(anim3)]}>
                <Pressable
                  onPress={handleWorkoutToggle}
                  style={({ pressed }) => [
                    s.workoutRow,
                    { backgroundColor: C.track, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <View style={[s.workoutIconBox, { backgroundColor: C.raised }]}>
                    <Ionicons name="barbell-outline" size={16} color={plannedWorkout ? O : C.secondary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.workoutLabel, { color: C.label }]}>Planning a workout today</Text>
                    <Text style={[s.workoutSub, { color: C.secondary }]}>
                      {plannedWorkout ? "We'll save a slot for it" : 'Tap to plan ahead'}
                    </Text>
                  </View>
                  <Switch
                    value={plannedWorkout}
                    onValueChange={handleWorkoutToggle}
                    trackColor={{ false: isDark ? '#3A3A3C' : '#E5E5EA', true: O }}
                    thumbColor="#FFFFFF"
                    ios_backgroundColor={isDark ? '#3A3A3C' : '#E5E5EA'}
                  />
                </Pressable>
              </Animated.View>
            </ScrollView>

            {/* ── Submit (fixed footer) ───────────────────── */}
            <Animated.View
              style={[
                s.footer,
                fadeUp(anim4),
              ]}
            >
              <Pressable
                onPress={canSubmit ? handleSubmit : undefined}
                disabled={!canSubmit}
                accessibilityRole="button"
                accessibilityLabel={saved ? 'Saved' : isSaving ? 'Saving check-in' : 'Log check-in'}
                accessibilityState={{ disabled: !canSubmit, busy: isSaving }}
              >
                {({ pressed }) => (
                  <Animated.View
                    style={[
                      s.submitBtn,
                      {
                        backgroundColor: canSubmit || isSaving || saved ? submitBg : C.track,
                        transform: [{ scale: pressed && canSubmit ? 0.98 : 1 }],
                      },
                    ]}
                  >
                    {saved ? (
                      <>
                        <Ionicons name="checkmark" size={18} color="#FFFFFF" />
                        <Text style={[s.submitText, { color: '#FFFFFF' }]}>Saved</Text>
                      </>
                    ) : isSaving ? (
                      <ActivityIndicator color={C.btnText} size="small" />
                    ) : (
                      <Text style={[s.submitText, { color: canSubmit ? C.btnText : C.secondary }]}>
                        Log check-in
                      </Text>
                    )}
                  </Animated.View>
                )}
              </Pressable>

              <Pressable
                onPress={handleSkip}
                style={({ pressed }) => [s.skipBtn, { opacity: pressed ? 0.4 : 1 }]}
              >
                <Text style={[s.skipText, { color: C.secondary }]}>Skip today</Text>
              </Pressable>
            </Animated.View>
          </View>
        )}
      </View>
    </AppModal>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  body: {
    flex:              1,
    paddingHorizontal: 22,
    paddingTop:        4,
  },
  form: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 12,
  },
  footer: {
    paddingTop:     12,
    // Must exceed fadeUp's 16pt entrance translate. The sheet clips to its
    // rounded bounds, so with less headroom "Skip today" is cut through by the
    // bottom edge for the whole animation — and sits flush against it at rest.
    paddingBottom:  20,
  },

  // Header
  header:     { marginBottom: 20 },
  // System font throughout, same scale as the weigh-in sheet.
  badge:      { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, marginBottom: 12 },
  badgeText:  { fontSize: 14, fontWeight: '600' },
  titleLine1: { fontSize: 32, fontWeight: '600', letterSpacing: -1, lineHeight: 37 },
  titleLine2: { fontSize: 32, fontWeight: '600', letterSpacing: -1, lineHeight: 37, marginBottom: 6 },
  titleDate:  { fontSize: 15, fontWeight: '500' },

  // Section label row
  sectionRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionLabel: { fontSize: 15, fontWeight: '500' },
  sectionValue: { fontSize: 15, fontWeight: '600' },

  // Sleep quality
  // Smaller than the column so the select pop has room and never clips.
  sleepRow:      { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  sleepCell:     { width: '82%', aspectRatio: 1, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  sleepCellLabel: { fontSize: 12, fontWeight: '500', marginTop: 6 },


  // Workout toggle
  workoutRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, paddingHorizontal: 14,
    borderRadius: 18,
  },
  workoutIconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  workoutLabel:   { fontSize: 16, fontWeight: '600' },
  workoutSub:     { fontSize: 13, fontWeight: '400', marginTop: 2 },

  // Submit
  submitBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, height: 56, borderRadius: 28,
  },
  submitText: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2, color: '#fff' },
  skipBtn:    { alignItems: 'center', paddingVertical: 12, marginTop: 2 },
  // `textDim`, not `textFaint`: this is an action, and on the light glass
  // surface textFaint (#A1A1AA) lands around 2.2:1 contrast — unreadable.
  skipText:   { fontSize: 15, fontWeight: '500' },
});
