import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

/**
 * A vertical list that bends away at its top and bottom edges, like the
 * "Burn it off" activity list: items near an edge tilt back, shrink and fade,
 * while the middle of the viewport stays flat and fully readable.
 *
 * Wrap every item in <CurvedItem> as a DIRECT child of <CurvedScroll> so its
 * measured y is a content offset. Items can have any height.
 */

const CurveContext = createContext<{ scrollY: Animated.Value; viewportH: number }>({
  scrollY: new Animated.Value(0),
  viewportH: 0,
});

/** Share of the viewport at each edge where the curve happens. */
const EDGE = 0.2;

export function CurvedScroll({
  children,
  onScrollY,
  onLayout,
  ...props
}: Omit<ScrollViewProps, 'onScroll'> & {
  children: ReactNode;
  /** Plain callback with the scroll offset (e.g. for a modal's drag-to-dismiss). */
  onScrollY?: (y: number) => void;
}) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const [viewportH, setViewportH] = useState(0);

  return (
    <CurveContext.Provider value={{ scrollY, viewportH }}>
      <Animated.ScrollView
        {...props}
        scrollEventThrottle={16}
        onLayout={(e) => {
          setViewportH(e.nativeEvent.layout.height);
          onLayout?.(e);
        }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: true,
          listener: onScrollY
            ? (e: NativeSyntheticEvent<NativeScrollEvent>) => onScrollY(e.nativeEvent.contentOffset.y)
            : undefined,
        })}
      >
        {children}
      </Animated.ScrollView>
    </CurveContext.Provider>
  );
}

export function CurvedItem({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { scrollY, viewportH } = useContext(CurveContext);
  const [frame, setFrame] = useState<{ y: number; h: number } | null>(null);

  const onLayout = (e: LayoutChangeEvent) => {
    const { y, height } = e.nativeEvent.layout;
    if (!frame || frame.y !== y || frame.h !== height) setFrame({ y, h: height });
  };

  if (!frame || viewportH === 0) {
    return <Animated.View style={style} onLayout={onLayout}>{children}</Animated.View>;
  }

  // scrollY at which this item's centre sits on the bottom edge, the end of the
  // bottom curve, the start of the top curve, and the top edge.
  const c = frame.y + frame.h / 2;
  // The top curve only starts once you scroll, so the first items sit flat at rest.
  const topStart = Math.min(c, Math.max(0, c - viewportH * EDGE));
  const input = [c - viewportH, c - viewportH * (1 - EDGE), topStart, Math.max(c, topStart + 1)];
  const curve = {
    opacity: scrollY.interpolate({ inputRange: input, outputRange: [0.35, 1, 1, 0.35], extrapolate: 'clamp' }),
    transform: [
      { perspective: 800 },
      {
        rotateX: scrollY.interpolate({
          inputRange: input,
          outputRange: ['-32deg', '0deg', '0deg', '32deg'],
          extrapolate: 'clamp',
        }),
      },
      { scale: scrollY.interpolate({ inputRange: input, outputRange: [0.86, 1, 1, 0.86], extrapolate: 'clamp' }) },
    ],
  };

  return <Animated.View style={[style, curve]} onLayout={onLayout}>{children}</Animated.View>;
}
