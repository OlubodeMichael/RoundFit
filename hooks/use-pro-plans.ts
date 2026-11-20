import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";

import {
  fetchProPlans,
  isTrialEligible,
  type ProPlans,
  type ProPlansDiagnostics,
} from "@/lib/storekit";

/**
 * `loading`     first fetch in flight.
 * `ready`       both plans came back from the App Store.
 * `unavailable` the fetch settled without both plans (error, or Apple returned
 *               none): the paywall has nothing to sell and must say so.
 * `disabled`    not iOS. StoreKit does not exist here.
 */
export type ProPlansStatus = "loading" | "ready" | "unavailable" | "disabled";

export interface ProPlansError {
  code: string;
  message: string;
  /** What the store actually did, for the paywall line and PostHog. */
  diagnostics?: ProPlansDiagnostics;
}

/** Short, user-safe summary, e.g. "store USA, 0 of 2 returned". */
export function describeDiagnostics(d: ProPlansDiagnostics | undefined): string {
  if (!d) return "";
  if (!d.connected) return "App Store not reachable";
  return `store ${d.storefront ?? "unknown"}, ${d.rawCount} of 2 returned`;
}

export interface ProPlansValue {
  status: ProPlansStatus;
  plans: ProPlans;
  /** This Apple Account can still take the annual plan's free trial. */
  annualTrialEligible: boolean;
  error: ProPlansError | null;
  reload: () => Promise<void>;
}

const EMPTY: ProPlans = { annual: null, monthly: null };

function describe(err: unknown): ProPlansError {
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  return {
    code: String(e.code ?? "UNKNOWN"),
    message: typeof e.message === "string" ? e.message : String(err),
  };
}

/**
 * The two Pro plans, priced live from the App Store through StoreKit 2.
 *
 * Retries on return to the foreground while nothing is sellable, so a store outage
 * or a missing network at first open does not leave the paywall empty for good.
 */
export function useProPlans(): ProPlansValue {
  const supported = Platform.OS === "ios";
  const [status, setStatus] = useState<ProPlansStatus>(supported ? "loading" : "disabled");
  const [plans, setPlans] = useState<ProPlans>(EMPTY);
  const [annualTrialEligible, setAnnualTrialEligible] = useState(false);
  const [error, setError] = useState<ProPlansError | null>(null);
  const mounted = useRef(true);
  const statusRef = useRef(status);
  statusRef.current = status;

  const reload = useCallback(async () => {
    if (!supported) return;
    try {
      const { plans: next, diagnostics } = await fetchProPlans();
      if (!mounted.current) return;
      setPlans(next);
      if (next.annual && next.monthly) {
        setError(null);
        setStatus("ready");
      } else {
        const code = !diagnostics.connected
          ? "STORE_UNAVAILABLE"
          : diagnostics.rawCount > 0
            ? "PRODUCTS_FILTERED"
            : "PRODUCTS_EMPTY";
        setError({
          code,
          message: `App Store returned ${[next.annual && "annual", next.monthly && "monthly"]
            .filter(Boolean)
            .join(" and ") || "no plans"}.`,
          diagnostics,
        });
        setStatus("unavailable");
      }
      const eligible = await isTrialEligible(next.annual);
      if (mounted.current) setAnnualTrialEligible(eligible);
    } catch (err) {
      // Kept in release builds: without it a TestFlight or App Review failure is
      // invisible. The paywall reports `error` to PostHog.
      console.warn("[storekit] fetching Pro plans failed:", err);
      if (!mounted.current) return;
      setError(describe(err));
      setStatus("unavailable");
    }
  }, [supported]);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
    };
  }, [reload]);

  useEffect(() => {
    if (!supported) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && statusRef.current === "unavailable") void reload();
    });
    return () => sub.remove();
  }, [supported, reload]);

  return { status, plans, annualTrialEligible, error, reload };
}
