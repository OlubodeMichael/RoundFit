import Svg, { Path } from 'react-native-svg';

// Sticker-style icons: chunky shapes, a dark outline, water inside and a shine.
const WATER = '#38BDF8';
const OUTLINE = '#0B4F6C';
const SHINE = '#E0F7FF';
const EMPTY = 'rgba(224,247,255,0.35)';
const OUTLINE_W = 1.4;

const DROP = 'M12 2.7c-3.3 4-6 7.4-6 10.8a6 6 0 0 0 12 0c0-3.4-2.7-6.8-6-10.8z';
const GLASS = 'M5 3h14l-1.6 17.2a2 2 0 0 1-2 1.8H8.6a2 2 0 0 1-2-1.8z';
const GLASS_WATER = 'M6.3 11.5h11.4l-.85 8.8a1 1 0 0 1-1 .9H8.15a1 1 0 0 1-1-.9z';
const BOTTLE =
  'M10.5 2h3a1 1 0 0 1 1 1v2h-5V3a1 1 0 0 1 1-1z M9.5 5v1.2c0 1-2.5 1.9-2.5 4V20a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-9.8c0-2.1-2.5-3-2.5-4V5';
const BOTTLE_WATER = 'M8 12.5h8V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z';

function Shine({ d }: { d: string }) {
  return <Path d={d} stroke={SHINE} strokeWidth={1.6} strokeLinecap="round" fill="none" opacity={0.9} />;
}

export function StickerDrop({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={DROP} fill={WATER} stroke={OUTLINE} strokeWidth={OUTLINE_W} strokeLinejoin="round" />
      <Shine d="M9.2 11.5c.4-1.6 1.3-3 2.2-4.2" />
    </Svg>
  );
}

export function StickerGlass({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={GLASS} fill={EMPTY} />
      <Path d={GLASS_WATER} fill={WATER} />
      <Path d={GLASS} fill="none" stroke={OUTLINE} strokeWidth={OUTLINE_W} strokeLinejoin="round" />
      <Shine d="M7.6 5.5l.6 6" />
    </Svg>
  );
}

export function StickerBottle({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={BOTTLE} fill={EMPTY} />
      <Path d={BOTTLE_WATER} fill={WATER} />
      <Path d={BOTTLE} fill="none" stroke={OUTLINE} strokeWidth={OUTLINE_W} strokeLinejoin="round" strokeLinecap="round" />
      <Shine d="M9.3 12.5v5" />
    </Svg>
  );
}

export function StickerPlus({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 5v14M5 12h14" stroke={OUTLINE} strokeWidth={3.2} strokeLinecap="round" />
    </Svg>
  );
}
