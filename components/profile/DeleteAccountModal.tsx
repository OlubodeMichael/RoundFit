import {
  Activity,
  Check,
  CreditCard,
  Sparkles,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Keyboard,
  type KeyboardEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSettingsPalette, type SettingsPalette } from '@/components/profile/settings-ui';
import {
  ACCOUNT_DELETION_REASONS,
  type AccountDeletionReason,
  type DeleteAccountInput,
  DELETION_REASON_LABELS,
} from '@/types/account-deletion';

/**
 * Two-step account deletion: why you are leaving, then an explicit confirm.
 *
 * Its own sheet rather than `AppModal`: the sheet is pinned to the bottom edge and
 * sized to its content, and it rises with the keyboard (its bottom sits on the
 * keyboard's top edge), so the action buttons are always visible while typing.
 * Solid surfaces from `useSettingsPalette`, matching the settings screens.
 */

const DANGER = '#EF4444';
const CONFIRM_WORD = 'DELETE';

export interface DeleteAccountModalProps {
  visible: boolean;
  onClose: () => void;
  onDelete: (input: DeleteAccountInput) => Promise<void>;
}

type Step = 'reason' | 'confirm';

const LOSSES: { icon: LucideIcon; label: string }[] = [
  { icon: UserRound, label: 'Your profile, goals and settings' },
  { icon: Activity, label: 'All food, workout, sleep and weight history' },
  { icon: Sparkles, label: 'Insights, streaks and badges' },
];

/** Keyboard height in screen points, animated with the keyboard itself. */
function useKeyboardHeight() {
  const height = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const animateTo = (value: number, e?: KeyboardEvent) => {
      Animated.timing(height, {
        toValue: value,
        duration: ios ? e?.duration ?? 250 : 160,
        easing: Easing.bezier(0.17, 0.59, 0.4, 0.77),
        useNativeDriver: false,
      }).start();
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) => {
      setOpen(true);
      animateTo(e.endCoordinates.height, e);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      setOpen(false);
      animateTo(0, e);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [height]);

  return { height, open };
}

function StepBar({ step, P }: { step: Step; P: SettingsPalette }) {
  return (
    <View style={s.stepBar} accessibilityLabel={step === 'reason' ? 'Step 1 of 2' : 'Step 2 of 2'}>
      <View style={[s.stepSeg, { backgroundColor: DANGER }]} />
      <View style={[s.stepSeg, { backgroundColor: step === 'confirm' ? DANGER : P.edge }]} />
    </View>
  );
}

function ReasonRow({
  label,
  selected,
  onPress,
  disabled,
  P,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled: boolean;
  P: SettingsPalette;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => [
        s.reasonRow,
        {
          backgroundColor: selected ? (P.isDark ? 'rgba(239,68,68,0.12)' : 'rgba(239,68,68,0.06)') : P.sunken,
          borderColor: selected ? DANGER : P.edge,
        },
        pressed && !disabled && { opacity: 0.85 },
      ]}
    >
      <Text style={[s.reasonLabel, { color: P.text, fontWeight: selected ? '600' : '500' }]}>
        {label}
      </Text>
      <View
        style={[
          s.radio,
          { borderColor: selected ? DANGER : P.faint },
          selected && { backgroundColor: DANGER },
        ]}
      >
        {selected && <Check size={12} color="#FFF" strokeWidth={3} />}
      </View>
    </Pressable>
  );
}

export function DeleteAccountModal({ visible, onClose, onDelete }: DeleteAccountModalProps) {
  const P = useSettingsPalette();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const keyboard = useKeyboardHeight();

  const [mounted, setMounted] = useState(visible);
  const [step, setStep] = useState<Step>('reason');
  const [reason, setReason] = useState<AccountDeletionReason | null>(null);
  const [details, setDetails] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const slide = useRef(new Animated.Value(screenH)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);

  // Open / close animation. The Modal stays mounted until the close finishes.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      slide.setValue(screenH);
      Animated.parallel([
        Animated.timing(slide, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 1, duration: 250, useNativeDriver: true }),
      ]).start();
    } else if (mounted) {
      Keyboard.dismiss();
      Animated.parallel([
        Animated.timing(slide, { toValue: screenH, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start(({ finished }) => {
        if (!finished) return;
        setMounted(false);
        setStep('reason');
        setReason(null);
        setDetails('');
        setConfirmText('');
        setDeleting(false);
      });
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsDetails = reason === 'other';
  const canContinue = reason !== null && (!needsDetails || details.trim().length > 0);
  const confirmed = confirmText.trim().toUpperCase() === CONFIRM_WORD;
  const canDelete = canContinue && confirmed && !deleting;

  function close() {
    if (deleting) return;
    Keyboard.dismiss();
    onClose();
  }

  function goToConfirm() {
    if (!canContinue) return;
    Keyboard.dismiss();
    setStep('confirm');
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }

  function goBack() {
    if (deleting) return;
    setConfirmText('');
    setStep('reason');
  }

  async function handleDelete() {
    if (!canDelete || !reason) return;
    Keyboard.dismiss();
    setDeleting(true);
    try {
      await onDelete({ reason, details: details.trim() || undefined });
    } catch (err: unknown) {
      setDeleting(false);
      const msg = err instanceof Error ? err.message : '';
      Alert.alert('Could not delete account', msg || 'Please check your connection and try again.');
    }
  }

  // Leave room for the status bar and a sliver of the screen behind the sheet.
  const maxSheetH = Animated.subtract(screenH - insets.top - 16, keyboard.height);
  const bottomPad = keyboard.open ? 12 : Math.max(insets.bottom, 12) + 4;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={s.root}>
        <Animated.View style={[s.backdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close" />
        </Animated.View>

        {/* Native-driven slide on its own view; the JS-driven keyboard offset and
            max height live on the views inside it. */}
        <Animated.View style={{ transform: [{ translateY: slide }] }} pointerEvents="box-none">
        {/* Bottom offset tracks the keyboard so the sheet sits on top of it. */}
        <Animated.View style={{ paddingBottom: keyboard.height }} pointerEvents="box-none">
          <Animated.View
            style={[s.sheet, { backgroundColor: P.card, maxHeight: maxSheetH }]}
          >
            <View style={s.grabber}>
              <View style={[s.grabberBar, { backgroundColor: P.faint }]} />
            </View>

            {/* Header */}
            <View style={s.header}>
              <View style={{ flex: 1, gap: 10 }}>
                <StepBar step={step} P={P} />
                <Text style={[s.title, { color: P.text }]}>
                  {step === 'reason' ? 'Why are you leaving?' : 'Delete your account?'}
                </Text>
                <Text style={[s.subtitle, { color: P.dim }]}>
                  {step === 'reason'
                    ? 'Your answer helps us make RoundFit better.'
                    : 'This is permanent and cannot be undone.'}
                </Text>
              </View>
              <Pressable
                onPress={close}
                disabled={deleting}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={({ pressed }) => [s.closeBtn, { backgroundColor: P.sunken, opacity: pressed ? 0.7 : 1 }]}
              >
                <X size={18} color={P.dim} strokeWidth={2.4} />
              </Pressable>
            </View>

            {/* Body */}
            <ScrollView
              ref={scrollRef}
              style={s.body}
              contentContainerStyle={s.bodyContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {step === 'reason' ? (
                <View style={{ gap: 8 }}>
                  {ACCOUNT_DELETION_REASONS.map((r) => (
                    <ReasonRow
                      key={r}
                      label={DELETION_REASON_LABELS[r]}
                      selected={reason === r}
                      onPress={() => setReason(r)}
                      disabled={deleting}
                      P={P}
                    />
                  ))}

                  {reason !== null && (
                    <View style={{ gap: 8, marginTop: 10 }}>
                      <Text style={[s.fieldLabel, { color: P.dim }]}>
                        {needsDetails ? 'Tell us more' : 'Anything else? (optional)'}
                      </Text>
                      <TextInput
                        style={[s.input, s.textArea, { backgroundColor: P.sunken, borderColor: P.edge, color: P.text }]}
                        placeholder={needsDetails ? 'What made you decide to leave?' : 'Share any feedback…'}
                        placeholderTextColor={P.faint}
                        multiline
                        maxLength={500}
                        value={details}
                        onChangeText={setDetails}
                        editable={!deleting}
                        onFocus={() => setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 280)}
                      />
                    </View>
                  )}
                </View>
              ) : (
                <View style={{ gap: 18 }}>
                  <View style={[s.lossCard, { backgroundColor: P.sunken, borderColor: P.edge }]}>
                    <Text style={[s.lossTitle, { color: P.text }]}>You will lose</Text>
                    {LOSSES.map(({ icon: Icon, label }) => (
                      <View key={label} style={s.lossRow}>
                        <View style={[s.lossIcon, { backgroundColor: P.isDark ? 'rgba(239,68,68,0.14)' : 'rgba(239,68,68,0.08)' }]}>
                          <Icon size={15} color={DANGER} strokeWidth={2.2} />
                        </View>
                        <Text style={[s.lossLabel, { color: P.text }]}>{label}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={[s.note, { backgroundColor: P.sunken, borderColor: P.edge }]}>
                    <CreditCard size={16} color={P.dim} strokeWidth={2} />
                    <Text style={[s.noteText, { color: P.dim }]}>
                      Deleting your account does not cancel an App Store subscription. Cancel it in Settings
                      → your name → Subscriptions.
                    </Text>
                  </View>

                  <View style={{ gap: 8 }}>
                    <Text style={[s.fieldLabel, { color: P.dim }]}>
                      Type <Text style={{ color: DANGER, fontWeight: '800' }}>{CONFIRM_WORD}</Text> to confirm
                    </Text>
                    <View>
                      <TextInput
                        style={[
                          s.input,
                          s.confirmInput,
                          { backgroundColor: P.sunken, borderColor: confirmed ? DANGER : P.edge, color: P.text },
                        ]}
                        placeholder={CONFIRM_WORD}
                        placeholderTextColor={P.faint}
                        autoCapitalize="characters"
                        autoCorrect={false}
                        autoComplete="off"
                        spellCheck={false}
                        returnKeyType="done"
                        value={confirmText}
                        onChangeText={setConfirmText}
                        onSubmitEditing={() => Keyboard.dismiss()}
                        editable={!deleting}
                        accessibilityLabel={`Type ${CONFIRM_WORD} to confirm`}
                      />
                      {confirmed && (
                        <View style={s.confirmTick} pointerEvents="none">
                          <Check size={16} color={DANGER} strokeWidth={3} />
                        </View>
                      )}
                    </View>
                  </View>
                </View>
              )}
            </ScrollView>

            {/* Actions: always directly above the keyboard / home indicator */}
            <View style={[s.footer, { borderTopColor: P.hair, paddingBottom: bottomPad }]}>
              {step === 'reason' ? (
                <Pressable
                  onPress={goToConfirm}
                  disabled={!canContinue}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    s.primaryBtn,
                    { backgroundColor: canContinue ? P.text : P.sunken, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={[s.primaryText, { color: canContinue ? P.card : P.faint }]}>Continue</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={handleDelete}
                  disabled={!canDelete}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canDelete, busy: deleting }}
                  style={({ pressed }) => [
                    s.primaryBtn,
                    { backgroundColor: canDelete || deleting ? DANGER : P.sunken, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  {deleting ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <View style={s.btnRow}>
                      <Trash2 size={17} color={canDelete ? '#FFF' : P.faint} strokeWidth={2.4} />
                      <Text style={[s.primaryText, { color: canDelete ? '#FFF' : P.faint }]}>
                        Delete account permanently
                      </Text>
                    </View>
                  )}
                </Pressable>
              )}

              <Pressable
                onPress={step === 'reason' ? close : goBack}
                disabled={deleting}
                accessibilityRole="button"
                hitSlop={6}
                style={({ pressed }) => [s.secondaryBtn, { opacity: pressed || deleting ? 0.5 : 1 }]}
              >
                <Text style={[s.secondaryText, { color: P.dim }]}>
                  {step === 'reason' ? 'Keep my account' : 'Back'}
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  grabber: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  grabberBar: {
    width: 38,
    height: 5,
    borderRadius: 3,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 18,
  },
  stepBar: {
    flexDirection: 'row',
    gap: 6,
    width: 64,
  },
  stepSeg: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
  title: {
    fontFamily: 'Syne_700Bold',
    fontSize: 24,
    letterSpacing: -0.5,
    lineHeight: 29,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: -4,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 22,
    paddingBottom: 18,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
  },
  reasonLabel: {
    flex: 1,
    fontSize: 15,
    letterSpacing: -0.2,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 15,
  },
  textArea: {
    minHeight: 92,
    paddingTop: 14,
    paddingBottom: 14,
    textAlignVertical: 'top',
    lineHeight: 21,
  },
  confirmInput: {
    height: 52,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 2,
  },
  confirmTick: {
    position: 'absolute',
    right: 16,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  lossCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  lossTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  lossRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lossIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lossLabel: {
    flex: 1,
    fontSize: 14,
    lineHeight: 19,
  },
  note: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 12,
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  primaryBtn: {
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  secondaryBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
