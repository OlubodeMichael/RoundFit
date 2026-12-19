/**
 * Counts the sheets, modals and popups on screen right now.
 *
 * The app tour (context/tour-context.tsx) never shows a hint while one is
 * open. Native `<Modal>`s draw above everything, so without this a hint could
 * appear hidden underneath one, or pop up the moment it closes mid-task.
 * `AppModal` registers itself; standalone `<Modal>`s that can appear over a tab
 * screen register with `useRegisterOverlay(visible)`.
 */
import { useEffect, useSyncExternalStore } from 'react';

let openCount = 0;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/** Marks one overlay open for as long as `active` is true. */
export function useRegisterOverlay(active: boolean) {
  useEffect(() => {
    if (!active) return;
    openCount += 1;
    emit();
    return () => {
      openCount = Math.max(openCount - 1, 0);
      emit();
    };
  }, [active]);
}

export function getOpenOverlayCount(): number {
  return openCount;
}

export function useIsOverlayOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => openCount > 0,
    () => openCount > 0,
  );
}
