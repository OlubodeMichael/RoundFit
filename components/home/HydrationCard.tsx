import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { WaterJarVisual } from '@/components/log/WaterJarVisual';
import {
  JAR_DISPLAY_SCALE_CARD,
  JAR_VIEW_H,
} from '@/components/log/water-jar-paths';
import { WaterQuickAdd } from '@/components/log/WaterQuickAdd';
import { GradientCard, getCardAccent } from '@/components/ui/GradientCard';
import { useToast } from '@/components/ui/Toast';
import { useWater } from '@/hooks/use-water';

const ML_PER_OZ = 29.5735;
const OZ_ROUND = (oz: number) => Math.round(oz);
const HEADER_ICON_SIZE = 32;
const JAR_STAGE_HEIGHT = JAR_VIEW_H * JAR_DISPLAY_SCALE_CARD + 8;

export interface HydrationCardPalette {
  card: string;
  cardEdge: string;
  text: string;
  textDim: string;
  textFaint: string;
  sage: string;
  water: string;
  isDark: boolean;
}

export interface HydrationCardProps {
  P: HydrationCardPalette;
  delay?: number;
  onViewAll?: () => void;
}

export function HydrationCard({ P, delay = 0, onViewAll }: HydrationCardProps) {
  const { totalMl, goalMl, logWater } = useWater();
  const toast = useToast();
  const [bumpToken, setBumpToken] = useState(0);
  const accent = getCardAccent('water', P.isDark);
  const palette = { card: P.card, cardEdge: P.cardEdge, isDark: P.isDark };

  const goalOz = goalMl / ML_PER_OZ;
  const totalOz = totalMl / ML_PER_OZ;
  const progress = Math.min(totalMl / Math.max(goalMl, 1), 1);
  const pct = Math.round(progress * 100);
  const remainOz = Math.max(0, goalOz - totalOz);
  const isComplete = progress >= 1;

  const handleAdd = async (ml: number) => {
    try {
      await logWater(ml);
      setBumpToken((t) => t + 1);
    } catch {
      toast.error('Could not save', 'Please try again.');
    }
  };

  return (
    <GradientCard
      variant="water"
      palette={palette}
      corner="top-right"
      delay={delay}
    >
      <View style={s.header}>
        <View style={s.headerMain}>
          <Ionicons name="water" size={HEADER_ICON_SIZE} color={accent.iconBg} />
          <View style={s.headerCopy}>
            <Text style={[s.headerTitle, { color: P.text }]}>Hydration</Text>
            <Text style={[s.headerCaption, { color: P.textDim }]}>
              {isComplete ? 'Goal reached' : `${pct}% of daily goal`}
            </Text>
          </View>
        </View>
        {onViewAll ? (
          <TouchableOpacity
            onPress={onViewAll}
            activeOpacity={0.7}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="View water log"
          >
            <Ionicons name="chevron-forward" size={16} color={P.textFaint} />
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={s.progressRow}>
        <View
          style={s.jarStage}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${pct} percent of daily hydration goal`}
          accessibilityValue={{ min: 0, max: 100, now: pct }}
        >
          <WaterJarVisual
            progress={progress}
            isComplete={isComplete}
            bumpToken={bumpToken}
            scale={JAR_DISPLAY_SCALE_CARD}
          />
        </View>

        <View style={s.stats}>
          <Text
            style={[
              s.amount,
              {
                color: P.text,
                fontFamily: P.isDark ? 'BarlowCondensed_800ExtraBold' : 'BarlowCondensed_700Bold',
              },
            ]}
          >
            {OZ_ROUND(totalOz)}
            <Text style={[s.amountUnit, { color: P.textDim }]}> fl oz</Text>
          </Text>
          <Text style={[s.goalLine, { color: P.textFaint }]}>
            of {OZ_ROUND(goalOz)} oz goal
          </Text>
          <Text
            style={[s.remainLine, { color: isComplete ? P.sage : P.water }]}
          >
            {isComplete
              ? 'Nice work today'
              : `${OZ_ROUND(remainOz)} oz to go`}
          </Text>
        </View>
      </View>

      <View style={s.quickAdd}>
        <WaterQuickAdd onAdd={handleAdd} />
      </View>
    </GradientCard>
  );
}

const s = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 4,
    gap: 8,
  },
  headerMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  headerCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.45,
    lineHeight: 24,
  },
  headerCaption: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: -0.15,
    lineHeight: 18,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  jarStage: {
    width: 58,
    minHeight: JAR_STAGE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  amount: {
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'],
  },
  amountUnit: {
    fontSize: 16,
    fontWeight: '600',
  },
  goalLine: {
    fontSize: 13,
    fontWeight: '500',
  },
  remainLine: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  quickAdd: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 16,
  },
});
