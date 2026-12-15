/**
 * v1.1 sheet design kit: the shared look for the contents of every bottom
 * sheet (solid white / #1C1C1E surface, grouped grey cards, sentence-case
 * labels, black pill primary button). Mirrors the weigh-in, check-in and
 * food sheets.
 */
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useTheme } from '@/hooks/use-theme';

export const SHEET_ORANGE = '#F97316';

export function sheetColors(isDark: boolean) {
  return {
    isDark,
    bg: isDark ? '#1C1C1E' : '#FFFFFF',
    /** Grouped card / input background. */
    track: isDark ? '#2C2C2E' : '#F2F2F7',
    /** Selected chip / raised control on a track. */
    raised: isDark ? '#3A3A3C' : '#FFFFFF',
    label: isDark ? '#FFFFFF' : '#000000',
    secondary: isDark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)',
    tertiary: isDark ? 'rgba(235,235,245,0.3)' : 'rgba(60,60,67,0.3)',
    hair: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(60,60,67,0.18)',
    btn: isDark ? '#FFFFFF' : '#000000',
    btnText: isDark ? '#000000' : '#FFFFFF',
    danger: '#FF3B30',
    accent: SHEET_ORANGE,
  };
}
export type SheetColors = ReturnType<typeof sheetColors>;

export function useSheetColors(): SheetColors {
  const { isDark } = useTheme();
  return sheetColors(isDark);
}

/** Sentence-case section label above a group (15/500 secondary). */
export function SheetLabel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const C = useSheetColors();
  return (
    <View style={[k.labelWrap, style]}>
      <Text style={[k.label, { color: C.secondary }]}>{children}</Text>
    </View>
  );
}

/** Grey grouped card that holds rows or inputs. */
export function SheetGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const C = useSheetColors();
  return <View style={[k.group, { backgroundColor: C.track }, style]}>{children}</View>;
}

/** Hairline between rows inside a SheetGroup. */
export function SheetDivider({ inset = 16 }: { inset?: number }) {
  const C = useSheetColors();
  return <View style={{ height: StyleSheet.hairlineWidth, marginLeft: inset, backgroundColor: C.hair }} />;
}

/**
 * Black (white in dark mode) pill. `variant="secondary"` is a plain text
 * button, `variant="destructive"` a red text button.
 */
export function SheetButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  variant = 'primary',
  style,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'destructive';
  style?: StyleProp<ViewStyle>;
}) {
  const C = useSheetColors();
  const primary = variant === 'primary';
  return (
    <Pressable
      onPress={() => {
        if (primary) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      style={({ pressed }) => [
        primary ? k.primary : k.secondary,
        primary && { backgroundColor: C.btn },
        (disabled && !loading) && { opacity: 0.38 },
        pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={primary ? C.btnText : C.label} />
      ) : (
        <Text
          style={[
            primary ? k.primaryText : k.secondaryText,
            {
              color: primary ? C.btnText : variant === 'destructive' ? C.danger : C.label,
            },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Pill-shaped chip for single choice rows (selected = raised white + bold). */
export function SheetChip({
  label,
  selected,
  onPress,
  style,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const C = useSheetColors();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[
        k.chip,
        { backgroundColor: selected ? C.btn : C.track },
        style,
      ]}
    >
      <Text style={[k.chipText, { color: selected ? C.btnText : C.label }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export const sheetText = StyleSheet.create({
  /** Big title inside a header-less sheet. */
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.7 },
  body: { fontSize: 17, lineHeight: 23, letterSpacing: -0.4 },
  caption: { fontSize: 15, lineHeight: 20, letterSpacing: -0.2 },
  rowLabel: { fontSize: 17, letterSpacing: -0.4 },
  value: { fontSize: 17, fontWeight: '600', letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
});

const k = StyleSheet.create({
  labelWrap: { paddingHorizontal: 4, marginBottom: 8 },
  label: { fontSize: 15, fontWeight: '500' },
  group: { borderRadius: 20, overflow: 'hidden' },
  primary: {
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  primaryText: { fontSize: 17, fontWeight: '700' },
  secondary: { height: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryText: { fontSize: 17, fontWeight: '600' },
  chip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 15, fontWeight: '600' },
});
