/**
 * Pure rules for the app tour: which part (if any) may show now. No React and
 * no storage, so it is unit tested (__tests__/tour-select.test.ts).
 */
import type { HintId, PageHintId, TourScreen } from './hints';

export interface TourState {
  completed: HintId[];
  /** "Skip tips" on a page hint: nothing more until re-enabled from Help. */
  skippedAll: boolean;
}

export const EMPTY_TOUR_STATE: TourState = {
  completed: [],
  skippedAll: false,
};

export interface PickInputs {
  screen: TourScreen | null;
  state: TourState;
  /** The page hint already shown this session, if any (max one). */
  sessionPageHint: PageHintId | null;
}

/** Tab-root screen for a router segment path. */
export function resolveScreen(segments: readonly string[]): TourScreen | null {
  if (segments[0] !== '(tabs)') return null;
  const [, tab, sub, sub2] = segments;
  const isRoot = (s?: string) => !s || s === 'index';
  if (isRoot(tab)) return 'home';
  if (tab === 'insights') return isRoot(sub) ? 'insights' : 'other';
  if (tab === 'log') {
    if (isRoot(sub)) return 'log_hub';
    if (sub === 'food' && isRoot(sub2)) return 'food_log';
    return 'other';
  }
  if (tab === 'progress') return isRoot(sub) ? 'progress' : 'other';
  if (tab === 'profile') return isRoot(sub) ? 'profile' : 'other';
  return 'other';
}

export function daysSince(iso: string | null | undefined, now = Date.now()): number {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return 0;
  return Math.max(Math.floor((now - t) / 86_400_000), 0);
}

/**
 * The part of the tour allowed on `screen` right now, or null. Order: the
 * welcome card, then the Home walkthrough (both on Home), then page hints.
 */
export function pickHint({ screen, state, sessionPageHint }: PickInputs): HintId | null {
  if (!screen || state.skippedAll) return null;
  const done = (id: HintId) => state.completed.includes(id);

  if (!done('welcome')) return screen === 'home' ? 'welcome' : null;
  if (!done('home_tour')) return screen === 'home' ? 'home_tour' : null;

  const page = (id: PageHintId, on: TourScreen): boolean =>
    screen === on && !done(id) && (sessionPageHint === null || sessionPageHint === id);

  // Right after the walkthrough ends or is skipped the app lands on Profile;
  // point at "Replay app tour" before anything else there.
  if (screen === 'profile' && !done('replay_tour')) return 'replay_tour';
  if (page('progress_trends', 'progress')) return 'progress_trends';
  if (page('profile_badges', 'profile')) return 'profile_badges';
  return null;
}

export function withCompleted(state: TourState, ids: HintId[]): TourState {
  const add = ids.filter((id) => !state.completed.includes(id));
  return add.length ? { ...state, completed: [...state.completed, ...add] } : state;
}
