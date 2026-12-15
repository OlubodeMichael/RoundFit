import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, SheetGroup, sheetColors, type SheetColors } from '@/components/ui/sheet-kit';
import { useToast } from '@/components/ui/Toast';
import { useTheme } from '@/hooks/use-theme';
import { apiFetch } from '@/utils/api';

const O = '#F97316';

const RULES = [
  { key: 'len',     label: 'At least 8 characters',   test: (p: string) => p.length >= 8 },
  { key: 'upper',   label: 'One uppercase letter',     test: (p: string) => /[A-Z]/.test(p) },
  { key: 'lower',   label: 'One lowercase letter',     test: (p: string) => /[a-z]/.test(p) },
  { key: 'number',  label: 'One number',               test: (p: string) => /[0-9]/.test(p) },
  { key: 'special', label: 'One special character',    test: (p: string) => /[^A-Za-z0-9]/.test(p) },
] as const;

function passwordValid(p: string) {
  return RULES.every(r => r.test(p));
}

export interface ChangePasswordModalProps {
  visible: boolean;
  onClose: () => void;
}

export function ChangePasswordModal({ visible, onClose }: ChangePasswordModalProps) {
  const { isDark } = useTheme();
  const C = sheetColors(isDark);
  const toast = useToast();

  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showCon, setShowCon] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [apiError, setApiError] = useState('');
  const [focused, setFocused] = useState<'current' | 'password' | 'confirm' | null>(null);
  const [touchedNew, setTouchedNew] = useState(false);
  const [touchedCon, setTouchedCon] = useState(false);

  const underlineCur = useRef(new Animated.Value(0)).current;
  const underlineNew = useRef(new Animated.Value(0)).current;
  const underlineCon = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) {
      setCurrent('');
      setPassword('');
      setConfirm('');
      setShowCur(false);
      setShowNew(false);
      setShowCon(false);
      setLoading(false);
      setDone(false);
      setApiError('');
      setFocused(null);
      setTouchedNew(false);
      setTouchedCon(false);
    }
  }, [visible]);

  useEffect(() => {
    Animated.timing(underlineCur, { toValue: focused === 'current' ? 1 : 0, duration: 250, useNativeDriver: false }).start();
    Animated.timing(underlineNew, { toValue: focused === 'password' ? 1 : 0, duration: 250, useNativeDriver: false }).start();
    Animated.timing(underlineCon, { toValue: focused === 'confirm' ? 1 : 0, duration: 250, useNativeDriver: false }).start();
  }, [focused]); // eslint-disable-line react-hooks/exhaustive-deps

  const newPassValid = passwordValid(password);
  const confirmMatch = confirm === password;
  const mismatch = touchedCon && confirm.length > 0 && !confirmMatch;

  const canSubmit = useMemo(
    () => current.length >= 1 && newPassValid && confirmMatch && !loading,
    [current, newPassValid, confirmMatch, loading],
  );

  function handleClose() {
    if (!loading) onClose();
  }

  async function handleSave() {
    setApiError('');
    setLoading(true);
    try {
      const { ok, body } = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: current, new_password: password }),
      });
      if (!ok) {
        const msg = typeof body.message === 'string' ? body.message : 'Incorrect current password.';
        setApiError(msg);
        toast.error('Could not update password', msg);
      } else {
        setDone(true);
      }
    } catch {
      const msg = 'Network error. Please check your connection.';
      setApiError(msg);
      toast.error('Could not update password', msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppModal
      visible={visible}
      onClose={handleClose}
      title={done ? undefined : 'Change password'}
      sheetHeight="auto"
      keyboardAvoiding
      dismissGestureArea="sheet"
    >
      {done ? (
        <View style={s.successWrap}>
          <View style={s.successIcon}>
            <Ionicons name="checkmark" size={40} color="#FFFFFF" />
          </View>
          <Text style={[s.successTitle, { color: C.label }]}>Password updated</Text>
          <Text style={[s.successSub, { color: C.secondary }]}>
            Your password has been changed successfully.
          </Text>
          <SheetButton label="Done" onPress={handleClose} style={s.successBtn} />
        </View>
      ) : (
        <>
          <ScrollView
            style={s.scrollView}
            contentContainerStyle={s.scroll}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={[s.sub, { color: C.secondary }]}>
              Enter your current password, then choose a new one.
            </Text>

            {!!apiError && (
              <TouchableOpacity
                onPress={() => setApiError('')}
                activeOpacity={0.8}
                style={s.errorBanner}
              >
                <Ionicons name="alert-circle" size={18} color={C.danger} />
                <Text style={[s.errorBannerText, { color: C.danger }]}>{apiError}</Text>
              </TouchableOpacity>
            )}

            <PasswordField
              label="Current password"
              value={current}
              onChangeText={(v) => { setCurrent(v); setApiError(''); }}
              show={showCur}
              onToggleShow={() => setShowCur(v => !v)}
              underline={underlineCur}
              C={C}
              placeholder="Your current password"
              onFocus={() => setFocused('current')}
              onBlur={() => setFocused(null)}
              returnKeyType="next"
            />

            <PasswordField
              label="New password"
              value={password}
              onChangeText={(v) => { setPassword(v); setApiError(''); setTouchedNew(true); }}
              show={showNew}
              onToggleShow={() => setShowNew(v => !v)}
              underline={underlineNew}
              C={C}
              placeholder="8+ characters"
              onFocus={() => setFocused('password')}
              onBlur={() => setFocused(null)}
              returnKeyType="next"
            />

            {touchedNew && (
              <SheetGroup style={s.rulesList}>
                {RULES.map(rule => {
                  const passed = rule.test(password);
                  return (
                    <View key={rule.key} style={s.ruleRow}>
                      <Ionicons
                        name={passed ? 'checkmark-circle' : 'ellipse-outline'}
                        size={18}
                        color={passed ? '#34C759' : C.tertiary}
                      />
                      <Text style={[s.ruleText, { color: passed ? C.label : C.secondary }]}>
                        {rule.label}
                      </Text>
                    </View>
                  );
                })}
              </SheetGroup>
            )}

            <PasswordField
              label="Confirm new password"
              value={confirm}
              onChangeText={(v) => { setConfirm(v); setApiError(''); setTouchedCon(true); }}
              show={showCon}
              onToggleShow={() => setShowCon(v => !v)}
              underline={underlineCon}
              C={C}
              placeholder="Repeat new password"
              onFocus={() => setFocused('confirm')}
              onBlur={() => { setFocused(null); setTouchedCon(true); }}
              mismatch={mismatch}
              returnKeyType="done"
              onSubmitEditing={canSubmit ? handleSave : undefined}
            />

            {mismatch && (
              <Text style={[s.inlineError, { color: C.danger }]}>Passwords do not match.</Text>
            )}
          </ScrollView>

          <View style={s.footer}>
            <SheetButton
              label="Update password"
              onPress={handleSave}
              disabled={!canSubmit}
              loading={loading}
            />
            <SheetButton label="Cancel" variant="secondary" onPress={handleClose} disabled={loading} />
          </View>
        </>
      )}
    </AppModal>
  );
}

interface PasswordFieldProps {
  label:            string;
  value:            string;
  onChangeText:     (v: string) => void;
  show:             boolean;
  onToggleShow:     () => void;
  underline:        Animated.Value;
  C:                SheetColors;
  placeholder:      string;
  onFocus:          () => void;
  onBlur:           () => void;
  mismatch?:        boolean;
  returnKeyType?:   'done' | 'next';
  onSubmitEditing?: () => void;
}

function PasswordField({
  label, value, onChangeText, show, onToggleShow,
  underline, C, placeholder,
  onFocus, onBlur, mismatch, returnKeyType, onSubmitEditing,
}: PasswordFieldProps) {
  return (
    <View style={s.fieldWrap}>
      <Text style={[s.fieldLabel, { color: C.secondary }]}>{label}</Text>
      <View style={[s.fieldInner, { backgroundColor: C.track }]}>
        <TextInput
          style={[s.fieldInput, { color: C.label }]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={C.tertiary}
          secureTextEntry={!show}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={onFocus}
          onBlur={onBlur}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          accessibilityLabel={label}
        />
        <TouchableOpacity
          onPress={onToggleShow}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={show ? 'Hide password' : 'Show password'}
        >
          <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={20} color={C.secondary} />
        </TouchableOpacity>
        <Animated.View
          pointerEvents="none"
          style={[s.underlineFill, {
            backgroundColor: mismatch ? C.danger : O,
            width: underline.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
          }]}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 12,
    gap: 18,
  },
  sub: { fontSize: 17, lineHeight: 23, letterSpacing: -0.4, marginTop: -6 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255,59,48,0.10)',
  },
  errorBannerText: { flex: 1, fontSize: 15, fontWeight: '500', lineHeight: 20 },
  fieldWrap: { gap: 8 },
  fieldLabel: { fontSize: 15, fontWeight: '500', paddingHorizontal: 4 },
  fieldInner: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    overflow: 'hidden',
    gap: 10,
  },
  fieldInput: { flex: 1, fontSize: 17, height: 52, paddingVertical: 0, textAlignVertical: 'center' },
  underlineFill: { position: 'absolute', left: 0, bottom: 0, height: 2 },
  rulesList: { gap: 10, paddingVertical: 14, paddingHorizontal: 16, marginTop: -6 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ruleText: { fontSize: 15 },
  inlineError: { fontSize: 15, fontWeight: '500', marginTop: -10, paddingHorizontal: 4 },
  footer: { gap: 2, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 8 },
  scrollView: { flexGrow: 0, flexShrink: 1 },
  successWrap: {
    alignItems: 'center',
    paddingTop: 24,
    paddingHorizontal: 24,
    gap: 12,
  },
  successIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#34C759',
    marginBottom: 4,
  },
  successTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' },
  successSub: { fontSize: 17, lineHeight: 23, letterSpacing: -0.4, textAlign: 'center' },
  successBtn: { alignSelf: 'stretch', marginTop: 12 },
});
