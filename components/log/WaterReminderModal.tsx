import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ScrollView, StyleSheet, Switch, Text, TouchableOpacity, View,
} from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, SheetDivider, SheetGroup, SheetLabel, sheetColors } from '@/components/ui/sheet-kit';
import { PICKER_H, WheelTimePicker, type TimeVal } from '@/components/ui/WheelTimePicker';
import { usePalette } from '@/lib/log-theme';
import { useNotifications } from '@/hooks/use-notifications';
import {
  computeIntervalTimes,
  DEFAULT_WATER_CONFIG,
  type WaterReminderConfig,
} from '@/utils/notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';

const WATER_CONFIG_KEY = '@roundfit/water_reminder_config_v1';

const INTERVALS: { label: string; value: number }[] = [
  { label: '1h',   value: 1   },
  { label: '1.5h', value: 1.5 },
  { label: '2h',   value: 2   },
  { label: '3h',   value: 3   },
];

function fmt({ hour, minute, period }: TimeVal) {
  return `${hour}:${String(minute).padStart(2, '0')} ${period}`;
}

interface Props {
  visible: boolean;
  onClose: () => void;
}

type PickerTarget = 'start' | 'end' | number | null; // number = times index

export function WaterReminderModal({ visible, onClose }: Props) {
  const P      = usePalette();
  const router = useRouter();
  const acc    = P.water;

  const { enabled, toggle, syncWaterReminders } = useNotifications(['water']);
  const isOn = enabled.water ?? false;

  const [config,        setConfig]        = useState<WaterReminderConfig>(DEFAULT_WATER_CONFIG);
  const [pickerTarget,  setPickerTarget]  = useState<PickerTarget>(null);
  const [pickerVal,     setPickerVal]     = useState<TimeVal>({ hour: 8, minute: 0, period: 'AM' });

  // Load saved config on open
  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem(WATER_CONFIG_KEY).then(raw => {
      if (!raw) return;
      try { setConfig(JSON.parse(raw) as WaterReminderConfig); }
      catch { /* use default */ }
    });
    setPickerTarget(null);
  }, [visible]);

  // ── Derived ────────────────────────────────────────────────────────────────

  const previewTimes = config.mode === 'interval'
    ? computeIntervalTimes(config.intervalHours, config.windowStart, config.windowEnd)
    : config.times;

  // ── Picker helpers ─────────────────────────────────────────────────────────

  function openPicker(target: PickerTarget, initial: TimeVal) {
    setPickerVal(initial);
    setPickerTarget(prev => prev === target ? null : target);
  }

  function commitPicker() {
    if (pickerTarget === null) return;
    if (pickerTarget === 'start') {
      setConfig(c => ({ ...c, windowStart: pickerVal }));
    } else if (pickerTarget === 'end') {
      setConfig(c => ({ ...c, windowEnd: pickerVal }));
    } else {
      setConfig(c => {
        const times = [...c.times];
        times[pickerTarget as number] = pickerVal;
        return { ...c, times };
      });
    }
    setPickerTarget(null);
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  const handleToggle = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (isOn) { await toggle('water'); return; }
    const granted = await toggle('water');
    if (granted) await syncWaterReminders(config);
  };

  const handleSave = async () => {
    try {
      // Commit any open picker before saving
      if (pickerTarget !== null) commitPicker();
      await syncWaterReminders(config);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } catch {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const C = sheetColors(P.isDark);

  const pickerTitle =
    pickerTarget === 'start' ? 'From'
      : pickerTarget === 'end' ? 'To'
        : pickerTarget !== null ? `Reminder ${(pickerTarget as number) + 1}` : '';

  const inlinePicker = pickerTarget !== null && (
    <SheetGroup style={s.pickerBlock}>
      <View style={s.pickerHeader}>
        <Text style={[s.pickerTitle, { color: C.label }]}>{pickerTitle}</Text>
        <Text style={[s.pickerValue, { color: acc }]}>{fmt(pickerVal)}</Text>
      </View>
      <View style={[s.pickerWrap, { height: PICKER_H }]}>
        <WheelTimePicker
          value={pickerVal}
          onChange={setPickerVal}
          accentColor={acc}
          isDark={P.isDark}
        />
      </View>
      <SheetButton label="Done" variant="secondary" onPress={commitPicker} />
    </SheetGroup>
  );

  return (
    <AppModal visible={visible} onClose={onClose} title="Water reminders" sheetHeight="auto">
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.root}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Enable toggle ───────────────────────────────────────────────── */}
        <SheetGroup>
          <View style={s.row}>
            <View style={[s.tile, { backgroundColor: acc }]}>
              <Ionicons name="water" size={17} color="#FFFFFF" />
            </View>
            <View style={s.rowCopy}>
              <Text style={[s.rowTitle, { color: C.label }]}>Remind me to drink</Text>
              <Text style={[s.rowSub, { color: C.secondary }]}>
                {isOn
                  ? `${previewTimes.length} reminder${previewTimes.length !== 1 ? 's' : ''} a day`
                  : 'Off'}
              </Text>
            </View>
            <Switch
              value={isOn}
              onValueChange={handleToggle}
              trackColor={{ false: C.hair, true: '#34C759' }}
              accessibilityLabel="Water reminders"
            />
          </View>
        </SheetGroup>

        {/* ── Mode selector ───────────────────────────────────────────────── */}
        <View style={[s.modeSeg, { backgroundColor: C.track }]} accessibilityRole="tablist">
          {(['interval', 'times'] as const).map(mode => {
            const active = config.mode === mode;
            return (
              <TouchableOpacity
                key={mode}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={[s.modePill, active && [s.modePillActive, { backgroundColor: C.raised }]]}
                onPress={() => { setConfig(c => ({ ...c, mode })); setPickerTarget(null); }}
                activeOpacity={0.75}
              >
                <Text style={[s.modePillText, { color: C.label, fontWeight: active ? '600' : '500' }]}>
                  {mode === 'interval' ? 'Every few hours' : 'Set times'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Interval mode ───────────────────────────────────────────────── */}
        {config.mode === 'interval' && (
          <View>
            <SheetLabel>Remind me every</SheetLabel>
            <View style={s.chips}>
              {INTERVALS.map(({ label, value }) => {
                const active = config.intervalHours === value;
                return (
                  <TouchableOpacity
                    key={value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={[s.chip, { backgroundColor: active ? C.btn : C.track }]}
                    onPress={() => setConfig(c => ({ ...c, intervalHours: value }))}
                    activeOpacity={0.75}
                  >
                    <Text style={[s.chipText, { color: active ? C.btnText : C.label }]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <SheetLabel style={s.labelGap}>Between</SheetLabel>
            <SheetGroup>
              {(['start', 'end'] as const).map((key, i) => {
                const val = key === 'start' ? config.windowStart : config.windowEnd;
                const isActive = pickerTarget === key;
                return (
                  <View key={key}>
                    {i > 0 && <SheetDivider />}
                    <TouchableOpacity
                      style={s.row}
                      onPress={() => openPicker(key, val)}
                      activeOpacity={0.6}
                      accessibilityRole="button"
                    >
                      <Text style={[s.rowTitle, s.rowCopy, { color: C.label }]}>
                        {key === 'start' ? 'From' : 'To'}
                      </Text>
                      <Text style={[s.rowValue, { color: isActive ? acc : C.secondary }]}>{fmt(val)}</Text>
                      <Ionicons name="chevron-forward" size={16} color={C.tertiary} />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </SheetGroup>
            {(pickerTarget === 'start' || pickerTarget === 'end') && <View style={s.pickerGap}>{inlinePicker}</View>}

            {previewTimes.length > 0 && (
              <Text style={[s.previewText, { color: C.secondary }]}>
                {previewTimes.map(fmt).join(' · ')}
              </Text>
            )}
          </View>
        )}

        {/* ── Times mode ──────────────────────────────────────────────────── */}
        {config.mode === 'times' && (
          <View>
            <SheetLabel>Reminder times</SheetLabel>
            <SheetGroup>
              {config.times.map((t, i) => {
                const isActive = pickerTarget === i;
                return (
                  <View key={i}>
                    {i > 0 && <SheetDivider />}
                    <View style={s.row}>
                      <TouchableOpacity
                        style={s.rowCopy}
                        onPress={() => openPicker(i, t)}
                        activeOpacity={0.6}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit reminder at ${fmt(t)}`}
                      >
                        <Text style={[s.rowTitle, { color: isActive ? acc : C.label }]}>{fmt(t)}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove reminder at ${fmt(t)}`}
                        onPress={() => {
                          if (pickerTarget === i) setPickerTarget(null);
                          setConfig(c => ({ ...c, times: c.times.filter((_, j) => j !== i) }));
                        }}
                      >
                        <Ionicons name="remove-circle" size={22} color={C.danger} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}

              {config.times.length < 8 && (
                <>
                  {config.times.length > 0 && <SheetDivider />}
                  <TouchableOpacity
                    style={s.row}
                    onPress={() => {
                      const newTime: TimeVal = { hour: 9, minute: 0, period: 'AM' };
                      const newIndex = config.times.length;
                      setConfig(c => ({ ...c, times: [...c.times, newTime] }));
                      setPickerTarget(newIndex);
                      setPickerVal(newTime);
                    }}
                    activeOpacity={0.6}
                    accessibilityRole="button"
                  >
                    <Ionicons name="add-circle" size={22} color="#34C759" />
                    <Text style={[s.rowTitle, { color: C.label }]}>Add time</Text>
                  </TouchableOpacity>
                </>
              )}
            </SheetGroup>
            {typeof pickerTarget === 'number' && <View style={s.pickerGap}>{inlinePicker}</View>}
          </View>
        )}

        {/* ── Profile link ────────────────────────────────────────────────── */}
        <TouchableOpacity
          style={s.linkRow}
          onPress={() => { onClose(); router.push('/(tabs)/profile/notifications'); }}
          activeOpacity={0.6}
          accessibilityRole="link"
        >
          <Text style={[s.linkText, { color: C.secondary }]}>Manage all reminders in Notifications</Text>
          <Ionicons name="chevron-forward" size={14} color={C.secondary} />
        </TouchableOpacity>
      </ScrollView>

      <View style={s.footer}>
        <SheetButton label={isOn ? 'Save reminders' : 'Enable and save'} onPress={handleSave} />
      </View>
    </AppModal>
  );
}

const s = StyleSheet.create({
  scroll: { flexGrow: 0, flexShrink: 1 },
  root: { paddingHorizontal: 20, paddingBottom: 8, gap: 20 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 8 },
  tile: { width: 30, height: 30, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { fontSize: 17, letterSpacing: -0.4 },
  rowSub: { fontSize: 13, marginTop: 1 },
  rowValue: { fontSize: 17, letterSpacing: -0.4 },

  modeSeg: { flexDirection: 'row', borderRadius: 12, padding: 3, gap: 3 },
  modePill: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 36, borderRadius: 9 },
  modePillActive: {
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 1,
  },
  modePillText: { fontSize: 15 },

  labelGap: { marginTop: 20 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontSize: 15, fontWeight: '600' },

  previewText: { fontSize: 13, lineHeight: 18, marginTop: 8, paddingHorizontal: 4 },

  pickerGap: { marginTop: 12 },
  pickerBlock: { padding: 16, gap: 8 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pickerTitle: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  pickerValue: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4 },
  pickerWrap: { width: '100%', alignItems: 'center', justifyContent: 'center' },

  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center', minHeight: 44 },
  linkText: { fontSize: 15 },

  footer: { paddingHorizontal: 20, paddingTop: 8 },
});
