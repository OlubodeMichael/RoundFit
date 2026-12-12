import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

interface Props {
  /** The style the screen's root View used to have. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/**
 * Root container for onboarding steps. The steps are laid out to fit one
 * iPhone screen, but smaller viewports (iPad compatibility mode, large
 * Dynamic Type) can push content past the fold. This keeps the layout
 * identical when everything fits (flexGrow fills the screen, no bounce) and
 * lets the screen scroll only when it doesn't.
 */
export function OnboardingScroll({ style, children }: Props) {
  // `flex: 1` on a content container pins it to the viewport height and
  // blocks scrolling, so it's swapped for flexGrow.
  const { flex: _flex, ...content } = StyleSheet.flatten(style) ?? {};
  return (
    <ScrollView
      style={[s.scroll, content.backgroundColor ? { backgroundColor: content.backgroundColor } : null]}
      contentContainerStyle={[content, s.grow]}
      alwaysBounceVertical={false}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  scroll: { flex: 1 },
  grow: { flexGrow: 1 },
});
