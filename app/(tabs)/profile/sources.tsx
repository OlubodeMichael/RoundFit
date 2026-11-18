import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SourceList, type SourceListPalette } from '@/components/sources/SourceList';
import { ALL_GROUP_IDS } from '@/constants/sources';
import { useTheme } from '@/hooks/use-theme';
import { safeBack } from '@/utils/navigation';

function usePalette(): SourceListPalette & { bg: string } {
  const { isDark } = useTheme();
  return isDark
    ? {
        bg: '#0A0B0F',
        card: '#1C1D23',
        sunken: '#0E0F13',
        edge: 'rgba(255,255,255,0.08)',
        hi: '#F4F4F5',
        mid: '#909096',
        accent: '#F97316',
      }
    : {
        bg: '#F2F2F6',
        card: '#FFFFFF',
        sunken: '#F7F7F9',
        edge: 'rgba(0,0,0,0.06)',
        hi: '#09090B',
        mid: '#6B7280',
        accent: '#F97316',
      };
}

/** Every calculation RoundFit shows, with the research it is based on (App Store 1.4.1). */
export default function HealthSourcesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const P = usePalette();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: P.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.header}>
        <TouchableOpacity
          style={[s.backBtn, { backgroundColor: P.card, borderColor: P.edge }]}
          onPress={() => safeBack(router, '/(tabs)/profile')}
          activeOpacity={0.7}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Ionicons name="chevron-back" size={20} color={P.hi} />
        </TouchableOpacity>
        <Text style={[s.headerTitle, { color: P.hi }]} numberOfLines={1}>Health Sources</Text>
        <View style={s.headerSpacer} />
      </View>
      <Text style={[s.titleSub, { color: P.mid }]}>
        How RoundFit calculates your targets and scores, and the research behind each one. Tap a
        source to open it.
      </Text>

      <View style={s.body}>
        <SourceList groupIds={ALL_GROUP_IDS} P={P} />
        <Text style={[s.disclaimer, { color: P.mid }]}>
          RoundFit provides general wellness guidance and is not a medical device. It does not
          diagnose, treat or prevent any condition. Talk to a healthcare professional before making
          changes to your diet or training, especially if you are pregnant, have a medical condition
          or take medication.
        </Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    height: 44,
  },
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSpacer: { width: 38, height: 38 },
  titleSub: { fontSize: 13, lineHeight: 19, marginTop: 6, textAlign: 'center', paddingHorizontal: 28 },
  body: { paddingHorizontal: 20, paddingTop: 20 },
  disclaimer: { fontSize: 12, lineHeight: 17, marginTop: 18, paddingHorizontal: 4 },
});
