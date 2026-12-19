/**
 * App tour gatekeeper. Decides which part of the tour, if any, may show now,
 * runs the Home walkthrough step by step, and records progress.
 *
 * Mounted in `app/(tabs)/_layout.tsx`, so it only runs inside the tabs: never
 * over onboarding, auth or the paywall. The rules live in `lib/tour/select.ts`.
 */
import { useRouter, useSegments } from 'expo-router';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Keyboard, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/auth-context';
import { useWorkoutSession } from '@/context/workout-session-context';
import {
  HOME_TOUR,
  PAGE_HINTS,
  SHOW_DELAY_MS,
  TAB_BAR_TARGETS,
  isPageHint,
  type HintId,
  type PageHintId,
  type TargetId,
} from '@/lib/tour/hints';
import { posthog } from '@/lib/posthog';
import {
  daysSince,
  EMPTY_TOUR_STATE,
  pickHint,
  resolveScreen,
  withCompleted,
  type TourState,
} from '@/lib/tour/select';
import {
  getTourScroller,
  measureTarget,
  type TargetRect,
  type TourScrollerKey,
} from '@/lib/tour/targets';
import { loadTourState, saveTourState } from '@/lib/tour/tour-store';
import { useIsOverlayOpen } from '@/utils/overlay-registry';

export interface ActiveHint {
  id: HintId;
  /** Index into HOME_TOUR while the walkthrough runs; 0 otherwise. */
  step: number;
  /** Spotlit element in window coordinates; null for the centred welcome card. */
  rect: TargetRect | null;
}

interface TourContextValue {
  active: ActiveHint | null;
  /** Steps of the walkthrough that will actually show (cards on screen). */
  tourLength: number;
  /** Position of the current step among those, from 1. */
  tourPosition: number;
  /** Between walkthrough steps, while Home scrolls to the next card. */
  moving: boolean;
  /** Welcome card, "Show me around". */
  startTour: () => void;
  /** Walkthrough Next (Done on the last step). */
  next: () => void;
  /** Welcome or walkthrough "Skip": end the walkthrough, keep page hints on. */
  skipTour: () => void;
  /** Page hint "Got it". */
  gotIt: (id: PageHintId) => void;
  /** Page hint "Skip tips": turn every remaining hint off. */
  skipAll: () => void;
  /** Profile > Help "Show tips again": the whole tour plays again. */
  showTipsAgain: () => void;
  /** Dev sheets: wipe all tour progress for this account. */
  devReset: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

const TAB_BAR_RESERVE = 110; // floating tab bar + record button above the safe area
const TOP_MARGIN = 12;
/** Less of a card than this in view and the step is skipped. */
const MIN_VISIBLE = 44;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function TourProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { status: workoutStatus } = useWorkoutSession();
  const overlayOpen = useIsOverlayOpen();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const { height: windowH } = useWindowDimensions();

  const screen = resolveScreen(segments as readonly string[]);
  const userId = user?.id ?? null;
  const daysSinceSignup = daysSince(user?.createdAt);

  const [state, setStateRaw] = useState<TourState | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [active, setActive] = useState<ActiveHint | null>(null);
  const [sessionPageHint, setSessionPageHint] = useState<PageHintId | null>(null);
  const [keyboardUp, setKeyboardUp] = useState(false);
  // Page hints whose target was off screen on this visit; cleared on the next screen.
  const [skippedThisVisit, setSkippedThisVisit] = useState<ReadonlySet<HintId>>(new Set());
  // Walkthrough steps whose card is not on screen, so the counter leaves them out.
  const [missingSteps, setMissingSteps] = useState<ReadonlySet<number>>(new Set());
  const [moving, setMoving] = useState(false);

  const activeRef = useRef<ActiveHint | null>(null);
  activeRef.current = active;
  // Where the walkthrough resumes if a popup interrupts it.
  const resumeStep = useRef(0);
  // Bumped on every step change, so an older, slower measurement cannot land late.
  const run = useRef(0);

  // ── Load / save ───────────────────────────────────────────────────────────
  useEffect(() => {
    setStateRaw(null);
    setLoadedFor(null);
    setActive(null);
    setSessionPageHint(null);
    resumeStep.current = 0;
    if (!userId) return;
    let cancelled = false;
    void loadTourState(userId).then((s) => {
      if (cancelled) return;
      setStateRaw(s);
      setLoadedFor(userId);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setState = useCallback(
    (update: (prev: TourState) => TourState) => {
      setStateRaw((prev) => {
        if (!prev || !userId) return prev;
        const next = update(prev);
        if (next !== prev) void saveTourState(userId, next);
        return next;
      });
    },
    [userId],
  );

  const ready = state !== null && loadedFor === userId;

  const track = useCallback(
    (event: string, props: Record<string, unknown> = {}) => {
      posthog.capture(event, { screen, days_since_signup: daysSinceSignup, ...props });
    },
    [screen, daysSinceSignup],
  );

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardUp(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardUp(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    setSkippedThisVisit(new Set());
  }, [screen]);

  // ── Which part ────────────────────────────────────────────────────────────
  const workoutRunning =
    workoutStatus === 'active' || workoutStatus === 'paused' || workoutStatus === 'completing';
  const gateOpen = ready && !!screen && !overlayOpen && !keyboardUp && !workoutRunning;

  const candidate = useMemo<HintId | null>(() => {
    if (!gateOpen || !state) return null;
    const id = pickHint({ screen, state, sessionPageHint });
    return id && !skippedThisVisit.has(id) ? id : null;
  }, [gateOpen, state, screen, sessionPageHint, skippedThisVisit]);

  // ── Measuring ─────────────────────────────────────────────────────────────
  const topLimit = insets.top + TOP_MARGIN;
  const bottomLimit = windowH - insets.bottom - TAB_BAR_RESERVE;

  /**
   * Window rect of a target, scrolling Home first if it is out of view. A card
   * taller than the visible area is spotlit from its top down to the tab bar.
   */
  const locate = useCallback(
    async (target: TargetId, scrollKey: TourScrollerKey | null): Promise<TargetRect | null> => {
      let rect: TargetRect | null = null;
      for (let attempt = 0; attempt < 3 && !rect; attempt++) {
        rect = await measureTarget(target);
        if (!rect) await sleep(200);
      }
      if (!rect) return null;
      if (TAB_BAR_TARGETS.includes(target)) return rect;

      const room = bottomLimit - topLimit;
      const fits = (r: TargetRect) =>
        r.y >= topLimit - 1 && r.y + Math.min(r.height, room) <= bottomLimit + 1;

      if (!fits(rect)) {
        const scroller = scrollKey ? getTourScroller(scrollKey) : null;
        if (!scroller) return null;
        // A short card sits a little below the top; a tall one at the top.
        const wantY = rect.height < room * 0.6 ? topLimit + room * 0.12 : topLimit;
        scroller.scrollBy(rect.y - wantY);
        await sleep(420);
        rect = await measureTarget(target);
        if (!rect) return null;
      }
      // Spotlight the part that is in view. The last card on Home cannot scroll
      // fully clear of the tab bar (the page ends a little short of it), and a
      // tall card can be bigger than the view. Skipping those changed the
      // "n of m" count mid-walkthrough; only skip if barely anything shows.
      const top = Math.max(rect.y, topLimit);
      const bottom = Math.min(rect.y + rect.height, bottomLimit);
      if (bottom - top < MIN_VISIBLE) return null;
      return { ...rect, y: top, height: bottom - top };
    },
    [topLimit, bottomLimit],
  );

  /**
   * After the walkthrough ends or is skipped: go to Profile, where the
   * `replay_tour` tip points at "Replay app tour".
   */
  const router = useRouter();
  const goToReplay = useCallback(() => {
    setTimeout(() => router.navigate('/(tabs)/profile'), 250);
  }, [router]);

  /** Show walkthrough step `from`, or the next one whose card is on screen. */
  const showStep = useCallback(
    async (from: number) => {
      const token = ++run.current;
      if (activeRef.current) setMoving(true);
      for (let i = from; i < HOME_TOUR.length; i++) {
        const rect = await locate(HOME_TOUR[i].target, 'home');
        if (token !== run.current) return;
        if (rect) {
          resumeStep.current = i;
          setMoving(false);
          setActive({ id: 'home_tour', step: i, rect });
          track('tour_step_shown', { hint_id: 'home_tour', step: i, target: HOME_TOUR[i].target });
          return;
        }
        setMissingSteps((prev) => (prev.has(i) ? prev : new Set(prev).add(i)));
      }
      // Past the last step: the walkthrough is done.
      if (token !== run.current) return;
      setMoving(false);
      setActive(null);
      getTourScroller('home')?.scrollToTop();
      resumeStep.current = 0;
      setState((prev) => withCompleted(prev, ['home_tour']));
      track('tour_hint_completed', { hint_id: 'home_tour' });
      goToReplay();
    },
    [locate, setState, track, goToReplay],
  );

  // ── Showing the candidate ─────────────────────────────────────────────────
  useEffect(() => {
    if (!candidate) {
      run.current++;
      setMoving(false);
      setActive(null);
      return;
    }
    if (activeRef.current?.id === candidate) return;
    setActive(null);
    let cancelled = false;

    const timer = setTimeout(async () => {
      if (cancelled) return;
      if (candidate === 'welcome') {
        setActive({ id: 'welcome', step: 0, rect: null });
        track('tour_hint_shown', { hint_id: 'welcome' });
        return;
      }
      if (candidate === 'home_tour') {
        // Find the cards that are not there for this user (they measure as
        // nothing even when scrolled out of view), so "3 of 11" is right from
        // the first step.
        const found = await Promise.all(HOME_TOUR.map((s) => measureTarget(s.target)));
        if (cancelled) return;
        setMissingSteps(new Set(found.flatMap((r, i) => (r ? [] : [i]))));
        void showStep(resumeStep.current);
        return;
      }
      if (isPageHint(candidate)) {
        // The replay tip may sit below the fold on Profile; the others wait
        // for a visit where their card is already in view.
        const rect = await locate(
          PAGE_HINTS[candidate].target,
          candidate === 'replay_tour' ? 'profile' : null,
        );
        if (cancelled) return;
        if (!rect) {
          // Below the fold: try again on the next visit.
          setSkippedThisVisit((prev) => new Set(prev).add(candidate));
          return;
        }
        setActive({ id: candidate, step: 0, rect });
        setSessionPageHint(candidate);
        track('tour_hint_shown', { hint_id: candidate });
      }
    }, SHOW_DELAY_MS[candidate]);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [candidate]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Actions ───────────────────────────────────────────────────────────────
  const startTour = useCallback(() => {
    track('tour_hint_completed', { hint_id: 'welcome' });
    setActive(null);
    resumeStep.current = 0;
    setMissingSteps(new Set());
    setState((prev) => withCompleted(prev, ['welcome']));
  }, [setState, track]);

  const next = useCallback(() => {
    const cur = activeRef.current;
    if (cur?.id !== 'home_tour') return;
    void showStep(cur.step + 1);
  }, [showStep]);

  const skipTour = useCallback(() => {
    const cur = activeRef.current;
    track('tour_skipped', { hint_id: cur?.id ?? 'welcome', step: cur?.step ?? 0 });
    run.current++;
    setMoving(false);
    setActive(null);
    resumeStep.current = 0;
    getTourScroller('home')?.scrollToTop();
    setState((prev) => withCompleted(prev, ['welcome', 'home_tour']));
    goToReplay();
  }, [setState, track, goToReplay]);

  const gotIt = useCallback(
    (id: PageHintId) => {
      track('tour_hint_completed', { hint_id: id });
      setActive(null);
      setState((prev) => withCompleted(prev, [id]));
    },
    [setState, track],
  );

  const skipAll = useCallback(() => {
    track('tour_skipped_all', { hint_id: activeRef.current?.id ?? null });
    setActive(null);
    setState((prev) => ({ ...prev, skippedAll: true }));
  }, [setState, track]);

  const restart = useCallback(() => {
    run.current++;
    setActive(null);
    setSessionPageHint(null);
    setMissingSteps(new Set());
    resumeStep.current = 0;
    // Keep the "replay lives here" tip seen: whoever replays already knows.
    setState((prev) => ({
      ...EMPTY_TOUR_STATE,
      completed: prev.completed.includes('replay_tour') ? ['replay_tour'] : [],
    }));
  }, [setState]);

  const tourLength = HOME_TOUR.length - missingSteps.size;
  const tourPosition =
    active?.id === 'home_tour'
      ? active.step + 1 - [...missingSteps].filter((i) => i < active.step).length
      : 0;

  const value = useMemo<TourContextValue>(
    () => ({
      active,
      tourLength,
      tourPosition,
      moving,
      startTour,
      next,
      skipTour,
      gotIt,
      skipAll,
      showTipsAgain: restart,
      devReset: restart,
    }),
    [active, tourLength, tourPosition, moving, startTour, next, skipTour, gotIt, skipAll, restart],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

/** Null outside the tabs (the tour only runs there). */
export function useTour(): TourContextValue | null {
  return useContext(TourContext);
}
