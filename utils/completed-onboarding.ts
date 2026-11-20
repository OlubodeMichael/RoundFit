/**
 * The profile a user just built in onboarding, held until an account exists to
 * save it to.
 *
 * Why this exists: after onboarding, sign-up happens on `/auth/sign-up-options`
 * with Apple / Google. When the OAuth account has no RoundFit profile yet, the
 * auth state flips to `needs-profile` and the root router sends anyone off an
 * `/onboarding` screen to "Ready to create your profile?". Saving the profile used
 * to depend on the sign-up screen still being mounted with every answer in its
 * route params at that exact moment, so a user who had just answered everything
 * could be asked to start again.
 *
 * With the answers stored here, the auth layer creates the profile itself as soon
 * as an OAuth sign-in comes back without one, and the router does not detour.
 * Only an OAuth sign-in with no onboarding behind it reaches complete-profile.
 *
 * Module state (like `post-signup-paywall.ts`): read synchronously by the router
 * gate in the same pass the auth status changes. Not persisted: a cold start has
 * no fresh onboarding answers.
 */
import type { UserProfile } from '@/context/auth-context';

export type OnboardingProfile = Omit<UserProfile, 'id' | 'email' | 'createdAt' | 'tdee' | 'calorieBudget'>;

let completed: OnboardingProfile | null = null;

/** True when the profile has everything the server needs to create the account's profile. */
export function isCompleteOnboardingProfile(p: OnboardingProfile | null | undefined): p is OnboardingProfile {
  return Boolean(
    p &&
      p.name?.trim() &&
      p.age > 0 &&
      p.heightCm > 0 &&
      p.weightKg > 0 &&
      p.goal &&
      p.activityLevel,
  );
}

/** Called when onboarding finishes (the reveal step). Ignores incomplete profiles. */
export function setCompletedOnboardingProfile(profile: OnboardingProfile | null) {
  completed = isCompleteOnboardingProfile(profile) ? profile : null;
}

export function getCompletedOnboardingProfile(): OnboardingProfile | null {
  return completed;
}

export function hasCompletedOnboardingProfile(): boolean {
  return completed !== null;
}

/** After the profile is saved, on sign-out, or when the account already had one. */
export function clearCompletedOnboardingProfile() {
  completed = null;
}
