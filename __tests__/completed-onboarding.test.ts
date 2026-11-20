import {
  clearCompletedOnboardingProfile,
  getCompletedOnboardingProfile,
  hasCompletedOnboardingProfile,
  isCompleteOnboardingProfile,
  setCompletedOnboardingProfile,
  type OnboardingProfile,
} from '../utils/completed-onboarding';

const full: OnboardingProfile = {
  name: 'Kunle',
  age: 29,
  sex: 'male',
  heightCm: 180,
  weightKg: 80,
  goal: 'lose',
  activityLevel: 'moderate',
  unit: 'imperial',
} as OnboardingProfile;

afterEach(() => clearCompletedOnboardingProfile());

describe('completed onboarding store', () => {
  it('holds a complete profile until cleared', () => {
    setCompletedOnboardingProfile(full);
    expect(hasCompletedOnboardingProfile()).toBe(true);
    expect(getCompletedOnboardingProfile()).toEqual(full);
    clearCompletedOnboardingProfile();
    expect(hasCompletedOnboardingProfile()).toBe(false);
  });

  it('refuses incomplete answers, so the router still sends those users to complete-profile', () => {
    setCompletedOnboardingProfile({ ...full, name: '  ' });
    expect(hasCompletedOnboardingProfile()).toBe(false);
    setCompletedOnboardingProfile({ ...full, weightKg: 0 });
    expect(hasCompletedOnboardingProfile()).toBe(false);
    setCompletedOnboardingProfile(null);
    expect(hasCompletedOnboardingProfile()).toBe(false);
  });

  it('isCompleteOnboardingProfile requires every field the server needs', () => {
    expect(isCompleteOnboardingProfile(full)).toBe(true);
    expect(isCompleteOnboardingProfile({ ...full, age: 0 })).toBe(false);
    expect(isCompleteOnboardingProfile({ ...full, heightCm: 0 })).toBe(false);
    expect(isCompleteOnboardingProfile(undefined)).toBe(false);
  });
});
