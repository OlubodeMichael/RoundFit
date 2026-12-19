import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect, useRouter } from 'expo-router';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, type StyleProp, StyleSheet, Text, TouchableOpacity, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { safeBack } from '@/utils/navigation';

interface Props {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  hidden?: boolean;
  /** Shows both Prev and Continue but disables them (e.g. while content animates in). */
  locked?: boolean;
  /** What Prev does. Default: go back a screen (or to /auth). */
  onBack?: () => void;
  style?: StyleProp<ViewStyle>;
}

type FooterAction = {
  label: string;
  onPress: () => void;
  disabled: boolean;
  hidden: boolean;
  locked: boolean;
  onBack?: () => void;
};
type FooterContextValue = {
  action: FooterAction | null;
  register: (action: FooterAction) => void;
};

const FooterContext = createContext<FooterContextValue | null>(null);

export function OnboardingFooterProvider({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<FooterAction | null>(null);
  const register = useCallback((next: FooterAction) => setAction(next), []);
  const value = useMemo(() => ({ action, register }), [action, register]);
  return <FooterContext.Provider value={value}>{children}</FooterContext.Provider>;
}

function FooterButtons({ action, style }: { action: FooterAction; style?: StyleProp<ViewStyle> }) {
  const router = useRouter();

  return (
    <View style={[s.row, style]}>
      <TouchableOpacity
        style={[s.previous, { opacity: action.locked ? 0.35 : 1 }]}
        activeOpacity={0.72}
        disabled={action.locked}
        onPress={() => (action.onBack ? action.onBack() : safeBack(router, '/auth'))}
        accessibilityRole="button"
        accessibilityLabel="Previous question"
        accessibilityState={{ disabled: action.locked }}
      >
        <Ionicons name="arrow-back" size={17} color="#111111" />
        <Text style={s.previousLabel}>Prev</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[s.cta, { opacity: action.disabled || action.locked ? 0.35 : 1 }]}
        activeOpacity={0.85}
        disabled={action.disabled || action.locked}
        onPress={action.onPress}
        accessibilityRole="button"
        accessibilityState={{ disabled: action.disabled || action.locked }}
      >
        <Text style={s.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>{action.label}</Text>
        <View style={s.arrowDisc}>
          <Ionicons name="arrow-forward" size={20} color="#111111" />
        </View>
      </TouchableOpacity>
    </View>
  );
}

/** Persistent footer rendered once by the onboarding layout. */
export function OnboardingFooter() {
  const context = useContext(FooterContext);
  const insets = useSafeAreaInsets();
  const visible = !!context?.action && !context.action.hidden;
  const fade = useRef(new Animated.Value(visible ? 1 : 0)).current;

  // Fade in whenever the footer goes from hidden to shown, so screens that hold
  // their buttons back until their content has animated in don't make them pop.
  useEffect(() => {
    if (!visible) {
      fade.setValue(0);
      return;
    }
    Animated.timing(fade, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [visible, fade]);

  if (!visible || !context?.action) return null;

  return (
    <Animated.View style={[s.shell, { paddingBottom: insets.bottom + 12, opacity: fade }]}>
      <FooterButtons action={context.action} />
    </Animated.View>
  );
}

/** Registers a screen's action with the persistent footer. */
export function PrimaryCTA({ label, onPress, disabled = false, hidden = false, locked = false, onBack, style }: Props) {
  const context = useContext(FooterContext);
  const register = context?.register;
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  const hasBack = !!onBack;

  useFocusEffect(
    useCallback(() => {
      if (!register) return;
      register({
        label,
        disabled,
        hidden,
        locked,
        onPress: () => onPressRef.current(),
        onBack: hasBack ? () => onBackRef.current?.() : undefined,
      });
    }, [disabled, hidden, locked, label, register, hasBack]),
  );

  if (context || hidden) return null;
  return <FooterButtons action={{ label, disabled, hidden, locked, onPress, onBack }} style={style} />;
}

const s = StyleSheet.create({
  shell: { paddingTop: 10, paddingHorizontal: 24, backgroundColor: '#FAFAF8' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  previous: {
    width: 102,
    minHeight: 64,
    borderRadius: 999,
    backgroundColor: '#F2EEE9',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  previousLabel: { color: '#111111', fontFamily: 'Archivo_600SemiBold', fontSize: 15 },
  cta: {
    flex: 1,
    minHeight: 64,
    paddingLeft: 24,
    paddingRight: 8,
    backgroundColor: '#F97316',
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#F97316',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 7,
  },
  label: { flexShrink: 1, color: '#FFF', fontFamily: 'Archivo_600SemiBold', fontSize: 17, letterSpacing: 0.1 },
  arrowDisc: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F7F3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
