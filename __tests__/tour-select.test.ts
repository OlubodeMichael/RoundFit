import {
  daysSince,
  EMPTY_TOUR_STATE,
  pickHint,
  resolveScreen,
  withCompleted,
  type PickInputs,
  type TourState,
} from '@/lib/tour/select';
import { HOME_TOUR, TAB_BAR_TARGETS, type HintId } from '@/lib/tour/hints';

const base = (over: Partial<PickInputs> = {}, state: Partial<TourState> = {}): PickInputs => ({
  screen: 'home',
  state: { ...EMPTY_TOUR_STATE, ...state },
  sessionPageHint: null,
  ...over,
});

const done = (...ids: HintId[]): Partial<TourState> => ({ completed: ids });

describe('resolveScreen', () => {
  it.each([
    [['(tabs)'], 'home'],
    [['(tabs)', 'index'], 'home'],
    [['(tabs)', 'log'], 'log_hub'],
    [['(tabs)', 'log', 'food'], 'food_log'],
    [['(tabs)', 'log', 'food', 'search'], 'other'],
    [['(tabs)', 'insights'], 'insights'],
    [['(tabs)', 'insights', 'daily'], 'other'],
    [['(tabs)', 'progress'], 'progress'],
    [['(tabs)', 'profile', 'help'], 'other'],
    [['paywall'], null],
    [['auth'], null],
  ])('%j -> %s', (segments, expected) => {
    expect(resolveScreen(segments as string[])).toBe(expected);
  });
});

describe('daysSince', () => {
  it('counts whole days', () => {
    const now = Date.parse('2026-12-21T12:00:00Z');
    expect(daysSince('2026-12-20T11:00:00Z', now)).toBe(1);
    expect(daysSince('2026-12-21T11:00:00Z', now)).toBe(0);
    expect(daysSince(undefined, now)).toBe(0);
  });
});

describe('welcome and Home walkthrough', () => {
  it('starts with the welcome card, on Home only', () => {
    expect(pickHint(base())).toBe('welcome');
    expect(pickHint(base({ screen: 'progress' }))).toBe(null);
  });

  it('runs the walkthrough on Home after the welcome card', () => {
    expect(pickHint(base({}, done('welcome')))).toBe('home_tour');
    // Nothing else shows anywhere until the walkthrough is done or skipped.
    expect(pickHint(base({ screen: 'progress' }, done('welcome')))).toBe(null);
  });

  it('nothing on deeper screens or outside the tabs', () => {
    expect(pickHint(base({ screen: 'other' }))).toBe(null);
    expect(pickHint(base({ screen: null }))).toBe(null);
  });
});

describe('replay tip', () => {
  it('points at Replay app tour on Profile once the walkthrough is done or skipped', () => {
    expect(pickHint(base({ screen: 'profile' }, done('welcome', 'home_tour')))).toBe('replay_tour');
  });

  it('wins over the Badges tip and only shows once', () => {
    expect(
      pickHint(base({ screen: 'profile', sessionPageHint: 'progress_trends' }, done('welcome', 'home_tour'))),
    ).toBe('replay_tour');
    expect(pickHint(base({ screen: 'profile' }, done('welcome', 'home_tour', 'replay_tour')))).toBe('profile_badges');
  });

  it('waits until the walkthrough is over', () => {
    expect(pickHint(base({ screen: 'profile' }, done('welcome')))).toBe(null);
  });
});

describe('page hints', () => {
  const toured = done('welcome', 'home_tour', 'replay_tour');

  it('show on their page once the walkthrough is done', () => {
    expect(pickHint(base({ screen: 'progress' }, toured))).toBe('progress_trends');
    expect(pickHint(base({ screen: 'profile' }, toured))).toBe('profile_badges');
    expect(pickHint(base({ screen: 'home' }, toured))).toBe(null);
  });

  it('at most one per session', () => {
    expect(pickHint(base({ screen: 'profile', sessionPageHint: 'progress_trends' }, toured))).toBe(null);
    // The one already chosen keeps showing until "Got it".
    expect(pickHint(base({ screen: 'progress', sessionPageHint: 'progress_trends' }, toured))).toBe('progress_trends');
  });

  it('do not come back once done', () => {
    expect(pickHint(base({ screen: 'progress' }, done('welcome', 'home_tour', 'progress_trends')))).toBe(null);
  });

  it('Skip tips turns everything off', () => {
    expect(pickHint(base({}, { skippedAll: true }))).toBe(null);
    expect(pickHint(base({ screen: 'progress' }, { ...toured, skippedAll: true }))).toBe(null);
  });
});

describe('content', () => {
  it('the walkthrough covers the Home cards, every tab, the record button and Log', () => {
    const targets = HOME_TOUR.map((s) => s.target);
    for (const t of TAB_BAR_TARGETS) expect(targets).toContain(t);
    expect(targets).toContain('calorie_budget');
    expect(new Set(targets).size).toBe(targets.length);
  });

  it('copy has no em dashes', () => {
    for (const s of HOME_TOUR) expect(`${s.title} ${s.body}`).not.toMatch(/—/);
  });

  it('withCompleted does not duplicate or churn state', () => {
    const st: TourState = { ...EMPTY_TOUR_STATE, completed: ['welcome'] };
    expect(withCompleted(st, ['welcome'])).toBe(st);
    expect(withCompleted(st, ['home_tour']).completed).toEqual(['welcome', 'home_tour']);
  });
});
