import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Activity,
  ArrowLeftRight,
  Bug,
  Check,
  Clock,
  CreditCard,
  Lock,
  MessageCircle,
  Puzzle,
  Sparkles,
  Trash2,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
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

import { LivingMascot } from '@/components/mascot/LivingMascot';
import { useSettingsPalette, type SettingsPalette } from '@/components/profile/settings-ui';
import { SwipeToConfirm } from '@/components/ui/SwipeToConfirm';
import {
  ACCOUNT_DELETION_REASONS,
  type AccountDeletionReason,
  type DeleteAccountInput,
  DELETION_REASON_LABELS,
} from '@/types/account-deletion';

/**
 * Two-step account deletion: why you are leaving, then a swipe to confirm.
 *
 * Its own sheet rather than `AppModal`: the sheet is pinned to the bottom edge and
 * sized to its content, and it rises with the keyboard (its bottom sits on the
 * keyboard's top edge), so the action buttons are always visible while typing.
 * Solid surfaces from `useSettingsPalette`, matching the settings screens.
 */

const DANGER = '#EF4444';

/** Icon + gradient tile per reason, same tile language as Complete profile. */
const REASON_STYLE: Record<AccountDeletionReason, { icon: LucideIcon; tint: [string, string] }> = {
  not_using:        { icon: Clock,          tint: ['#A78BFA', '#7C3AED'] },
  missing_features: { icon: Puzzle,         tint: ['#4CC3FA', '#0EA5E9'] },
  too_expensive:    { icon: Wallet,         tint: ['#3DDC97', '#10B981'] },
  privacy:          { icon: Lock,           tint: ['#94A3B8', '#64748B'] },
  bugs:             { icon: Bug,            tint: ['#FB9A4B', '#F97316'] },
  other_app:        { icon: ArrowLeftRight, tint: ['#F472B6', '#DB2777'] },
  other:            { icon: MessageCircle,  tint: ['#FBBF24', '#F59E0B'] },
};

export interface DeleteAccountModalProps {
  visible: boolean;
  onClose: () => void;
  onDelete: (input: DeleteAccountInput) => Promise<void>;
}

type Step = 'reason' | 'confirm';

const LOSSES: { icon: LucideIcon; title: string; detail: string }[] = [
  { icon: UserRound, title: 'Profile and goals', detail: 'Settings, targets and preferences' },
  { icon: Activity, title: 'Your history', detail: 'Food, workouts, sleep and weight' },
  { icon: Sparkles, title: 'Progress', detail: 'Insights, streaks and badges' },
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

function StepPill({ step, P }: { step: Step; P: SettingsPalette }) {
  const n = step === 'reason' ? 1 : 2;
  return (
    <View style={[s.stepPill, { backgroundColor: P.sunken }]} accessibilityLabel={`Step ${n} of 2`}>
      <View style={s.stepDots}>
        <View style={[s.stepDot, { backgroundColor: P.text }]} />
        <View style={[s.stepDot, { backgroundColor: n === 2 ? DANGER : P.faint }]} />
      </View>
      <Text style={[s.stepText, { color: P.dim }]}>Step {n} of 2</Text>
    </View>
  );
}

function ReasonRow({
  reason,
  selected,
  onPress,
  disabled,
  first,
  P,
}: {
  reason: AccountDeletionReason;
  selected: boolean;
  onPress: () => void;
  disabled: boolean;
  first: boolean;
  P: SettingsPalette;
}) {
  const { icon: Icon, tint } = REASON_STYLE[reason];
  return (
    <View>
      {!first && <View style={[s.reasonDivider, { backgroundColor: P.hair }]} />}
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled }}
        style={({ pressed }) => [
          s.reasonRow,
          selected && { backgroundColor: P.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(17,17,16,0.04)' },
          pressed && !disabled && { opacity: 0.7 },
        ]}
      >
        <LinearGradient colors={tint} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.reasonTile}>
          <Icon size={16} color="#FFFFFF" strokeWidth={2.4} />
        </LinearGradient>
        <Text style={[s.reasonLabel, { color: P.text }, selected && s.reasonLabelOn]}>
          {DELETION_REASON_LABELS[reason]}
        </Text>
        <View
          style={[
            s.radio,
            { borderColor: selected ? P.text : P.faint },
            selected && { backgroundColor: P.text },
          ]}
        >
          {selected && <Check size={12} color={P.card} strokeWidth={3.2} />}
        </View>
      </Pressable>
    </View>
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
        setDeleting(false);
      });
    }
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsDetails = reason === 'other';
  const canContinue = reason !== null && (!needsDetails || details.trim().length > 0);
  const canDelete = canContinue && !deleting;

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
            <Pressable
              onPress={close}
              disabled={deleting}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Close"
              style={({ pressed }) => [s.closeBtn, { backgroundColor: P.sunken, opacity: pressed ? 0.6 : 1 }]}
            >
              <X size={17} color={P.text} strokeWidth={2.4} />
            </Pressable>

            <View style={s.header}>
              <StepPill step={step} P={P} />
              {step === 'reason' ? (
                <LivingMascot action="wave" fallbackAction="idle" size={64} />
              ) : (
                <View style={[s.dangerBadge, { backgroundColor: P.isDark ? 'rgba(239,68,68,0.16)' : '#FEF3F2' }]}>
                  <Trash2 size={24} color={DANGER} strokeWidth={2.2} />
                </View>
              )}
              <Text style={[s.title, { color: P.text }]} accessibilityRole="header">
                {step === 'reason' ? 'Why are you leaving?' : 'Delete your account?'}
              </Text>
              <Text style={[s.subtitle, { color: P.dim }]}>
                {step === 'reason'
                  ? 'Sorry to see you go. Your answer helps us make RoundFit better.'
                  : 'This is permanent and cannot be undone.'}
              </Text>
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
                <View>
                  <View style={[s.reasonCard, { backgroundColor: P.card, borderColor: P.edge }]} accessibilityRole="radiogroup">
                    {ACCOUNT_DELETION_REASONS.map((r, i) => (
                      <ReasonRow
                        key={r}
                        reason={r}
                        first={i === 0}
                        selected={reason === r}
                        onPress={() => {
                          if (reason !== r) void Haptics.selectionAsync();
                          setReason(r);
                        }}
                        disabled={deleting}
                        P={P}
                      />
                    ))}
                  </View>

                  {reason !== null && (
                    <View style={{ gap: 8, marginTop: 16 }}>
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
                <View>
                  {/* iOS grouped list: neutral surface, red is reserved for the swipe */}
                  <Text style={[s.groupHeader, { color: P.faint }]}>WHAT WILL BE DELETED</Text>
                  <View style={[s.group, { backgroundColor: P.sunken }]}>
                    {LOSSES.map(({ icon: Icon, title, detail }, idx) => (
                      <View key={title}>
                        {idx > 0 ? <View style={[s.groupDivider, { backgroundColor: P.hair }]} /> : null}
                        <View style={s.groupRow}>
                          <View style={[s.lossTile, { backgroundColor: P.card }]}>
                            <Icon size={17} color={P.text} strokeWidth={2} />
                          </View>
                          <View style={s.groupText}>
                            <Text style={[s.groupTitle, { color: P.text }]}>{title}</Text>
                            <Text style={[s.groupDetail, { color: P.dim }]}>{detail}</Text>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                  <View style={s.footnote}>
                    <CreditCard size={14} color={P.faint} strokeWidth={1.8} style={s.footnoteIcon} />
                    <Text style={[s.footnoteText, { color: P.dim }]}>
                      Deleting your account does not cancel your App Store subscription. Manage it in
                      Settings → your name → Subscriptions.
                    </Text>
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
                    { backgroundColor: canContinue ? P.text : P.sunken },
                    pressed && canContinue && s.btnPressed,
                  ]}
                >
                  <Text style={[s.primaryText, { color: canContinue ? P.card : P.faint }]}>Continue</Text>
                </Pressable>
              ) : (
                <SwipeToConfirm
                  label="Swipe to delete account"
                  onConfirm={handleDelete}
                  busy={deleting}
                  disabled={!canContinue}
                  color={DANGER}
                  trackColor={P.isDark ? 'rgba(239,68,68,0.14)' : 'rgba(239,68,68,0.08)'}
                  textColor={DANGER}
                  icon={<Trash2 size={19} color="#FFF" strokeWidth={2.4} />}
                />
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
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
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
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 28,
    paddingTop: 4,
    paddingBottom: 20,
  },
  stepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    height: 24,
    borderRadius: 12,
    marginBottom: 2,
  },
  stepDots: { flexDirection: 'row', gap: 3 },
  stepDot: { width: 6, height: 6, borderRadius: 3 },
  stepText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.1 },
  dangerBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 26,
    letterSpacing: -0.6,
    lineHeight: 31,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: 22,
    paddingBottom: 18,
  },
  reasonCard: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    minHeight: 56,
  },
  reasonDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 58,
  },
  reasonTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  reasonLabelOn: {
    fontFamily: 'Archivo_600SemiBold',
    fontWeight: undefined,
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
  groupHeader: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.6,
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  group: {
    borderRadius: 20,
    paddingLeft: 16,
  },
  lossTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingRight: 16,
  },
  groupDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 44,
  },
  groupText: {
    flex: 1,
    gap: 2,
  },
  groupTitle: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  groupDetail: {
    fontSize: 13,
    lineHeight: 17,
  },
  footnote: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 10,
  },
  footnoteIcon: {
    marginTop: 2,
  },
  footnoteText: {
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
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  primaryText: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 16,
  },
  secondaryBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 15,
  },
});
