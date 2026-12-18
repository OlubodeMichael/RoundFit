import * as Updates from 'expo-updates';
import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native';
import type { PostHogErrorBoundaryFallbackProps } from 'posthog-react-native';
import { posthog } from '@/lib/posthog';

const ACCENT = '#F97316';

/**
 * Shown by PostHogErrorBoundary when a render crashes. The crash itself is
 * already reported as an $exception by the boundary; this only lets the user
 * recover. Sits outside ThemeProvider, so it reads the system scheme directly.
 */
export function CrashFallback({ error }: PostHogErrorBoundaryFallbackProps) {
  const dark = useColorScheme() === 'dark';
  const fg = dark ? '#FFFFFF' : '#000000';
  const sub = dark ? 'rgba(235,235,245,0.6)' : 'rgba(60,60,67,0.6)';

  const restart = () => {
    posthog.capture('crash_restart_tapped', {
      error_message: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
    });
    void posthog.flush().finally(() => {
      Updates.reloadAsync().catch(() => undefined);
    });
  };

  return (
    <View style={[styles.wrap, { backgroundColor: dark ? '#000000' : '#FFFFFF' }]}>
      <View style={[styles.dot, { backgroundColor: ACCENT }]} />
      <Text style={[styles.title, { color: fg }]}>Something went wrong</Text>
      <Text style={[styles.body, { color: sub }]}>
        We have been notified and are looking into it. Your logs are safe.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={restart}
        style={({ pressed }) => [styles.btn, { backgroundColor: fg, opacity: pressed ? 0.8 : 1 }]}
      >
        <Text style={[styles.btnText, { color: dark ? '#000000' : '#FFFFFF' }]}>Restart RoundFit</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, marginBottom: 8 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.4, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 22, textAlign: 'center', marginBottom: 16 },
  btn: { height: 52, borderRadius: 26, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17, fontWeight: '600' },
});
