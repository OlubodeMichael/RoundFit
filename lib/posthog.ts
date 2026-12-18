import PostHog from 'posthog-react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';

const apiKey = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const host = Constants.expoConfig?.extra?.posthogHost as string | undefined;
const isPostHogConfigured = Boolean(apiKey);

export const posthog = new PostHog(apiKey || 'placeholder_key', {
  host,
  disabled: !isPostHogConfigured,
  captureAppLifecycleEvents: true,
  flushAt: 20,
  flushInterval: 10000,
  // Error tracking: every uncaught JS error, unhandled promise rejection and
  // console.error is sent as an $exception, linked to the identified user.
  errorTracking: {
    autocapture: {
      uncaughtExceptions: true,
      unhandledRejections: true,
      console: ['error'],
    },
  },
});

// Tag every event (errors included) with where it came from, so dev and
// simulator noise can be filtered out and a bad OTA update can be pinned down.
posthog.register({
  app_env: __DEV__ ? 'development' : 'production',
  app_version: Constants.expoConfig?.version ?? null,
  ota_update_id: Updates.updateId ?? 'embedded',
  ota_channel: Updates.channel ?? null,
  runtime_version: Updates.runtimeVersion ?? null,
});

/** Route path with ids replaced, so errors group by endpoint, not by record. */
export function normaliseApiPath(path: string): string {
  return path
    .split('?')[0]
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')
    .replace(/\/\d{4}-\d{2}-\d{2}(?=\/|$)/g, '/:date')
    .replace(/\/\d+(?=\/|$)/g, '/:n');
}

/**
 * Record a failed backend call. Network failures and timeouts are exceptions;
 * 5xx and unexpected 4xx responses are `api_error` events. 401 (handled by
 * token refresh) and 404 (normal "nothing yet") are skipped.
 */
export function trackApiFailure(
  path: string,
  method: string | undefined,
  failure: { status: number; body?: Record<string, unknown> } | { error: unknown },
) {
  const endpoint = normaliseApiPath(path);
  const verb = (method ?? 'GET').toUpperCase();
  if ('error' in failure) {
    const aborted = failure.error instanceof Error && failure.error.name === 'AbortError';
    posthog.captureException(failure.error, {
      $exception_source: 'api',
      api_endpoint: endpoint,
      api_method: verb,
      api_failure: aborted ? 'timeout' : 'network',
    });
    return;
  }
  const { status, body } = failure;
  if (status < 400 || status === 401 || status === 404) return;
  const message = body?.error ?? body?.message;
  posthog.capture('api_error', {
    api_endpoint: endpoint,
    api_method: verb,
    status,
    error_message: typeof message === 'string' ? message.slice(0, 300) : null,
  });
}
