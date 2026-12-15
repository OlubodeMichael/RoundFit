import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

// A 200° arc of chunky, rounded wedge segments that dips a little below
// horizontal at both ends. Segments light up left to right as progress grows.
const N = 12;
const SWEEP = 200;
const START = 180 - (SWEEP - 180) / 2; // 170°, screen coordinates (y down)
const GAP = 3.4; // degrees between segments
const R_OUT = 146;
const R_IN = 92;
const CORNER = 11; // rounded-corner radius, drawn with a round-join stroke

export const GAUGE_W = R_OUT * 2 + 8;
const CX = GAUGE_W / 2;
const CY = R_OUT + 4;
export const GAUGE_H = Math.ceil(CY + Math.sin(((SWEEP - 180) / 2) * (Math.PI / 180)) * R_OUT + 6);
/** Vertical centre of the empty space inside the arc, for overlaid content. */
export const GAUGE_INNER_CY = CY - 18;

function pt(r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return `${(CX + r * Math.cos(rad)).toFixed(2)} ${(CY + r * Math.sin(rad)).toFixed(2)}`;
}

/**
 * Each wedge is drawn shrunk by CORNER on every side, then filled AND stroked
 * with strokeWidth = 2 * CORNER and round joins. The stroke grows it back to
 * full size with every corner rounded.
 */
const SEGMENTS = Array.from({ length: N }, (_, i) => {
  const span = SWEEP / N;
  const a0 = START + i * span + GAP / 2;
  const a1 = START + (i + 1) * span - GAP / 2;
  const ro = R_OUT - CORNER;
  const ri = R_IN + CORNER;
  const insetO = (CORNER / ro) * (180 / Math.PI);
  const insetI = (CORNER / ri) * (180 / Math.PI);
  return [
    `M ${pt(ro, a0 + insetO)}`,
    `A ${ro} ${ro} 0 0 1 ${pt(ro, a1 - insetO)}`,
    `L ${pt(ri, a1 - insetI)}`,
    `A ${ri} ${ri} 0 0 0 ${pt(ri, a0 + insetI)}`,
    'Z',
  ].join(' ');
});

export function ChunkyArcGauge({
  progress,
  fillColor,
  trackColor,
  children,
}: {
  /** 0..1 */
  progress: number;
  fillColor: string;
  trackColor: string;
  children?: ReactNode;
}) {
  const p = Math.min(Math.max(progress, 0), 1);
  // Any intake lights at least one segment, so a first snack is visible.
  const lit = p > 0 ? Math.max(1, Math.round(p * N)) : 0;

  return (
    <View style={{ width: GAUGE_W, height: GAUGE_H }}>
      <Svg width={GAUGE_W} height={GAUGE_H}>
        {SEGMENTS.map((d, i) => {
          const color = i < lit ? fillColor : trackColor;
          return (
            <Path
              key={i}
              d={d}
              fill={color}
              stroke={color}
              strokeWidth={CORNER * 2}
              strokeLinejoin="round"
            />
          );
        })}
      </Svg>
      <View style={[StyleSheet.absoluteFill, s.center, { top: GAUGE_INNER_CY - 62 }]} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', bottom: undefined },
});
