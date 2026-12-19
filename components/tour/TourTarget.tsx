import { useCallback, useRef, type ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { TargetId } from '@/lib/tour/hints';
import { registerTarget, unregisterTarget } from '@/lib/tour/targets';

/**
 * Marks an element the app tour can spotlight. Renders a plain View (never
 * collapsed, so it can be measured) and adds no behaviour of its own.
 */
export function TourTarget({
  id,
  children,
  style,
  enabled = true,
}: {
  id: TargetId;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** False renders the same View without registering it. */
  enabled?: boolean;
}) {
  const current = useRef<View | null>(null);
  const setRef = useCallback(
    (view: View | null) => {
      unregisterTarget(id, current.current);
      if (view && enabled) registerTarget(id, view);
      current.current = view;
    },
    [id, enabled],
  );

  return (
    <View ref={setRef} collapsable={false} style={style}>
      {children}
    </View>
  );
}
