import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LivingMascot, type MascotAction } from '@/components/mascot/LivingMascot';
import { usePalette } from '@/lib/log-theme';

/**
 * The mascot explaining one thing: title, text, and its buttons. Layout only;
 * the overlay positions it and wires the buttons.
 */
export function MascotTooltip({
  title,
  body,
  mascot,
  counter,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  body: string;
  mascot: MascotAction;
  /** e.g. "3 of 11" */
  counter?: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
}) {
  const P = usePalette();

  return (
    <View
      style={[
        s.card,
        { backgroundColor: P.card, borderColor: P.cardEdge, shadowOpacity: P.isDark ? 0.45 : 0.18 },
      ]}
      accessibilityViewIsModal
    >
      <View style={s.row}>
        <LivingMascot action={mascot} fallbackAction="idle" size={52} />
        <View style={s.text}>
          <Text style={[s.title, { color: P.text }]} accessibilityRole="header">
            {title}
          </Text>
          <Text style={[s.body, { color: P.textDim }]}>{body}</Text>
        </View>
      </View>

      <View style={s.footer}>
        <Pressable onPress={onSecondary} hitSlop={10} accessibilityRole="button">
          <Text style={[s.link, { color: P.textDim }]}>{secondaryLabel}</Text>
        </Pressable>
        <View style={s.right}>
          {counter ? <Text style={[s.counter, { color: P.textFaint }]}>{counter}</Text> : null}
          <Pressable
            onPress={onPrimary}
            style={({ pressed }) => [s.primary, { backgroundColor: P.calories, opacity: pressed ? 0.85 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={s.primaryText}>{primaryLabel}</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  text: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontWeight: '700',
    fontSize: 17,
    letterSpacing: -0.3,
  },
  body: {
    fontWeight: '400',
    fontSize: 14.5,
    lineHeight: 20,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  counter: {
    fontWeight: '600',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  link: {
    fontWeight: '600',
    fontSize: 13,
  },
  primary: {
    height: 38,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
