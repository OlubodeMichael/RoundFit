import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useState } from 'react';
import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, sheetColors, useSheetColors } from '@/components/ui/sheet-kit';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/hooks/use-profile';
import { type UserProfile } from '@/context/auth-context';
import {
  convertBodyFieldsForUnitChange,
  formatHeightCmField,
  formatHeightImperialFields,
  formatWeightKgField,
  heightCmToStored,
  LB_PER_KG,
  parseWeightFieldToKg,
} from '@/utils/body-units';


function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function stepMetricCm(raw: string, dir: 1 | -1): string {
  let n = parseFloat(raw);
  if (Number.isNaN(n) || raw.trim() === '') {
    if (dir < 0) return '';
    n = 170;
  } else {
    n = clamp(n + dir, 50, 260);
  }
  return formatHeightCmField(n);
}

function stepMetricKg(raw: string, dir: 1 | -1): string {
  let n = parseFloat(raw);
  if (Number.isNaN(n) || raw.trim() === '') {
    if (dir < 0) return '';
    n = 65;
  } else {
    const next = Math.round((n + dir * 0.1) * 10) / 10;
    n = clamp(next, 25, 250);
  }
  return formatWeightKgField(n, 'metric');
}

function stepImperialLb(raw: string, dir: 1 | -1): string {
  const kg = parseWeightFieldToKg(raw, 'imperial');
  if (kg === undefined || raw.trim() === '') {
    if (dir < 0) return '';
    return formatWeightKgField(150 / LB_PER_KG, 'imperial');
  }
  const next = clamp(kg + dir / LB_PER_KG, 25, 250);
  return formatWeightKgField(next, 'imperial');
}

/** Total inches; min ~3′, max ~8′. */
function stepImperialHeightTotal(feetStr: string, inchesStr: string, inchDelta: number): { feet: string; inches: string } {
  const ft = parseInt(feetStr, 10);
  const inch = parseInt(inchesStr, 10);
  const f = Number.isNaN(ft) ? 0 : ft;
  const i = Number.isNaN(inch) ? 0 : inch;
  let total = f * 12 + i;
  const empty = feetStr.trim() === '' && inchesStr.trim() === '';

  if (empty) {
    if (inchDelta <= 0) return { feet: '', inches: '' };
    total = 67;
  } else {
    total = clamp(total + inchDelta, 36, 96);
  }
  return { feet: String(Math.floor(total / 12)), inches: String(total % 12) };
}

/** Large "scale card" with circular −/+ nudge buttons and a centred editable value. */
function MeasureCard({
  label,
  children,
  onIncrement,
  onDecrement,
  surface,
  lo,
  isDark,
}: {
  label:       string;
  children:    React.ReactNode;
  onIncrement: () => void;
  onDecrement: () => void;
  surface:     string;
  lo:          string;
  isDark:      boolean;
}) {
  const C = sheetColors(isDark);
  const btnBg = C.raised;
  return (
    <View style={[mc.card, { backgroundColor: surface }]}>
      <Text style={[mc.label, { color: C.secondary }]}>{label}</Text>
      <View style={mc.row}>
        <TouchableOpacity
          style={[mc.btn, { backgroundColor: btnBg }]}
          onPress={onDecrement}
          activeOpacity={0.6}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label.toLowerCase()}`}
        >
          <Ionicons name="remove" size={24} color={C.label} />
        </TouchableOpacity>
        <View style={mc.center}>
          {children}
          <View style={[mc.rule, { backgroundColor: C.accent }]} />
        </View>
        <TouchableOpacity
          style={[mc.btn, { backgroundColor: btnBg }]}
          onPress={onIncrement}
          activeOpacity={0.6}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label.toLowerCase()}`}
        >
          <Ionicons name="add" size={24} color={C.label} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export interface EditProfileModalProps {
  visible: boolean;
  onClose: () => void;
}

export function EditProfileModal({ visible, onClose }: EditProfileModalProps) {
  const { isDark } = useTheme();
  const { profile, updateProfile } = useProfile();

  const [saving, setSaving] = useState(false);

  const [name,          setName]          = useState(profile?.name           ?? '');
  const [age,           setAge]           = useState(String(profile?.age     ?? ''));
  const [sex,           setSex]           = useState<UserProfile['sex']>(profile?.sex ?? 'male');
  const initialUnit = profile?.unit ?? 'metric';
  const initialImperial = initialUnit === 'imperial' ? formatHeightImperialFields(profile?.heightCm) : { feet: '', inches: '' };
  const [unit, setUnit] = useState<UserProfile['unit']>(initialUnit);
  const [heightCm, setHeightCm] = useState(() =>
    initialUnit === 'metric' ? formatHeightCmField(profile?.heightCm) : '',
  );
  const [heightFeet, setHeightFeet] = useState(initialImperial.feet);
  const [heightInches, setHeightInches] = useState(initialImperial.inches);
  const [weightKg, setWeightKg] = useState(() =>
    formatWeightKgField(profile?.weightKg, initialUnit),
  );

  useEffect(() => {
    if (!visible || !profile) return;
    const unitVal = profile.unit ?? 'metric';
    const imperial = unitVal === 'imperial' ? formatHeightImperialFields(profile.heightCm) : { feet: '', inches: '' };
    setName(profile.name ?? '');
    setAge(String(profile.age ?? ''));
    setSex(profile.sex ?? 'male');
    setUnit(unitVal);
    setHeightCm(unitVal === 'metric' ? formatHeightCmField(profile.heightCm) : '');
    setHeightFeet(imperial.feet);
    setHeightInches(imperial.inches);
    setWeightKg(formatWeightKgField(profile.weightKg, unitVal));
  }, [visible, profile]);

  const C       = sheetColors(isDark);
  const surface = C.track;
  const hi      = C.label;
  const mid     = C.secondary;
  const lo      = C.hair;

  /**
   * True when at least one visible form value differs from what the server has.
   *
   * We compare *displayed* field strings (not re-parsed numbers) so that
   * display-rounding round-trips — e.g. 70 kg ⇄ "154 lb" ⇄ 69.85 kg — don't
   * falsely register as edits. Enum fields (sex / goal / activity / unit) and
   * text fields (name / age) are compared by value, with empty inputs treated
   * as "no change" since `handleSave` omits them from the patch.
   */
  const isDirty = useMemo(() => {
    if (!profile) return false;

    const nextName = name.trim();
    if (nextName && nextName !== profile.name) return true;

    const nextAge = age ? Number(age) : undefined;
    if (nextAge !== undefined && nextAge !== profile.age) return true;

    if (sex           !== profile.sex)           return true;
    if (unit          !== profile.unit)          return true;

    if (weightKg !== formatWeightKgField(profile.weightKg, unit)) return true;

    if (unit === 'imperial') {
      const current = formatHeightImperialFields(profile.heightCm);
      if (heightFeet !== current.feet || heightInches !== current.inches) return true;
    } else if (heightCm !== formatHeightCmField(profile.heightCm)) {
      return true;
    }

    return false;
  }, [
    profile, name, age, sex, unit,
    heightCm, heightFeet, heightInches, weightKg,
  ]);

  const canSave = isDirty && !saving;

  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      await updateProfile({
        name:          name.trim()  || undefined,
        age:           age          ? Number(age)      : undefined,
        sex,
        heightCm:      heightCmToStored(unit, heightCm, heightFeet, heightInches),
        weightKg:      parseWeightFieldToKg(weightKg, unit),
        unit,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Edit profile"
      sheetHeight="full"
      dismissGestureArea="sheet"
    >
      <ScrollView
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
      >
          {/* ── Personal ── */}
          <SectionLabel label="Personal" color={mid} />
          <View style={[s.group, { backgroundColor: surface }]}>
            <Row label="Name">
              <TextInput
                style={[s.input, { color: hi }]}
                value={name}
                onChangeText={setName}
                placeholder="Your name"
                placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                autoCapitalize="words"
                autoCorrect={false}
              />
            </Row>
            <Sep color={lo} />
            <Row label="Age">
              <TextInput
                style={[s.input, { color: hi }]}
                value={age}
                onChangeText={setAge}
                placeholder="—"
                placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                keyboardType="number-pad"
              />
            </Row>
            <Sep color={lo} />
            <Row label="Sex">
              <View style={s.segWrap}>
                {(['male', 'female'] as const).map(v => (
                  <TouchableOpacity
                    key={v}
                    onPress={() => setSex(v)}
                    activeOpacity={0.75}
                    style={[s.seg, { backgroundColor: sex === v ? C.accent : C.raised }]}
                  >
                    <Text style={[s.segText, { color: sex === v ? '#FFFFFF' : hi }]}>
                      {v.charAt(0).toUpperCase() + v.slice(1)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </Row>
          </View>

          {/* ── Body ── */}
          <SectionLabel label="Body" color={mid} />

          {/* Units segmented control */}
          <View style={[s.unitsSeg, { backgroundColor: surface }]}>
            {([
              { label: 'Metric',   sub: 'kg · cm',       value: 'metric'   },
              { label: 'Imperial', sub: 'lbs · ft · in',  value: 'imperial' },
            ] as const).map(opt => {
              const active = unit === opt.value;
              return (
                <TouchableOpacity
                  key={opt.value}
                  onPress={() => {
                    if (active) return;
                    const conv = convertBodyFieldsForUnitChange(unit, opt.value, {
                      heightCm, heightFeet, heightInches, weight: weightKg,
                    });
                    setHeightCm(conv.heightCm);
                    setHeightFeet(conv.heightFeet);
                    setHeightInches(conv.heightInches);
                    setWeightKg(conv.weight);
                    setUnit(opt.value);
                  }}
                  activeOpacity={0.75}
                  style={[
                    s.unitsPill,
                    active && { backgroundColor: C.raised },
                    active && { shadowColor: '#000', shadowOpacity: isDark ? 0.4 : 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
                  ]}
                >
                  <Text style={[s.unitsPillLabel, { color: active ? C.accent : mid }]}>
                    {opt.label}
                  </Text>
                  <Text style={[s.unitsPillSub, { color: mid }]}>
                    {opt.sub}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Height card */}
          <MeasureCard
            label="Height"
            surface={surface}
            lo={lo}
            isDark={isDark}
            onIncrement={() => {
              if (unit === 'imperial') {
                const r = stepImperialHeightTotal(heightFeet, heightInches, 1);
                setHeightFeet(r.feet); setHeightInches(r.inches);
              } else {
                setHeightCm(stepMetricCm(heightCm, 1));
              }
            }}
            onDecrement={() => {
              if (unit === 'imperial') {
                const r = stepImperialHeightTotal(heightFeet, heightInches, -1);
                setHeightFeet(r.feet); setHeightInches(r.inches);
              } else {
                setHeightCm(stepMetricCm(heightCm, -1));
              }
            }}
          >
            {unit === 'imperial' ? (
              <View style={mc.dualField}>
                <View style={mc.fieldGroup}>
                  <TextInput
                    style={[mc.value, { color: hi }]}
                    value={heightFeet}
                    onChangeText={setHeightFeet}
                    placeholder="—"
                    placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                    keyboardType="number-pad"
                  />
                  <Text style={[mc.unit, { color: mid }]}>ft</Text>
                </View>
                <View style={[mc.fieldDivider, { backgroundColor: lo }]} />
                <View style={mc.fieldGroup}>
                  <TextInput
                    style={[mc.value, { color: hi }]}
                    value={heightInches}
                    onChangeText={setHeightInches}
                    placeholder="—"
                    placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                    keyboardType="number-pad"
                  />
                  <Text style={[mc.unit, { color: mid }]}>in</Text>
                </View>
              </View>
            ) : (
              <View style={mc.fieldGroup}>
                <TextInput
                  style={[mc.value, { color: hi }]}
                  value={heightCm}
                  onChangeText={setHeightCm}
                  placeholder="—"
                  placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                  keyboardType="decimal-pad"
                />
                <Text style={[mc.unit, { color: mid }]}>cm</Text>
              </View>
            )}
          </MeasureCard>

          {/* Weight card */}
          <MeasureCard
            label="Weight"
            surface={surface}
            lo={lo}
            isDark={isDark}
            onIncrement={() => setWeightKg(unit === 'imperial' ? stepImperialLb(weightKg, 1)  : stepMetricKg(weightKg, 1))}
            onDecrement={() => setWeightKg(unit === 'imperial' ? stepImperialLb(weightKg, -1) : stepMetricKg(weightKg, -1))}
          >
            <View style={mc.fieldGroup}>
              <TextInput
                style={[mc.value, { color: hi }]}
                value={weightKg}
                onChangeText={setWeightKg}
                placeholder="—"
                placeholderTextColor={C.tertiary}
                selectionColor={C.accent}
                keyboardType={unit === 'imperial' ? 'number-pad' : 'decimal-pad'}
              />
              <Text style={[mc.unit, { color: mid }]}>{unit === 'imperial' ? 'lbs' : 'kg'}</Text>
            </View>
          </MeasureCard>

        </ScrollView>

      <View style={s.footer}>
        <SheetButton
          label="Save changes"
          onPress={handleSave}
          disabled={!canSave}
          loading={saving}
        />
      </View>
    </AppModal>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

function SectionLabel({ label, color }: { label: string; color: string }) {
  return <Text style={[s.sectionLabel, { color }]}>{label}</Text>;
}

function Sep({ color }: { color: string }) {
  return <View style={[s.sep, { backgroundColor: color }]} />;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const C = useSheetColors();
  return (
    <View style={s.row}>
      <Text style={[s.rowLabel, { color: C.label }]}>{label}</Text>
      {children}
    </View>
  );
}

// ── MeasureCard styles ──────────────────────────────────────────────────────

const mc = StyleSheet.create({
  rule: { height: 3, width: 72, borderRadius: 1.5, marginTop: 6, alignSelf: 'center' },
  card: {
    borderRadius:      20,
    paddingHorizontal: 20,
    paddingTop:        18,
    paddingBottom:     22,
  },
  label: {
    fontSize:      15,
    fontWeight:    '500',
    marginBottom:  12,
  },
  row: {
    flexDirection: 'row',
    alignItems:    'center',
    gap:           12,
  },
  btn: {
    width:          56,
    height:         56,
    borderRadius:   28,
    justifyContent: 'center',
    alignItems:     'center',
  },
  center: {
    flex:           1,
    alignItems:     'center',
    justifyContent: 'center',
  },
  fieldGroup: {
    alignItems: 'center',
    gap:         2,
  },
  value: {
    fontSize:   44,
    fontWeight: '700',
    height:     56,
    paddingVertical: 0,
    textAlign:  'center',
    minWidth:   90,
    includeFontPadding: false,
  },
  unit: {
    fontSize:   15,
    fontWeight: '500',
  },
  dualField: {
    flexDirection: 'row',
    alignItems:    'center',
    gap:           16,
  },
  fieldDivider: {
    width:  1,
    height: 40,
    opacity: 0.5,
  },
});

// ── Styles ─────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
    gap: 6,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 8,
  },

  sectionLabel: {
    fontSize:      15,
    fontWeight:    '500',
    marginTop:     20,
    marginBottom:  6,
    paddingHorizontal: 4,
  },

  group: {
    borderRadius: 20,
    overflow:     'hidden',
  },

  sep: { height: StyleSheet.hairlineWidth, marginLeft: 16 },

  row: {
    flexDirection:  'row',
    alignItems:     'center',
    paddingHorizontal: 16,
    minHeight:         52,
    gap: 12,
  },
  rowLabel: {
    flex:       1,
    fontSize:   17,
    letterSpacing: -0.4,
  },
  input: {
    fontSize:   17,
    height:     44,
    paddingVertical: 0,
    textAlign:  'right',
    minWidth:   80,
  },

  unitsSeg: {
    flexDirection:  'row',
    borderRadius:   20,
    padding:         4,
    gap:             4,
  },
  unitsPill: {
    flex:            1,
    paddingVertical: 11,
    borderRadius:    16,
    alignItems:      'center',
    gap:              2,
  },
  unitsPillLabel: {
    fontSize:   15,
    fontWeight: '600',
  },
  unitsPillSub: {
    fontSize:   13,
  },

  segWrap: {
    flexDirection: 'row',
    gap:           4,
  },
  seg: {
    paddingHorizontal: 16,
    height:            34,
    justifyContent:    'center',
    borderRadius:      17,
  },
  segText: {
    fontSize:   15,
    fontWeight: '600',
  },

  optRow: {
    flexDirection:  'row',
    alignItems:     'center',
    paddingHorizontal: 16,
    paddingVertical:   15,
    gap: 12,
  },
  optLabel: { fontSize: 15, fontWeight: '500', flex: 1 },
  optSub:   { fontSize: 12, marginTop: 1 },
  dot: {
    width:        8,
    height:       8,
    borderRadius: 4,
  },

});
