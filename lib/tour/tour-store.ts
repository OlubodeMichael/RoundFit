/**
 * App tour persistence: one AsyncStorage record per user, so a sign-out followed
 * by a different sign-in starts clean (APP_TOUR_PLAN.md §6.2).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { EMPTY_TOUR_STATE, type TourState } from './select';

const keyFor = (userId: string) => `@roundfit/tour/v2/${userId}`;

export async function loadTourState(userId: string): Promise<TourState> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return { ...EMPTY_TOUR_STATE };
    const parsed = JSON.parse(raw) as Partial<TourState>;
    return {
      ...EMPTY_TOUR_STATE,
      ...parsed,
      completed: Array.isArray(parsed.completed) ? parsed.completed : [],
    };
  } catch {
    return { ...EMPTY_TOUR_STATE };
  }
}

export async function saveTourState(userId: string, state: TourState): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(userId), JSON.stringify(state));
  } catch {
    // Best effort: losing tour progress only means a hint may repeat.
  }
}
