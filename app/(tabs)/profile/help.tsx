import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import {
  BookOpen,
  ChevronDown,
  AtSign,
  Mail,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  LayoutAnimation,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';

import {
  Divider,
  NavRow,
  Section,
  SettingsScreen,
  useSettingsPalette,
  type SettingsPalette,
} from '@/components/profile/settings-ui';
import { CYCLE_ENABLED } from '@/constants/features';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// ── Content ──────────────────────────────────────────────────────────────────

const SUPPORT_EMAIL = 'support@roundfit.co';
const INSTAGRAM_URL = 'https://instagram.com/roundfit.co';

interface FaqItem {
  question: string;
  answer:   string;
}

const BASE_FAQ_ITEMS: FaqItem[] = [
  {
    question: 'How do I log a meal?',
    answer:   'Tap the + button, then Food. Snap a photo and RoundFit estimates the calories and macros, scan a barcode, search for a food, or enter it yourself.',
  },
  {
    question: 'How does calorie tracking work?',
    answer:   'RoundFit sets a daily calorie budget from your age, weight, height, activity level and goal. As you log meals, Home shows what you have eaten and what is left.',
  },
  {
    question: 'How is my daily calorie target calculated?',
    answer:   'It starts from the Mifflin-St Jeor equation, which estimates your resting energy from your age, sex, height and weight. That is multiplied by your activity level, then adjusted for your goal: 500 kcal less to lose weight, 300 kcal more to build muscle. It never goes below 1,200 kcal for women or 1,500 kcal for men. Health Sources below lists the research behind every calculation.',
  },
  {
    question: 'How do I connect Apple Health?',
    answer:   'Go to Profile, then Apple Health & Devices, and tap Connect. Once you allow access, RoundFit syncs your steps, active calories, workouts and sleep on its own.',
  },
  {
    question: 'How does sleep tracking work?',
    answer:   'With Apple Health connected and a sleep tracker such as an Apple Watch, your sleep and its stages come in on their own. You can also log bedtime and wake time yourself: tap the + button, then Sleep.',
  },
  {
    question: 'Can I edit or delete a logged entry?',
    answer:   'Yes. Tap any meal, workout or sleep entry to open it, then edit the values or delete it. Home updates straight away.',
  },
];

const CYCLE_FAQ_ITEMS: FaqItem[] = [
  {
    question: 'What do the cycle phases mean?',
    answer:   'Your cycle has four phases: Menstrual (period days, rest and gentle movement), Follicular (energy rising, good for new goals), Ovulation (peak strength and energy) and Luteal (wind down and prioritise recovery). RoundFit tracks these to give you phase-aware tips.',
  },
];

const FAQ_ITEMS: FaqItem[] = CYCLE_ENABLED
  ? [...BASE_FAQ_ITEMS, ...CYCLE_FAQ_ITEMS]
  : BASE_FAQ_ITEMS;

// ── Screen ───────────────────────────────────────────────────────────────────

export default function HelpScreen() {
  const P = useSettingsPalette();
  const router = useRouter();
  const [expanded, setExpanded] = useState<number | null>(null);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const platform = `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${Platform.Version}`;

  function toggleFaq(index: number) {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => (prev === index ? null : index));
  }

  function openEmail() {
    const subject = encodeURIComponent('RoundFit Support');
    const body = encodeURIComponent(`\n\n---\nApp version: ${appVersion}\nPlatform: ${platform}`);
    void Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`);
  }

  return (
    <SettingsScreen title="Help & Support" subtitle="Answers, ways to reach us, and app details.">
      <Section label="Common Questions" P={P}>
        {FAQ_ITEMS.map((item, i) => (
          <View key={item.question}>
            {i > 0 && <Divider P={P} inset={16} />}
            <FaqRow item={item} open={expanded === i} onToggle={() => toggleFaq(i)} P={P} />
          </View>
        ))}
      </Section>

      <Section label="Contact Us" P={P}>
        <NavRow
          icon={Mail}
          color="#F97316"
          label="Email Support"
          sub={SUPPORT_EMAIL}
          P={P}
          onPress={openEmail}
        />
        <Divider P={P} inset={64} />
        <NavRow
          icon={AtSign}
          color="#E1306C"
          label="Instagram"
          sub="@roundfit.co"
          P={P}
          onPress={() => void Linking.openURL(INSTAGRAM_URL)}
        />
      </Section>

      <Section label="Learn More" P={P}>
        <NavRow
          icon={BookOpen}
          color="#30B0C7"
          label="Health Sources"
          sub="The research behind every number"
          P={P}
          onPress={() => router.push('/(tabs)/profile/sources')}
        />
      </Section>

      <Section label="About" P={P}>
        <InfoRow label="Version" value={appVersion} P={P} />
        <Divider P={P} inset={16} />
        <InfoRow label="Platform" value={platform} P={P} />
      </Section>

      <Text style={[s.footer, { color: P.faint }]}>Made with care by the RoundFit team</Text>
    </SettingsScreen>
  );
}

// ── Pieces ───────────────────────────────────────────────────────────────────

function FaqRow({
  item,
  open,
  onToggle,
  P,
}: {
  item:     FaqItem;
  open:     boolean;
  onToggle: () => void;
  P:        SettingsPalette;
}) {
  return (
    <TouchableOpacity
      style={s.faqRow}
      onPress={onToggle}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={item.question}
    >
      <View style={s.faqHeader}>
        <Text style={[s.faqQuestion, { color: P.text }]}>{item.question}</Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <ChevronDown size={18} color={open ? P.accent : P.faint} strokeWidth={2.4} />
        </View>
      </View>
      {open && <Text style={[s.faqAnswer, { color: P.dim }]}>{item.answer}</Text>}
    </TouchableOpacity>
  );
}

function InfoRow({ label, value, P }: { label: string; value: string; P: SettingsPalette }) {
  return (
    <View style={s.infoRow} accessible accessibilityLabel={`${label}, ${value}`}>
      <Text style={[s.infoLabel, { color: P.text }]}>{label}</Text>
      <Text style={[s.infoValue, { color: P.dim }]}>{value}</Text>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  faqRow: {
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  faqQuestion: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  faqAnswer: {
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    paddingRight: 24,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  infoLabel: {
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  infoValue: {
    fontSize: 14,
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 16,
  },
});
