/**
 * App tour content. See APP_TOUR_PLAN.md (§0 has what changed from the plan).
 *
 * 1. `welcome`: a centred "Welcome to RoundFit" card on the first Home view.
 * 2. `home_tour`: a walkthrough paged with Next. It spotlights each part of
 *    Home and then each button in the tab bar, and says what it is for. The
 *    user only reads and taps Next; nothing underneath can be tapped.
 *    Its last step is on Profile: it points at "Replay app tour" so people
 *    know where it lives. Skip jumps straight to that step.
 * 3. Page hints: the first time Progress or Profile is opened, one card
 *    explains that page. At most one per app session.
 */
import type { MascotAction } from '@/components/mascot/LivingMascot';

export type HintId = 'welcome' | 'home_tour' | 'progress_trends' | 'profile_badges';

/** Elements the tour can spotlight. Wrapped in the UI with `<TourTarget id=…>`. */
export type TargetId =
  | 'calorie_budget'
  | 'home_activity'
  | 'home_coaching'
  | 'home_readiness'
  | 'home_insight'
  | 'home_water'
  | 'home_meals'
  | 'home_workouts'
  | 'tab_home'
  | 'insights_tab'
  | 'tab_progress'
  | 'tab_profile'
  | 'burn_record'
  | 'log_fab'
  | 'profile_replay'
  | 'progress_weight'
  | 'profile_badges';

/** Targets that live in the floating tab bar, below the scrolling content. */
export const TAB_BAR_TARGETS: readonly TargetId[] = [
  'tab_home',
  'insights_tab',
  'tab_progress',
  'tab_profile',
  'burn_record',
  'log_fab',
];

/** Tab-root screens the tour knows about. `other` is any deeper screen. */
export type TourScreen =
  | 'home'
  | 'insights'
  | 'log_hub'
  | 'food_log'
  | 'progress'
  | 'profile'
  | 'other';

export interface TourStep {
  target: TargetId;
  title: string;
  body: string;
  mascot: MascotAction;
  /** Tab the step is on. Default Home. */
  screen?: 'home' | 'profile';
}

export const WELCOME = {
  title: 'Welcome to RoundFit',
  body: "I'm here to help you eat to your goal, train well and recover properly. Let me show you around.",
  mascot: 'wave' as MascotAction,
};

/**
 * The Home walkthrough, in order. A step whose card is not on screen (some
 * only appear once there is data, like Readiness) is skipped automatically.
 */
export const HOME_TOUR: TourStep[] = [
  {
    target: 'calorie_budget',
    title: 'Your calorie budget',
    body: "What you've eaten today and what's left. It updates every time you log a meal.",
    mascot: 'idle',
  },
  {
    target: 'home_activity',
    title: 'Steps, eaten and burn',
    body: 'Your steps and calories in and out. Tap any day in the week strip to see that day.',
    mascot: 'idle',
  },
  {
    target: 'home_coaching',
    title: 'Your focus for today',
    body: "One thing to focus on today, based on how you're eating, sleeping and recovering. Tap it to see why.",
    mascot: 'idle',
  },
  {
    target: 'home_readiness',
    title: 'Readiness',
    body: 'How ready your body is to train today, from your sleep and recovery.',
    mascot: 'idle',
  },
  {
    target: 'home_insight',
    title: 'Daily insight',
    body: 'A short read on your day. Tap it for the full insight.',
    mascot: 'idle',
  },
  {
    target: 'home_water',
    title: 'Water',
    body: "How much you've drunk today. Add water in one tap.",
    mascot: 'idle',
  },
  {
    target: 'home_meals',
    title: "Today's meals",
    body: "Everything you've eaten today, by meal. Tap Log a meal to add one.",
    mascot: 'idle',
  },
  {
    target: 'home_workouts',
    title: 'Workouts',
    body: 'Your workouts for the day, including ones from Apple Health.',
    mascot: 'idle',
  },
  {
    target: 'tab_home',
    title: 'Home',
    body: "Your day at a glance. This is where you are now.",
    mascot: 'idle',
  },
  {
    target: 'insights_tab',
    title: 'Insights',
    body: 'Your daily read and weekly report, with patterns from your eating, sleep and training.',
    mascot: 'idle',
  },
  {
    target: 'tab_progress',
    title: 'Progress',
    body: "Your weight, calories and recovery over time, so you can see what's working.",
    mascot: 'idle',
  },
  {
    target: 'tab_profile',
    title: 'Profile',
    body: 'Your goals, settings, Apple Health connection and badges.',
    mascot: 'idle',
  },
  {
    target: 'burn_record',
    title: 'Start a workout',
    body: "Tap the record button to start a live workout. Pick an activity and I'll coach you toward your burn goal.",
    mascot: 'idle',
  },
  {
    target: 'log_fab',
    title: 'Log anything',
    body: 'Meals, water, sleep, weight and workouts all start here. Tap + whenever you want to add something.',
    mascot: 'idle',
  },
  {
    target: 'profile_replay',
    screen: 'profile',
    title: 'Take the tour again anytime',
    body: "That's the tour! Want a refresher later? Tap Replay app tour here in Profile.",
    mascot: 'celebrate',
  },
];

/** The last walkthrough step: "Replay app tour" on Profile. Skip jumps here. */
export const REPLAY_STEP = HOME_TOUR.length - 1;

export function stepScreen(i: number): 'home' | 'profile' {
  return HOME_TOUR[i]?.screen ?? 'home';
}

export type PageHintId = Extract<HintId, 'progress_trends' | 'profile_badges'>;

export interface PageHint {
  id: PageHintId;
  target: TargetId;
  title: string;
  body: string;
  mascot: MascotAction;
}

export const PAGE_HINTS: Record<PageHintId, PageHint> = {
  progress_trends: {
    id: 'progress_trends',
    target: 'progress_weight',
    title: 'Your trends',
    body: 'Your weight and calorie trends build up here. Give it a week to see the pattern.',
    mascot: 'idle',
  },
  profile_badges: {
    id: 'profile_badges',
    target: 'profile_badges',
    title: 'Badges',
    body: "Badges you earn for streaks and goals live here. Tap to see what's next.",
    mascot: 'wave',
  },
};

export function isPageHint(id: HintId): id is PageHintId {
  return id === 'progress_trends' || id === 'profile_badges';
}

/** Wait after landing on a screen, so cards finish animating in first. */
export const SHOW_DELAY_MS: Record<HintId, number> = {
  welcome: 1100,
  home_tour: 450,
  progress_trends: 900,
  profile_badges: 700,
};
