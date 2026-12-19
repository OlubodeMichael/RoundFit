import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, ChevronLeft, Clock, Ruler, ShieldCheck, Target, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LivingMascot } from '@/components/mascot/LivingMascot';
import { OnboardingQuestion } from '@/components/onboarding/onboarding-question';
import { OnboardingScroll } from '@/components/onboarding/onboarding-scroll';
import { PrimaryCTA } from '@/components/onboarding/primary-cta';
import { WhyWeAsk } from '@/components/onboarding/why-we-ask';
import { hasActiveUserSession } from '@/context/auth-context';
import { useAuth } from '@/hooks/use-auth';
import { hasStoredAccessToken } from '@/utils/api';

// Onboarding's warm light palette (same as the steps that follow).
const BG = '#FAFAF8';
const INK = '#111110';
const DIM = '#6F6B64';
const ORANGE_SOFT = '#FFF1E6';
const LINE = '#EBE8E2';
const CHIP = '#F0ECE7';
const GREEN = '#15803D';
const GREEN_SOFT = '#E7F6EC';

const STEPS: { icon: LucideIcon; title: string; sub: string; tint: [string, string] }[] = [
  { icon: Ruler, title: 'Your basics', sub: 'Age, sex, height and weight', tint: ['#4CC3FA', '#0EA5E9'] },
  { icon: Target, title: 'Your goal', sub: 'What you want and how active you are', tint: ['#FB9A4B', '#F97316'] },
  {
    icon: ShieldCheck,
    title: 'Saved to your account',
    sub: 'Linked to your Apple or Google sign-in',
    tint: ['#3DDC97', '#10B981'],
  },
];

/** Staggered entrance; respects Reduce Motion. */
const enter = (i: number) =>
  FadeInDown.duration(380).delay(90 + i * 70).reduceMotion(ReduceMotion.System);

export default function CompleteProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { status, user, recoverExistingProfile, signOut } = useAuth();
  // Opened from Settings > Developer to preview the design: no profile
  // checks, no redirects, and Continue / back just close it.
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const isPreview = preview === '1';

  // Back leaves sign-up for the landing screen (log in / sign up). The social
  // session has no profile yet, so it is signed out first; otherwise the root
  // guard sees `needs-profile` and sends the user straight back here.
  const leaveToAuth = async () => {
    if (isPreview) {
      router.back();
      return;
    }
    try {
      await signOut();
    } finally {
      router.replace('/auth');
    }
  };

  // While parked on this screen in `needs-profile`, re-check `/auth/me` a few
  // times with backoff instead of only once on mount. A genuinely-new OAuth
  // user simply keeps getting `no_profile` (harmless) and proceeds via
  // "Continue". But if the backend was briefly answering "no profile" — e.g.
  // right after a deploy/restart or a transient blip — and then recovers, this
  // auto-promotes the user to `authenticated` rather than trapping them here
  // until they background and re-foreground the app.
  useEffect(() => {
    if (isPreview) return;
    if (status !== 'needs-profile' && status !== 'loading') return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const delays = [0, 2_000, 5_000, 10_000];
    let attempt = 0;

    const run = async () => {
      if (cancelled) return;
      const recovered = await recoverExistingProfile();
      if (cancelled || recovered) return;
      attempt += 1;
      if (attempt < delays.length) {
        timer = setTimeout(run, delays[attempt]);
      }
    };

    timer = setTimeout(run, delays[0]);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [status, recoverExistingProfile, isPreview]);

  useEffect(() => {
    if (isPreview) return;
    if (hasActiveUserSession(status, user)) {
      router.replace('/(tabs)');
    } else if (status === 'unauthenticated') {
      void (async () => {
        const hasToken = await hasStoredAccessToken();
        if (!hasToken) router.replace('/auth');
      })();
    }
  }, [status, user, router, isPreview]);

  return (
    <OnboardingScroll style={[s.root, { paddingTop: insets.top + 8 }]}>
      <View style={s.topBar}>
        <Pressable
          onPress={() => void leaveToAuth()}
          style={({ pressed }) => [s.backBtn, pressed && s.pressed]}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <ChevronLeft size={22} color={INK} strokeWidth={2.2} />
        </Pressable>
        <View style={s.timePill} accessibilityLabel="Takes about 2 minutes">
          <Clock size={13} color={DIM} strokeWidth={2.2} />
          <Text style={s.timeText}>About 2 min</Text>
        </View>
      </View>

      <Animated.View entering={enter(0)} style={s.hero}>
        <View style={s.halo}>
          <LivingMascot action="wave" fallbackAction="idle" size={104} />
        </View>
        <View style={s.connected}>
          <View style={s.connectedDot}>
            <Check size={11} color="#FFFFFF" strokeWidth={3} />
          </View>
          <Text style={s.connectedText}>Account connected</Text>
        </View>
      </Animated.View>

      <Animated.View entering={enter(1)}>
        <OnboardingQuestion before="Let's build your " emphasis="plan" after="." style={s.title} />
        <Text style={s.sub}>
          {"A few quick questions and we'll set your calorie and training targets."}
        </Text>
      </Animated.View>

      <Animated.View entering={enter(2)} style={s.sectionHead}>
        <Text style={s.sectionLabel}>{"HERE'S WHAT'S NEXT"}</Text>
        <Text style={s.sectionMeta}>3 steps</Text>
      </Animated.View>

      <Animated.View entering={enter(2)} style={s.card}>
        {STEPS.map((step, i) => {
          const Icon = step.icon;
          return (
            <View key={step.title}>
              {i > 0 ? <View style={s.divider} /> : null}
              <View
                style={s.row}
                accessible
                accessibilityLabel={`Step ${i + 1} of ${STEPS.length}: ${step.title}. ${step.sub}.`}
              >
                <LinearGradient
                  colors={step.tint}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={s.iconTile}
                >
                  <Icon size={19} color="#FFFFFF" strokeWidth={2.2} />
                </LinearGradient>
                <View style={s.rowCopy}>
                  <Text style={s.rowTitle}>{step.title}</Text>
                  <Text style={s.rowSub}>{step.sub}</Text>
                </View>
                <View style={s.stepBadge}>
                  <Text style={s.stepBadgeText}>{i + 1}</Text>
                </View>
              </View>
            </View>
          );
        })}
      </Animated.View>

      <Animated.View entering={enter(3)}>
        <WhyWeAsk
          text="We use your answers to calculate your personal calorie targets."
          style={s.whyWeAsk}
        />
      </Animated.View>

      <PrimaryCTA
        onBack={() => void leaveToAuth()}
        label="Let's go"
        onPress={() =>
          isPreview
            ? router.back()
            : router.push({ pathname: '/onboarding/age-sex', params: { from: 'login' } })
        }
      />
    </OnboardingScroll>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: CHIP,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7, transform: [{ scale: 0.96 }] },
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    backgroundColor: CHIP,
  },
  timeText: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 13,
    color: DIM,
  },
  hero: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 22,
  },
  halo: {
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: ORANGE_SOFT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: -14,
    paddingLeft: 5,
    paddingRight: 12,
    height: 30,
    borderRadius: 15,
    backgroundColor: GREEN_SOFT,
    borderWidth: 2,
    borderColor: BG,
  },
  connectedDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedText: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 13,
    color: GREEN,
  },
  title: {
    textAlign: 'center',
    marginBottom: 10,
  },
  sub: {
    fontWeight: '400',
    fontSize: 16,
    lineHeight: 23,
    color: DIM,
    textAlign: 'center',
    alignSelf: 'center',
    maxWidth: 320,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  sectionLabel: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 12,
    letterSpacing: 1.2,
    color: DIM,
  },
  sectionMeta: {
    fontFamily: 'Archivo_500Medium',
    fontSize: 12,
    color: DIM,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LINE,
    paddingHorizontal: 16,
    shadowColor: '#3D2A14',
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  stepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F2F0EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 12,
    color: DIM,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: LINE,
    marginLeft: 54,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: { flex: 1 },
  rowTitle: {
    fontFamily: 'Archivo_600SemiBold',
    fontSize: 16,
    letterSpacing: -0.2,
    color: INK,
  },
  rowSub: {
    fontWeight: '400',
    fontSize: 14,
    lineHeight: 19,
    color: DIM,
    marginTop: 2,
  },
  whyWeAsk: {
    marginTop: 16,
    alignSelf: 'center',
    maxWidth: 320,
  },
});
