import { useEffect } from 'react';

import RecoveryScreen from '@/app/(tabs)/progress/recovery';
import { useRecovery } from '@/context/recovery-context';

/**
 * Recovery detail opened from Home (the readiness card). A root-level route so
 * it slides over Home and back returns to Home. Pushing the Progress-tab route
 * instead switched tabs and left back pointing at the Progress screen.
 * The Progress tab keeps its own `/(tabs)/progress/recovery`.
 */
export default function RecoveryFromHome() {
  const { initialized, refresh } = useRecovery();

  // The Progress layout normally does this on focus; do it here too.
  useEffect(() => {
    if (!initialized) void refresh();
  }, [initialized, refresh]);

  return <RecoveryScreen />;
}
