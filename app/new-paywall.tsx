import { useRouter } from 'expo-router';

import { RoundFitPaywall } from '@/components/paywall/RoundFitPaywall';
import { annualPerMonth, savingsBadge } from '@/utils/storekit-pricing';

// Design preview only. Same maths as the live paywall, on the US list prices.
const PREVIEW_ANNUAL = 89.99;
const PREVIEW_MONTHLY = 14.99;

export default function NewPaywallPreviewScreen() {
  const router = useRouter();

  return (
    <RoundFitPaywall
      annualPrice="$89.99"
      annualMonthlyPrice={annualPerMonth(PREVIEW_ANNUAL, 'USD', 'en-US')}
      monthlyPrice="$14.99"
      annualBadge={savingsBadge(PREVIEW_ANNUAL, PREVIEW_MONTHLY) ?? undefined}
      preview
      onClose={() => router.back()}
      onContinue={() => {}}
    />
  );
}
