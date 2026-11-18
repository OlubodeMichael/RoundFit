import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { OnboardingQuestion } from '@/components/onboarding/onboarding-question';
import { PrimaryCTA } from '@/components/onboarding/primary-cta';
import { WhyWeAsk } from '@/components/onboarding/why-we-ask';
import { SourceList, type SourceListPalette } from '@/components/sources/SourceList';
import { NUTRITION_GROUP_IDS } from '@/constants/sources';

const ACCENT = '#F97316';

const P: SourceListPalette = {
  card: '#FFFFFF',
  edge: 'rgba(0,0,0,0.06)',
  sunken: '#F5F2EE',
  hi: '#111111',
  mid: '#6F6A64',
  accent: ACCENT,
};

/**
 * Shown right before the plan reveal so the calorie and macro numbers are
 * introduced together with the research behind them (App Store 1.4.1).
 * The user must acknowledge the guidance before continuing.
 * The full list lives in Profile > Health Sources.
 */
export default function OnboardingSourcesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string>>();
  const [acknowledged, setAcknowledged] = useState(false);

  const fade = useRef(new Animated.Value(0)).current;
  const slideY = useRef(new Animated.Value(24)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(slideY, { toValue: 0, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAcknowledged = () => {
    Haptics.selectionAsync().catch(() => {});
    setAcknowledged((v) => !v);
  };

  return (
    <View style={s.root}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.scroll}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View style={{ opacity: fade, transform: [{ translateY: slideY }] }}>
          <OnboardingQuestion emphasis="Sources" after=" cited in your calculations" />
          <WhyWeAsk
            text="Your calorie and macro targets are calculated using the published research below. Tap a topic to see how, then tap any source to read it."
            style={s.whyWeAsk}
          />

          <SourceList groupIds={NUTRITION_GROUP_IDS} P={P} />

          <Text style={s.note}>
            Sources for sleep, recovery and activity are in{' '}
            <Text style={s.noteBold}>Profile {'→'} Health Sources</Text>.
          </Text>

          <TouchableOpacity
            style={[s.ack, acknowledged && s.ackActive]}
            activeOpacity={0.8}
            onPress={toggleAcknowledged}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acknowledged }}
          >
            <View style={[s.box, acknowledged && s.boxChecked]}>
              {acknowledged && <Ionicons name="checkmark" size={15} color="#FFFFFF" />}
            </View>
            <Text style={s.ackText}>
              I understand my targets are estimates based on this research, and that RoundFit is
              general wellness guidance, not medical advice. I will talk to a doctor before changing
              my diet if I am pregnant, have a medical condition or take medication.
            </Text>
          </TouchableOpacity>
        </Animated.View>
      </ScrollView>

      <PrimaryCTA
        label="See my plan"
        disabled={!acknowledged}
        onPress={() => router.push({ pathname: '/onboarding/reveal', params })}
      />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FAFAF8', paddingHorizontal: 28 },
  scroll: { paddingBottom: 24 },
  whyWeAsk: { marginTop: 12, marginBottom: 22 },
  note: { fontSize: 12.5, lineHeight: 18, color: '#8A847D', marginTop: 14 },
  noteBold: { fontWeight: '600', color: '#111111' },

  ack: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#F0ECE7',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  ackActive: { backgroundColor: '#FFF4EC', borderColor: ACCENT },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: '#B8B1A9',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxChecked: { backgroundColor: ACCENT, borderColor: ACCENT },
  ackText: { flex: 1, fontSize: 13, lineHeight: 19, color: '#3D3934' },
});
