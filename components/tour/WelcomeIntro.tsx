import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LivingMascot } from '@/components/mascot/LivingMascot';
import { usePalette } from '@/lib/log-theme';
import { WELCOME } from '@/lib/tour/hints';

/**
 * The welcome card: "Welcome to RoundFit", then "Show me around" starts the
 * Home walkthrough. "Skip" ends the walkthrough but keeps the page tips on.
 */
export function WelcomeIntro({ onStart, onSkip }: { onStart: () => void; onSkip: () => void }) {
  const P = usePalette();

  return (
    <View
      style={[
        s.card,
        { backgroundColor: P.card, borderColor: P.cardEdge, shadowOpacity: P.isDark ? 0.45 : 0.18 },
      ]}
      accessibilityViewIsModal
    >
      <View style={s.page}>
        <LivingMascot action={WELCOME.mascot} fallbackAction="idle" size={112} />
        <Text style={[s.title, { color: P.text }]} accessibilityRole="header">
          {WELCOME.title}
        </Text>
        <Text style={[s.body, { color: P.textDim }]}>{WELCOME.body}</Text>
      </View>

      <Pressable
        onPress={onStart}
        style={({ pressed }) => [s.primary, { backgroundColor: P.calories, opacity: pressed ? 0.85 : 1 }]}
        accessibilityRole="button"
      >
        <Text style={s.primaryText}>Show me around</Text>
      </Pressable>

      <Pressable onPress={onSkip} hitSlop={10} accessibilityRole="button" style={s.skip}>
        <Text style={[s.link, { color: P.textDim }]}>Skip</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: 26,
    paddingBottom: 18,
    paddingHorizontal: 22,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 14,
  },
  page: {
    alignItems: 'center',
    marginBottom: 22,
  },
  title: {
    marginTop: 12,
    fontWeight: '700',
    fontSize: 24,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  body: {
    marginTop: 8,
    fontWeight: '400',
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
  },
  primary: {
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  skip: {
    alignSelf: 'center',
    marginTop: 14,
  },
  link: {
    fontWeight: '600',
    fontSize: 13,
  },
});
