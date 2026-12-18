import {
    Archivo_500Medium,
    Archivo_600SemiBold,
} from "@expo-google-fonts/archivo";
import { ArchivoBlack_400Regular } from "@expo-google-fonts/archivo-black";
import {
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
} from "@expo-google-fonts/barlow-condensed";
import {
    Syne_700Bold,
    Syne_800ExtraBold,
    useFonts,
} from "@expo-google-fonts/syne";
import {
    DarkTheme,
    DefaultTheme,
    ThemeProvider as NavThemeProvider,
} from "@react-navigation/native";
import * as Notifications from "expo-notifications";
import {
    type Href,
    Stack,
    useGlobalSearchParams,
    usePathname,
    useRootNavigationState,
    useRouter,
    useSegments,
} from "expo-router";
import { routeForNotificationScreen } from "@/utils/notification-routes";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { Image, StyleSheet, useColorScheme, View } from "react-native";

import { configureForegroundBehaviour, setupNotificationChannel } from "@/utils/notifications";
import { PostHogErrorBoundary, PostHogProvider } from "posthog-react-native";
import { CrashFallback } from "@/components/ui/CrashFallback";
import { posthog } from "@/lib/posthog";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider, hasActiveUserSession } from "@/context/auth-context";
import { SubscriptionProvider, useSubscriptionOptional } from "@/context/subscription-context";
import {
  consumeSignupPaywall,
  isAwaitingSignupPaywall,
} from "@/utils/post-signup-paywall";
import { hasCompletedOnboardingProfile } from "@/utils/completed-onboarding";
import { BurnCoachProvider } from "@/context/burn-coach-context";
import { CheckinProvider } from "@/context/checkin-context";
import { CycleProvider } from "@/context/cycle-context";
import { FoodProvider } from "@/context/food-context";
import { HealthProvider } from "@/context/health-context";
import { InsightsProvider } from "@/context/insights-context";
import { NotificationInboxProvider } from "@/context/notification-inbox-context";
import { ProfileProvider } from "@/context/profile-context";
import { RecoveryProvider } from "@/context/recovery-context";
import { SummaryProvider } from "@/context/summary-context";
import { ThemeProvider } from "@/context/theme-context";
import { WaterProvider } from "@/context/water-context";
import { WeightProvider } from "@/context/weight-context";
import { WorkoutProvider } from "@/context/workout-context";
import { WorkoutSessionProvider } from "@/context/workout-session-context";
import { WorkoutImportReviewProvider } from "@/context/workout-import-review-context";
import { WorkoutSessionLiveActivityProvider } from "@/hooks/use-workout-session-live-activity";
import { WorkoutLiveActivityProvider } from "@/hooks/use-workout-live-activity";
import { useWatchSync } from "@/hooks/use-watch-sync";

/** Mounts the Apple Watch snapshot/action sync. No-ops until the native bridge ships. */
function WatchSyncMount() {
  useWatchSync();
  return null;
}
import { useAuth } from "@/hooks/use-auth";
import { useDailyInsightNotification } from "@/hooks/use-daily-insight-notification";
import { useOtaUpdates } from "@/hooks/use-ota-updates";
import { useTheme } from "@/hooks/use-theme";

/**
 * JS copy of the native launch screen (expo-splash-screen config in
 * app.config.js: 200pt logo, #000000 dark / #ffffff light). Shown whenever the
 * app is still on its initial cold-start load, so that delay shows the logo
 * rather than a blank screen and the handoff from the native splash is
 * invisible. Later loading moments keep the plain themed overlay. Keep it in sync with that
 * config; it follows the system scheme because the native splash does.
 */
function LaunchLogo({ style }: { style?: object }) {
  const isDark = useColorScheme() === "dark";
  return (
    <View
      style={[styles.launch, { backgroundColor: isDark ? "#000000" : "#ffffff" }, style]}
      pointerEvents="auto"
    >
      <Image
        source={require("../assets/icons/splash-icon-dark.png")}
        style={styles.launchLogo}
        resizeMode="contain"
      />
    </View>
  );
}

export const unstable_settings = {
  initialRouteName: "auth",
};

function AppNavigator() {
  const { isDark } = useTheme();
  const { status, user } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const navState = useRootNavigationState();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const previousPathname = useRef<string | undefined>(undefined);
  const navigatorReady = Boolean(navState?.key);
  const subscription = useSubscriptionOptional();
  // Set while a post-signup redirect to /paywall is in flight (see the gate).
  const sentToSignupPaywall = useRef(false);

  // Daily insight notification: sleep background delivery + generic fallback.
  useDailyInsightNotification();

  // EAS Update: download OTA updates and apply them on a foreground return.
  useOtaUpdates();

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      posthog.screen(pathname, { previous_screen: previousPathname.current ?? null, ...params });
      previousPathname.current = pathname;
    }
  }, [pathname, params]);

  // ── Notification tap handler ────────────────────────────────────────────
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response.notification.request.content.data?.screen as string | undefined;
      const route = routeForNotificationScreen(screen);
      if (route) router.push(route as never);
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    if (!navigatorReady) return;
    if (status === "loading") return;

    if (status === "unauthenticated") sentToSignupPaywall.current = false;

    const top = segments[0];
    // `paywall` is public: it must be reachable before sign-up (pre-signup paywall
    // placement) and while signed out, otherwise the unauthenticated redirect
    // below bounces it to /auth and it can never be seen.
    const inPublicOnboarding =
      top === "auth" || top === "onboarding" || (top as string) === "paywall";

    const authScreen = segments[1];

    // Valid session but no RoundFit profile row yet — finish onboarding to create one.
    // Not when the user has just finished onboarding: the auth layer is saving
    // those answers (utils/completed-onboarding.ts) and will flip to
    // `authenticated`. Complete-profile is only for an OAuth sign-in that has no
    // onboarding behind it.
    if (status === "needs-profile" && top !== "onboarding" && !hasCompletedOnboardingProfile()) {
      router.replace("/onboarding/complete-profile");
      return;
    }

    // The hard launch gate that used to live here is gone. RoundFit gates
    // individual Pro surfaces instead (`useProAccess` + `ProLock`), so the app
    // always opens and the free tier is genuinely usable. A single failure to
    // load offerings can no longer make the whole app unreachable, which is the
    // failure mode that bricked TestFlight.
    //
    // The paywall is still reached two ways: once after sign-up (below, and
    // dismissible), and from any locked surface or Settings.
    //
    // Once open, only the user closes it (X, purchase, restore). The gate used to
    // send subscribers away from it, but the entitlement resolves a moment after
    // the screen appears (and sandbox subscriptions renew every few minutes), so
    // the paywall flashed and closed on its own. The screen tells a subscriber
    // they already have Pro instead.
    if ((top as string) === "paywall") {
      sentToSignupPaywall.current = false;
      return;
    }

    const passwordScreen =
      authScreen === "forgot-password" ||
      authScreen === "reset-password";
    // Only redirect into the tabs when status is authenticated AND a profile
    // is actually loaded (`hasActiveUserSession`). Status alone can briefly be
    // "authenticated" with `user === null` between sign-in and /me hydration.
    if (hasActiveUserSession(status, user) && (top === "auth" || top === "onboarding")) {
      if (!passwordScreen) {
        // Post-signup paywall: a brand-new account meets the paywall between
        // sign-up and the home screen. A returning log-in goes straight in —
        // only the hard gate above may divert it.
        if (isAwaitingSignupPaywall()) {
          // Hold until the entitlement resolves. Consuming while it is still
          // loading would show the paywall to someone whose purchase is about
          // to restore (reinstall, second device).
          if ((subscription?.status ?? "disabled") === "loading") return;
          consumeSignupPaywall();
          // `disabled` has nothing to sell: an empty paywall is a dead end and
          // an App Review rejection.
          const canSell = (subscription?.status ?? "disabled") !== "disabled";
          if (canSell && !(subscription?.isPremium ?? false)) {
            sentToSignupPaywall.current = true;
            router.replace("/paywall" as Href);
            return;
          }
        }
        // The replace to /paywall above has not committed yet: this effect can
        // run again (user / entitlement updates) while segments still read
        // `auth`, and the flag is already consumed, so without this guard it
        // would immediately replace the paywall with the home screen.
        if (sentToSignupPaywall.current) return;
        router.replace("/(tabs)");
        return;
      }
    }

    if (status === "unauthenticated" && !inPublicOnboarding) {
      router.replace("/auth");
    }
  }, [navigatorReady, status, user, segments, subscription?.status, subscription?.isPremium]); // eslint-disable-line react-hooks/exhaustive-deps

  const top = segments[0];
  // Hide auth UI until session is known, and while an authenticated user is still on `auth`
  // (replace to tabs runs in the same layout pass — avoids a flash of the auth landing screen).
  const passwordScreen = segments[1] === "forgot-password" || segments[1] === "reset-password";
  const showAuthSplash =
    status === "loading" ||
    (status === "needs-profile" && top !== "onboarding") ||
    (status === "authenticated" && top === "auth" && !passwordScreen) ||
    // Post-signup handoff only: hold the splash rather than flash the home
    // screen while the entitlement settles and the gate decides. A returning
    // user is not held on the StoreKit check (it took ~4s of blank screen on
    // cold start); Pro surfaces wait on `useProAccess().ready` themselves.
    (isAwaitingSignupPaywall() &&
      status === "authenticated" &&
      (subscription?.status ?? "disabled") === "loading");

  // True once the first screen has been revealed after launch. From then on the
  // overlay is the plain themed background, not the launch logo.
  const [launched, setLaunched] = useState(false);
  useEffect(() => {
    if (navigatorReady && !showAuthSplash) setLaunched(true);
  }, [navigatorReady, showAuthSplash]);

  return (
    <NavThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <View style={styles.navRoot}>
        {status === "authenticated" && <WatchSyncMount />}
        <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
          <Stack.Screen name="auth" />
          <Stack.Screen
            name="onboarding"
            options={{
              presentation: "card",
              animation: "slide_from_right",
              gestureEnabled: true,
              fullScreenGestureEnabled: true,
              animationMatchesGesture: true,
            }}
          />
          <Stack.Screen name="(tabs)" options={{ gestureEnabled: status !== "authenticated" }} />
          {/* Hard paywall: not swipe-dismissible — the only exits are purchase or
              the escape hatches in the screen footer (Restore/Sign out/Delete). */}
          <Stack.Screen name="paywall" options={{ gestureEnabled: false }} />
          <Stack.Screen
            name="new-paywall"
            options={{ animation: "slide_from_bottom", presentation: "fullScreenModal" }}
          />
          <Stack.Screen name="modal" options={{ presentation: "modal" }} />
          <Stack.Screen
            name="edit-profile"
            options={{ presentation: 'transparentModal', animation: 'fade' }}
          />
          <Stack.Screen
            name="notifications"
            options={{ animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="recovery"
            options={{ animation: "slide_from_right" }}
          />
          <Stack.Screen
            name="log-weight"
            options={{ animation: "slide_from_right" }}
          />
        </Stack>
        {showAuthSplash &&
          (launched ? (
            <View
              style={[
                styles.authSplash,
                { backgroundColor: isDark ? "#0A0B0F" : "#FAFAF8" },
              ]}
              pointerEvents="auto"
            />
          ) : (
            <LaunchLogo style={styles.authSplash} />
          ))}
      </View>
      <StatusBar style={isDark ? "light" : "dark"} />
    </NavThemeProvider>
  );
}

configureForegroundBehaviour();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Syne_700Bold,
    Syne_800ExtraBold,
    // Display face for the signed-out landing screen (app/auth/index.tsx).
    // Archivo Black ships as a single weight, so the matching Archivo family
    // carries the button labels and small text on that screen.
    ArchivoBlack_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    BarlowCondensed_600SemiBold,
    BarlowCondensed_700Bold,
    BarlowCondensed_800ExtraBold,
  });

  useEffect(() => {
    setupNotificationChannel();
    // StoreKit connects inside SubscriptionProvider (lib/storekit.ts), so there is
    // nothing to configure here while RevenueCat is paused. STOREKIT2_PLAN.md §2.5.
  }, []);

  if (!fontsLoaded) return <LaunchLogo />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <PostHogProvider client={posthog} autocapture={{ captureScreens: false, captureTouches: true }}>
        <PostHogErrorBoundary fallback={CrashFallback}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <SubscriptionProvider>
              <ProfileProvider>
                <FoodProvider>
                  <WorkoutProvider>
                    <WorkoutImportReviewProvider>
                    <CycleProvider>
                      <WeightProvider>
                        <WaterProvider>
                        <HealthProvider>
                          <WorkoutSessionProvider>
                          <WorkoutSessionLiveActivityProvider>
                          <CheckinProvider>
                            <SummaryProvider>
                              <RecoveryProvider>
                                {/* EngineProvider unmounted: no screen consumes useEngine();
                                    it only generated unused /engine/daily + /engine/patterns
                                    requests. Context/hook kept for when engine UI is wired. */}
                                <WorkoutLiveActivityProvider>
                                  <InsightsProvider>
                                    <NotificationInboxProvider>
                                      <BurnCoachProvider>
                                        <AppNavigator />
                                      </BurnCoachProvider>
                                    </NotificationInboxProvider>
                                  </InsightsProvider>
                                </WorkoutLiveActivityProvider>
                              </RecoveryProvider>
                            </SummaryProvider>
                          </CheckinProvider>
                          </WorkoutSessionLiveActivityProvider>
                          </WorkoutSessionProvider>
                        </HealthProvider>
                        </WaterProvider>
                      </WeightProvider>
                    </CycleProvider>
                    </WorkoutImportReviewProvider>
                  </WorkoutProvider>
                </FoodProvider>
              </ProfileProvider>
              </SubscriptionProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
        </PostHogErrorBoundary>
        </PostHogProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  navRoot: { flex: 1 },
  authSplash: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
  },
  launch: { flex: 1, alignItems: "center", justifyContent: "center" },
  launchLogo: { width: 200, height: 200 },
});
