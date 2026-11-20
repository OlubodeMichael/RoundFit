import { RoundFitPaywall, type PaywallPlan } from '@/components/paywall/RoundFitPaywall';
import { hasActiveUserSession, useAuth } from '@/context/auth-context';
import { useSubscription } from '@/context/subscription-context';
import { describeDiagnostics } from '@/hooks/use-pro-plans';
import { annualPerMonth, savingsBadge } from '@/utils/storekit-pricing';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { usePostHog } from 'posthog-react-native';
import { useEffect, useMemo, useState } from 'react';

/**
 * Prices, trial, purchase and restore all go through StoreKit 2 via
 * `useSubscription()`. See STOREKIT2_PLAN.md §2.3.
 */
export default function HardPaywallScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ source?: string }>();
  const posthog = usePostHog();
  const { status: authStatus, user } = useAuth();
  const {
    isPremium,
    plansStatus,
    plans,
    annualTrialEligible,
    offeringsError: plansError,
    reloadOfferings: reloadPlans,
    purchase,
    restore,
  } = useSubscription();
  const [retrying, setRetrying] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const signedIn = hasActiveUserSession(authStatus, user);
  const openedFromSettings = params.source === 'settings';
  const { annual, monthly } = plans;

  const proceed = () => {
    if (openedFromSettings) {
      router.back();
      return;
    }
    if (signedIn) router.replace('/(tabs)');
    else router.push({ pathname: '/auth/sign-up-options', params } as never);
  };

  // Report the real reason plans failed to load; release builds have no console.
  useEffect(() => {
    if (!plansError) return;
    const d = plansError.diagnostics;
    posthog.capture('paywall_offerings_failed', {
      store: 'storekit',
      code: plansError.code,
      message: plansError.message,
      connected: d?.connected ?? null,
      storefront: d?.storefront ?? null,
      raw_count: d?.rawCount ?? null,
      raw_products: d?.rawSummary?.join(', ') ?? null,
    });
  }, [plansError, posthog]);

  const handleRetry = async () => {
    setRetrying(true);
    setMessage(null);
    try {
      await reloadPlans();
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    posthog.capture('paywall_viewed', {
      source: openedFromSettings ? 'settings' : signedIn ? 'trial_expired' : 'onboarding',
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const annualMonthlyPrice = useMemo(
    () => (annual ? annualPerMonth(annual.price, annual.currency) : null),
    [annual],
  );
  const savings = useMemo(
    () => savingsBadge(annual?.price, monthly?.price),
    [annual, monthly],
  );

  const handlePurchase = async (plan: PaywallPlan) => {
    const selectedPlan = plan === 'annual' ? annual : monthly;
    if (!selectedPlan) {
      setMessage('That plan is temporarily unavailable.');
      return;
    }

    setPurchasing(true);
    setMessage(null);
    posthog.capture('purchase_started', { plan, product_id: selectedPlan.productId });

    try {
      const entitled = await purchase(selectedPlan);
      // False means cancelled, or waiting on Ask to Buy approval: no error copy.
      if (!entitled) return;
      posthog.capture('purchase_completed', {
        plan,
        product_id: selectedPlan.productId,
        price: selectedPlan.price,
        currency: selectedPlan.currency,
      });
      proceed();
    } catch (error) {
      posthog.capture('purchase_failed', {
        plan,
        reason: error instanceof Error ? error.message : 'unknown',
      });
      setMessage('Purchase could not be completed. Please try again.');
    } finally {
      setPurchasing(false);
    }
  };

  const handleRestore = async () => {
    setPurchasing(true);
    setMessage(null);
    try {
      const restored = await restore();
      posthog.capture('restore_completed', { found: restored });
      if (restored) proceed();
      else setMessage('No active purchase was found.');
    } catch (error) {
      posthog.capture('restore_failed', {
        reason: error instanceof Error ? error.message : 'unknown',
      });
      setMessage('Restore could not be completed. Please try again.');
    } finally {
      setPurchasing(false);
    }
  };

  const plansReady = plansStatus === 'ready';

  const diag = describeDiagnostics(plansError?.diagnostics);
  const errorDetail = plansError ? ` (code ${plansError.code}${diag ? `, ${diag}` : ''})` : '';
  // The paywall no longer closes itself for subscribers (see app/_layout.tsx);
  // it says so and leaves closing to the user.
  const subscribedMessage = isPremium ? 'You already have RoundFit Pro. Tap × to close.' : null;
  const unavailableMessage =
    plansStatus === 'disabled'
      ? 'Subscriptions are unavailable on this device.'
      : retrying || plansStatus === 'loading'
        ? 'Loading plans…'
        : plansStatus === 'unavailable'
          ? `Plans are unavailable right now. You can keep using the app and subscribe later.${errorDetail}`
          : null;

  return (
    <RoundFitPaywall
      annualPrice={annual?.displayPrice ?? '—'}
      annualMonthlyPrice={annualMonthlyPrice}
      monthlyPrice={monthly?.displayPrice ?? '—'}
      annualBadge={savings ?? undefined}
      annualHasTrial={annualTrialEligible}
      purchasing={purchasing}
      purchaseDisabled={!plansReady}
      message={message ?? subscribedMessage ?? unavailableMessage}
      onClose={proceed}
      onContinue={(plan) => void handlePurchase(plan)}
      onRestore={() => void handleRestore()}
      onRetry={plansStatus === 'unavailable' && !retrying ? () => void handleRetry() : undefined}
    />
  );
}
