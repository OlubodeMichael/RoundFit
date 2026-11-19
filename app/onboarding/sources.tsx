import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { OnboardingQuestion } from '@/components/onboarding/onboarding-question';
import { PrimaryCTA } from '@/components/onboarding/primary-cta';
import { WhyWeAsk } from '@/components/onboarding/why-we-ask';
import { SourceList, type SourceListPalette } from '@/components/sources/SourceList';
import { NUTRITION_GROUP_IDS } from '@/constants/sources';

const BG = '#FAFAF8';
const LABEL = '#000000';
const SECONDARY = '#6E6E73';
const ACCENT = '#F97316';

const P: SourceListPalette = {
  card: '#FFFFFF',
  edge: 'rgba(60,60,67,0.12)',
  sunken: '#F5F5F7',
  hi: LABEL,
  mid: SECONDARY,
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

  const head = useRef(new Animated.Value(0)).current;
  const tail = useRef(new Animated.Value(0)).current;
  const check = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(head, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(tail, { toValue: 1, duration: 460, delay: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!acknowledged) {
      check.setValue(0);
      return;
    }
    Animated.spring(check, { toValue: 1, damping: 8, stiffness: 260, useNativeDriver: true }).start();
  }, [acknowledged, check]);

  const toggleAcknowledged = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setAcknowledged((v) => !v);
  };

  const headY = head.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });
  const tailY = tail.interpolate({ inputRange: [0, 1], outputRange: [14, 0] });

  return (
    <View style={s.root}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: head, transform: [{ translateY: headY }] }}>
          <OnboardingQuestion emphasis="Sources" after=" cited in your calculations" />
          <WhyWeAsk
            text="Your targets are based on published research. Tap a topic, then any source to read it."
            style={s.whyWeAsk}
          />
        </Animated.View>

        <SourceList groupIds={NUTRITION_GROUP_IDS} P={P} animateIn />

        <Animated.View style={{ opacity: tail, transform: [{ translateY: tailY }] }}>
          <View style={s.note}>
            <Ionicons name="information-circle-outline" size={15} color={SECONDARY} />
            <Text style={s.noteText}>
              More sources are in <Text style={s.noteBold}>Profile {'→'} Health Sources</Text>.
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [s.ack, acknowledged && s.ackActive, pressed && s.pressed]}
            onPress={toggleAcknowledged}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acknowledged }}
          >
            <View style={[s.circle, acknowledged && s.circleChecked]}>
              <Animated.View style={{ transform: [{ scale: check }] }}>
                <Ionicons name="checkmark" size={15} color="#FFFFFF" />
              </Animated.View>
            </View>
            <View style={s.ackCopy}>
              <Text style={s.ackTitle}>I understand</Text>
              <Text style={s.ackText}>
                These targets are estimates, not medical advice. I will check with a doctor first if
                I am pregnant, have a medical condition or take medication.
              </Text>
            </View>
          </Pressable>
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
  root: { flex: 1, backgroundColor: BG, paddingHorizontal: 28 },
  scroll: { paddingBottom: 24 },

  whyWeAsk: { marginTop: 12, marginBottom: 22 },

  note: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, paddingHorizontal: 2 },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, color: SECONDARY },
  noteBold: { fontWeight: '600', color: LABEL },

  ack: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: 18,
    padding: 14,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(60,60,67,0.12)',
  },
  ackActive: { borderColor: ACCENT, backgroundColor: '#FFF8F2' },
  pressed: { opacity: 0.75 },
  circle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#C7C7CC',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  circleChecked: { backgroundColor: ACCENT, borderColor: ACCENT },
  ackCopy: { flex: 1, gap: 3 },
  ackTitle: { fontSize: 16, fontWeight: '600', letterSpacing: -0.3, color: LABEL },
  ackText: { fontSize: 13.5, lineHeight: 19, color: SECONDARY },
});
