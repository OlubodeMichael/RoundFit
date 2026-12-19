import Ionicons from "@expo/vector-icons/Ionicons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  LivingMascot,
  actionFromDirective,
} from "@/components/mascot/LivingMascot";
import { ListCard, listColors } from "@/components/home/ListCard";
import * as Haptics from "expo-haptics";
import { AppModal } from "@/components/ui/AppModal";
import { SheetDivider, SheetGroup, SheetLabel, useSheetColors } from "@/components/ui/sheet-kit";
import { useCoachingBadge } from "@/hooks/use-coaching-badge";
import { useDailyCoaching } from "@/hooks/use-daily-coaching";
import { usePalette } from "@/lib/log-theme";
import type {
  CoachingFocus,
  Directive,
  DailyCoachingDecision,
} from "@/types/daily-coaching";
import type { CoachingMessageSource } from "@/utils/resolve-coaching-message";
import { stripEmDashes } from "@/utils/strip-em-dashes";
import { TourTarget } from "@/components/tour/TourTarget";

type IoniconsName = React.ComponentProps<typeof Ionicons>["name"];
type Palette = ReturnType<typeof usePalette>;

const FOCUS_ICON: Record<CoachingFocus, IoniconsName> = {
  training: "barbell",
  nutrition: "restaurant",
  hydration: "water",
  sleep: "moon",
  recovery: "bed",
};

/** Directive → accent key on the log-theme palette. */
function accentFor(directive: Directive, P: Palette): { main: string; soft: string } {
  switch (directive) {
    case "train_hard":
      return { main: P.calories, soft: P.caloriesSoft };
    case "moderate":
      return { main: P.carbs, soft: P.carbsSoft };
    case "light":
      return { main: P.water, soft: P.waterSoft };
    case "rest":
      return { main: P.sleep, soft: P.sleepSoft };
  }
}

const FOCUS_LABEL: Record<CoachingFocus, string> = {
  training: "Training",
  nutrition: "Nutrition",
  hydration: "Hydration",
  sleep: "Sleep",
  recovery: "Recovery",
};

const CONFIDENCE_CHIP: Record<DailyCoachingDecision["confidence"], string | null> = {
  full: null,
  partial: "Partial data",
  minimal: "Go by feel",
};

const SOURCE_LABEL: Record<CoachingMessageSource, string> = {
  apple_fm: "Phrased on your device",
  openai: "Phrased by RoundFit AI",
  template: "Standard guidance",
};

export interface CoachingCardProps {
  delay?: number;
}

/**
 * The daily coach surface. Mounts the Phase-2 decision hook, broadcasts the real
 * directive through the mascot (never a mismatched mood), and offers an honest
 * "Why this?" affordance that shows the deterministic reason + what was considered
 * and dropped. Always renders SOMETHING once a decision exists — the hook guarantees
 * a template message even offline.
 */
export function CoachingCard({ delay = 0 }: CoachingCardProps) {
  const P = usePalette();
  const C = useSheetColors();
  const { decision, message } = useDailyCoaching();
  const { count: badge, markOpened } = useCoachingBadge(decision);
  const [whyOpen, setWhyOpen] = useState(false);

  const accent = useMemo(
    () => (decision ? accentFor(decision.directive, P) : null),
    [decision, P],
  );

  if (!decision || !message || !accent) return null;
  // Messages cached before em dashes were stripped at the source.
  const title = stripEmDashes(message.title);
  const body = stripEmDashes(message.message);

  const mascotAction = actionFromDirective(decision.directive);
  const focusIcon = FOCUS_ICON[decision.focus];
  const chip = CONFIDENCE_CHIP[decision.confidence];

  const openWhy = () => {
    markOpened();
    setWhyOpen(true);
  };

  const gap = decision.nutrition_gap;
  const c = listColors(P.isDark);

  return (
    <>
      <TourTarget id="home_coaching">
      <ListCard card={P.card} isDark={P.isDark} delay={delay}>
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            openWhy();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Coach: ${title}. ${body}. Tap for why.`}
          style={({ pressed }) => [s.body, pressed && { backgroundColor: c.track }]}
        >
          {/* Coach + today's call */}
          <View style={s.head}>
            <View style={[s.mascotBubble, { backgroundColor: accent.soft }]}>
              <LivingMascot action={mascotAction} size={56} />
              {badge > 0 && (
                <View style={[s.badge, { backgroundColor: accent.main, borderColor: P.card }]}>
                  <Text style={s.badgeText}>{badge}</Text>
                </View>
              )}
            </View>
            <View style={s.headCopy}>
              <Text style={[s.eyebrow, { color: c.secondary }]}>Today&apos;s coach</Text>
              <Text style={[s.title, { color: c.label }]} numberOfLines={1}>
                {title}
              </Text>
              <View style={s.chips}>
                <View style={[s.chip, { backgroundColor: accent.soft }]}>
                  <Ionicons name={focusIcon} size={12} color={accent.main} />
                  <Text style={[s.chipText, { color: accent.main }]}>{FOCUS_LABEL[decision.focus]}</Text>
                </View>
                {chip && (
                  <View style={[s.chip, { backgroundColor: c.track }]}>
                    <Text style={[s.chipText, { color: c.secondary }]}>{chip}</Text>
                  </View>
                )}
              </View>
            </View>
          </View>

          {/* The coach "speaking": message in a soft bubble */}
          <View style={[s.bubble, { backgroundColor: c.track }]}>
            <View style={[s.bubbleTail, { backgroundColor: c.track }]} />
            <Text style={[s.message, { color: c.label }]}>{body}</Text>
          </View>

          <View style={s.whyRow}>
            <Text style={[s.whyText, { color: accent.main }]}>Why this?</Text>
            <Ionicons name="chevron-forward" size={15} color={accent.main} />
          </View>
        </Pressable>
      </ListCard>
      </TourTarget>

      <AppModal
        visible={whyOpen}
        onClose={() => setWhyOpen(false)}
        title="Why this?"
        sheetHeight="auto"
      >
        <ScrollView
          style={s.modalScroll}
          contentContainerStyle={s.modalBody}
          showsVerticalScrollIndicator={false}
        >
          <SheetLabel>Today&apos;s call</SheetLabel>
          <SheetGroup style={s.reasonCard}>
            <Text style={[s.reason, { color: C.label }]}>
              {decision.primary_reason}
            </Text>
            {gap && (
              <Text style={[s.detailText, { color: C.secondary }]}>
                Averaging {Math.round(gap.avg_consumed)}
                {gap.nutrient === "protein" ? "g" : " cal"} of{" "}
                {Math.round(gap.target)}
                {gap.nutrient === "protein" ? "g" : " cal"} {gap.nutrient} across{" "}
                {gap.days_under} of {gap.logged_days} logged{" "}
                {gap.logged_days === 1 ? "day" : "days"}.
              </Text>
            )}
          </SheetGroup>

          {decision.dropped.length > 0 && (
            <>
              <SheetLabel style={s.labelGap}>Also considered</SheetLabel>
              <SheetGroup>
                {decision.dropped.map((d, i) => (
                  <View key={i}>
                    {i > 0 && <SheetDivider />}
                    <Text style={[s.droppedText, { color: C.label }]}>{d}</Text>
                  </View>
                ))}
              </SheetGroup>
              <Text style={[s.droppedNote, { color: C.secondary }]}>
                Held back so today stays focused on one thing.
              </Text>
            </>
          )}

          <Text style={[s.sourceNote, { color: C.tertiary }]}>
            {SOURCE_LABEL[message.source]}
          </Text>
        </ScrollView>
      </AppModal>
    </>
  );
}

const s = StyleSheet.create({
  body: {
    padding: 16,
    gap: 14,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  mascotBubble: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -2,
    right: -2,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    paddingHorizontal: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  headCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontSize: 15,
    fontWeight: "500",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 4,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  // Small rotated square pointing up at the mascot, so the bubble reads as speech.
  bubbleTail: {
    position: "absolute",
    top: -5,
    left: 30,
    width: 12,
    height: 12,
    borderRadius: 2,
    transform: [{ rotate: "45deg" }],
  },
  message: {
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: -0.2,
  },
  whyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  whyText: {
    fontSize: 15,
    fontWeight: "600",
  },
  // Modal
  modalScroll: { flexGrow: 0, flexShrink: 1 },
  modalBody: {
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  reasonCard: {
    padding: 16,
    gap: 8,
  },
  reason: {
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.4,
    lineHeight: 23,
  },
  detailText: {
    fontSize: 15,
    lineHeight: 20,
  },
  labelGap: { marginTop: 20 },
  droppedText: {
    fontSize: 17,
    letterSpacing: -0.4,
    lineHeight: 22,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  droppedNote: {
    fontSize: 13,
    marginTop: 8,
    paddingHorizontal: 4,
  },
  sourceNote: {
    fontSize: 13,
    marginTop: 20,
    paddingHorizontal: 4,
  },
});
