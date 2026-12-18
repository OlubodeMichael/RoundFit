import React, {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { hasActiveUserSession, useAuth } from '@/context/auth-context';
import type { ManualMealInput } from '@/components/log/ManualMealInputModal';
import { getLocalDateString } from '@/utils/date';
import { apiFetch } from '@/utils/api';
import { refreshFreeUses } from '@/utils/free-uses';
import { notifyTodayDataChanged } from '@/utils/today-sync';
import { applyTodayOptimistic } from '@/utils/today-optimistic';
import { applyTodayReconcile, type TodayReconcileBundle } from '@/utils/today-reconcile';
import { getCachedAnalysis, cacheAnalysis } from '@/utils/photo-cache';
import { adoptPendingPhoto, deleteLocalMealPhoto, pruneLocalMealPhotos } from '@/utils/meal-photo-store';
import { shouldRefetchOnForeground } from '@/utils/foreground-refetch';
import {
  buildResourceKey,
  fetchWithResourceCache,
  getResourceCached,
  invalidateResourceCache,
  ttlForDate,
} from '@/utils/resource-cache';
import {
  foodSearchCacheKey,
  normalizeFoodQuery,
  rememberSearchKey,
} from '@/utils/food-search-cache';

// ── Types ──────────────────────────────────────────────────────────────────

export interface MealItem {
  id:        string;
  meal:      string;
  name:      string;
  cals:      number;
  protein?:  number;
  carbs?:    number;
  fat?:      number;
  time:      string;
  imageUrl?: string;
}

export interface PhotoPreview {
  name:    string;
  cals:    number;
  protein: number;
  carbs:   number;
  fat:     number;
}

export interface BarcodePreview {
  name:     string;
  cals:     number;
  protein:  number;
  carbs:    number;
  fat:      number;
  imageUrl?: string;
}

/** A named weight a food can be logged by. Always resolved to grams. */
export interface FoodPortion {
  label:      string;
  grams:      number;
  isDefault?: boolean;
}

/**
 * A food from the search database (USDA / Open Food Facts / user-created).
 *
 * Per-100g values are the source of truth — servings are computed from them, so
 * any portion can be logged without another lookup. Mirrors the backend's
 * `NormalisedFood`; the app never learns which provider answered.
 */
export interface Food {
  id:      string;
  name:    string;
  brand?:  string;
  source:  'usda' | 'openfoodfacts' | 'custom';
  barcode?:  string;
  imageUrl?: string;

  caloriesPer100g: number;
  proteinPer100g:  number;
  carbsPer100g:    number;
  fatPer100g:      number;
  fibrePer100g?:   number;
  sugarPer100g?:   number;
  sodiumPer100g?:  number;

  portions: FoodPortion[];
  verified: boolean;
}

export interface FoodMacros {
  calories: number;
  protein:  number;
  carbs:    number;
  fat:      number;
}

/** Scales a food's per-100g nutrition to a gram weight, for live UI readouts. */
export function macrosForGrams(food: Food, grams: number): FoodMacros {
  const factor = grams / 100;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return {
    calories: Math.round(food.caloriesPer100g * factor),
    protein:  round1(food.proteinPer100g * factor),
    carbs:    round1(food.carbsPer100g * factor),
    fat:      round1(food.fatPer100g * factor),
  };
}

/** The portion the UI should preselect. */
export function defaultPortion(food: Food): FoodPortion {
  return (
    food.portions.find((p) => p.isDefault) ??
    food.portions.find((p) => p.grams === 100) ??
    food.portions[0] ?? { label: '100 g', grams: 100 }
  );
}

export interface FoodContextValue {
  /** All meals logged for the active date. */
  meals: MealItem[];

  /** Daily calorie goal. */
  mealGoal: number;

  /** Sum of calories across all logged meals. */
  totalCalories: number;

  /** Calories remaining until the daily goal is reached. */
  remaining: number;

  /** Total protein consumed across all meals (grams). */
  totalProtein: number;

  /** Total carbs consumed across all meals (grams). */
  totalCarbs: number;

  /** Total fat consumed across all meals (grams). */
  totalFat: number;

  /** True while the initial log fetch is in-flight. */
  isLoading: boolean;

  /** Logs a meal from manual entry — hits POST /food/log. Pass `imageUrl` to
   *  attach an already-uploaded food photo (see `uploadMealPhoto`), and
   *  `localPhotoUri` (a staged on-device copy) to keep the photo on this device. */
  addMeal: (entry: ManualMealInput, imageUrl?: string, localPhotoUri?: string) => Promise<void>;

  /** Uploads a base64 food photo (plus optional small thumbnail) and returns its public URL (no DB write). */
  uploadMealPhoto: (base64Image: string, base64Thumb?: string) => Promise<string | null>;

  /** Analyzes a base64 photo via AI — returns nutrition preview WITHOUT saving. */
  previewPhoto: (base64Image: string) => Promise<PhotoPreview | null>;

  /** Looks up a barcode — returns nutrition preview WITHOUT saving. */
  previewBarcode: (barcode: string) => Promise<BarcodePreview | null>;

  /** Analyzes a base64 photo via AI, saves the result, and returns the MealItem. */
  analyzePhoto: (base64Image: string) => Promise<MealItem | null>;

  /** Logs food from a barcode string — hits POST /food/barcode. */
  logBarcode: (barcode: string) => Promise<void>;

  /** Removes a meal — hits DELETE /food/log/:id. */
  deleteMeal: (id: string) => Promise<void>;

  /** Re-fetches today's logs. Past-day browsing uses `fetchForDate` locally. */
  refreshLogs: () => Promise<void>;

  /** Fetches meals for any date WITHOUT updating context state. */
  fetchForDate: (date: string, force?: boolean) => Promise<MealItem[]>;

  /** Searches the food database. Returns [] for blank or 1-char queries. */
  searchFoods: (query: string) => Promise<Food[]>;

  /** Full detail (including portions) for one food id. */
  getFood: (foodId: string) => Promise<Food | null>;

  /** Distinct foods this user logged most recently. */
  getRecentFoods: () => Promise<Food[]>;

  /**
   * Logs a food by id and gram weight. The server recomputes the nutrition, so
   * summaries and streaks can't be driven by client-supplied macros.
   */
  logFoodById: (food: Food, grams: number, label: ManualMealInput['label']) => Promise<void>;
}

// ── API helper ─────────────────────────────────────────────────────────────

/**
 * Same behaviour as auth `apiFetch`: cookies + timeout, and one retry on 401
 * after POST /auth/refresh so cold-start GETs succeed when the session rotates.
 */

function foodLogRowsFromResponse(body: Record<string, unknown>): Record<string, unknown>[] {
  const d = body.data;
  if (Array.isArray(d)) return d as Record<string, unknown>[];
  if (d && typeof d === 'object') {
    const o = d as Record<string, unknown>;
    const nested = o.logs ?? o.items ?? o.meals;
    if (Array.isArray(nested)) return nested as Record<string, unknown>[];
  }
  if (Array.isArray(body.logs)) return body.logs as Record<string, unknown>[];
  return [];
}

/**
 * Pulls the `today` reconciliation block out of a mutation response, if present.
 * Returns null when the backend does not (yet) include it — the legacy
 * `notifyTodayDataChanged` path remains the fallback.
 */
function extractTodayBundle(body: Record<string, unknown>): TodayReconcileBundle | null {
  const today = body.today;
  if (!today || typeof today !== 'object') return null;
  const t = today as Record<string, unknown>;
  if (typeof t.date !== 'string') return null;
  if (!t.summary || typeof t.summary !== 'object') return null;
  return today as TodayReconcileBundle;
}

// ── Normalisation helpers ──────────────────────────────────────────────────

function deriveMealLabel(date: Date): string {
  const h = date.getHours();
  if (h < 10) return 'Breakfast';
  if (h < 14) return 'Lunch';
  if (h < 17) return 'Snack';
  if (h < 21) return 'Dinner';
  return 'Snack';
}

function prettifyMealLabel(raw: string): string {
  return raw
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
}

function toApiNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function fromApiLog(row: Record<string, unknown>): MealItem {
  const raw = row.logged_at ?? row.created_at;
  const loggedAt = typeof raw === 'string' && raw ? new Date(raw) : null;
  const time = loggedAt
    ? loggedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '—';

  // Prefer an explicit label from the server; fall back to a time-based guess.
  const rawLabel =
    typeof row.meal_label === 'string' ? row.meal_label :
    typeof row.meal       === 'string' ? row.meal       :
    null;
  const meal = rawLabel ? prettifyMealLabel(rawLabel) : deriveMealLabel(loggedAt ?? new Date());

  // meal_name may be a JS array, a JSON array string, or a plain string
  const rawName = row.meal_name;
  let name: string;
  if (Array.isArray(rawName)) {
    name = (rawName as string[]).join(', ');
  } else {
    const str = String(rawName ?? '');
    // Handle stringified arrays like "['Chicken', 'Rice']" or '["Chicken","Rice"]'
    if (str.startsWith('[') && str.endsWith(']')) {
      try {
        const parsed = JSON.parse(str.replace(/'/g, '"'));
        name = Array.isArray(parsed) ? parsed.join(', ') : str;
      } catch {
        name = str;
      }
    } else {
      name = str;
    }
  }

  return {
    id:       String(row.id ?? ''),
    meal,
    name,
    cals:     toApiNumber(row.calories) ?? 0,
    protein:  toApiNumber(row.protein),
    carbs:    toApiNumber(row.carbs),
    fat:      toApiNumber(row.fat),
    time,
    imageUrl: typeof row.image_url === 'string' ? row.image_url : undefined,
  };
}

function todayDateString(): string {
  return getLocalDateString();
}

function titleMealLabel(value: ManualMealInput['label']): string {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export class ZeroCaloriesError extends Error {
  constructor() { super('zero_calories'); }
}

/**
 * The backend refused a Pro action: no subscription and no free uses left
 * (`utils/free-uses`). Callers send the user to the paywall.
 */
export class ProRequiredError extends Error {
  constructor() { super('upgrade_required'); }
}

function isUpgradeRequired(status: number, body: Record<string, unknown>): boolean {
  return status === 403 && body?.upgrade_required === true;
}

const DEFAULT_MEAL_GOAL = 2100;

/** Foods barely change, so a resolved detail record is good for a long time. */
const FOOD_DETAIL_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Result pages are near-static; stale ones are served instantly then refreshed. */
const FOOD_SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
/** Recents change whenever something is logged, and are invalidated on write. */
const RECENT_FOODS_TTL_MS = 30 * 60 * 1000;

// ── Context ────────────────────────────────────────────────────────────────

const FoodContext = createContext<FoodContextValue | null>(null);

// ── Provider ───────────────────────────────────────────────────────────────

export function FoodProvider({ children }: { children: React.ReactNode }) {
  const { status, user } = useAuth();

  const [meals,      setMeals]      = useState<MealItem[]>([]);
  const [isLoading,  setIsLoading]  = useState(true);
  const appStateRef = useRef(AppState.currentState);
  const lastForegroundFetchRef = useRef(0);
  const lastLoadedDateRef = useRef(todayDateString());

  // Meal goal tracks the current user's calorie budget. Falls back to TDEE,
  // then to the app-wide default when we haven't loaded a profile yet.
  const mealGoal = useMemo(() => {
    if (!user) return DEFAULT_MEAL_GOAL;
    return user.calorieBudget ?? user.tdee ?? DEFAULT_MEAL_GOAL;
  }, [user]);

  const syncToday = useCallback(async () => {
    await notifyTodayDataChanged(user?.id, 'food');
  }, [user?.id]);

  const totalCalories = useMemo(() => meals.reduce((sum, m) => sum + m.cals,              0), [meals]);
  const totalProtein  = useMemo(() => meals.reduce((sum, m) => sum + (m.protein ?? 0),    0), [meals]);
  const totalCarbs    = useMemo(() => meals.reduce((sum, m) => sum + (m.carbs   ?? 0),    0), [meals]);
  const totalFat      = useMemo(() => meals.reduce((sum, m) => sum + (m.fat     ?? 0),    0), [meals]);
  const remaining     = mealGoal - totalCalories;

  // ── Fetch logs for a given date ─────────────────────────────────────────
  const fetchLogs = useCallback(async (date: string, force = false) => {
    if (!user?.id) return;

    const key = buildResourceKey('food-logs', user.id, date);
    const rows = await fetchWithResourceCache<MealItem[]>(
      key,
      ttlForDate(date),
      async () => {
        const { ok, body } = await apiFetch(`/food/logs?date=${encodeURIComponent(date)}`);
        if (!ok) return null;
        return foodLogRowsFromResponse(body).map(fromApiLog);
      },
      { force },
    );

    if (rows) {
      setMeals(rows);
      lastLoadedDateRef.current = date;
    }
  }, [user?.id]);

  // ── Reset to today when app returns to foreground on a new day ──────────
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      if (!prev.match(/inactive|background/) || next !== 'active') return;

      const today = todayDateString();
      const dayRolled = lastLoadedDateRef.current !== today;
      if (
        !shouldRefetchOnForeground({
          lastFetchAt: lastForegroundFetchRef.current,
          dayRolled,
        })
      ) {
        return;
      }

      lastForegroundFetchRef.current = Date.now();
      void fetchLogs(today, dayRolled);
    });
    return () => sub.remove();
  }, [fetchLogs]);

  useEffect(() => {
    // Wait for the auth layer to settle before deciding what to fetch.
    if (status === 'loading') return;

    // No session → make sure we never show another user's data.
    if (!hasActiveUserSession(status, user)) {
      setMeals([]);
      setIsLoading(false);
      return;
    }

    // Authenticated → clear whatever we had and pull today's logs for this
    // user. `user?.id` in the dep array guarantees we refetch after account
    // switches too.
    const today = todayDateString();
    let cancelled = false;

    (async () => {
      const key = buildResourceKey('food-logs', user.id, today);
      const cached = await getResourceCached<MealItem[]>(key);
      if (cached && !cancelled) {
        setMeals(cached.data);
        setIsLoading(false);
      } else if (!cancelled) {
        setIsLoading(true);
      }

      try {
        await fetchLogs(today);
        lastForegroundFetchRef.current = Date.now();
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [status, user?.id, fetchLogs]);

  // ── Add meal (manual) ────────────────────────────────────────────────────
  const addMeal = useCallback(async (entry: ManualMealInput, imageUrl?: string, localPhotoUri?: string) => {
    const now      = new Date();
    const tempId   = `optimistic-${Date.now()}`;
    const optimistic: MealItem = {
      id:      tempId,
      meal:    titleMealLabel(entry.label),
      name:    entry.name,
      cals:    entry.calories,
      protein: entry.protein,
      carbs:   entry.carbs,
      fat:     entry.fat,
      time:    now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      // Show the on-device copy straight away; the saved row swaps it for the
      // server URL, and MealPhoto keeps preferring the local copy by meal id.
      imageUrl: localPhotoUri ?? imageUrl,
    };

    setMeals((prev) => [...prev, optimistic]);
    applyTodayOptimistic({
      caloriesConsumed: entry.calories,
      proteinConsumed:  entry.protein,
      carbsConsumed:    entry.carbs,
      fatConsumed:      entry.fat,
    });

    const { ok, body } = await apiFetch('/food/log', {
      method: 'POST',
      body:   JSON.stringify({
        meal_name:  entry.name,
        meal_label: entry.label,
        calories:   entry.calories,
        protein:    entry.protein,
        carbs:      entry.carbs,
        fat:        entry.fat,
        log_date:   todayDateString(),
        ...(imageUrl ? { image_url: imageUrl } : {}),
      }),
    });

    if (ok && body.data) {
      const saved = fromApiLog(body.data as Record<string, unknown>);
      // Manual entry picks the meal type explicitly — never override with a
      // time-of-day guess when the API omits meal_label or returns a legacy
      // time-derived `meal` field.
      saved.meal = titleMealLabel(entry.label);
      if (localPhotoUri) {
        const kept = adoptPendingPhoto(localPhotoUri, saved.id);
        // Upload failed: the local copy is the only photo, so point at it.
        if (kept && !saved.imageUrl) saved.imageUrl = kept;
      }
      setMeals((prev) => prev.map((m) => m.id === tempId ? saved : m));
      const bundle = extractTodayBundle(body);
      if (bundle) applyTodayReconcile(bundle);
      void syncToday();
      return;
    }

    // rollback on failure
    setMeals((prev) => prev.filter((m) => m.id !== tempId));
    applyTodayOptimistic({
      caloriesConsumed: -entry.calories,
      proteinConsumed:  -(entry.protein ?? 0),
      carbsConsumed:    -(entry.carbs ?? 0),
      fatConsumed:      -(entry.fat ?? 0),
    });
    throw new Error('Failed to log meal');
  }, [syncToday]);

  function previewFromApiRow(row: Record<string, unknown>): PhotoPreview {
    return {
      name:    String(row.meal_name ?? ''),
      cals:    toApiNumber(row.calories) ?? 0,
      protein: toApiNumber(row.protein) ?? 0,
      carbs:   toApiNumber(row.carbs) ?? 0,
      fat:     toApiNumber(row.fat) ?? 0,
    };
  }

  // ── Upload a food photo (storage only, no DB write) ──────────────────────
  const uploadMealPhoto = useCallback(async (base64Image: string, base64Thumb?: string): Promise<string | null> => {
    try {
      const { ok, body } = await apiFetch('/food/upload-image', {
        method: 'POST',
        body:   JSON.stringify({ base64Image, ...(base64Thumb ? { base64Thumb } : {}) }),
      });
      if (!ok) return null;
      return typeof body.image_url === 'string' ? body.image_url : null;
    } catch {
      return null;
    }
  }, []);

  // ── Preview via photo (analyze only, no DB save) ─────────────────────────
  const previewPhoto = useCallback(async (base64Image: string): Promise<PhotoPreview | null> => {
    const { ok, status, body } = await apiFetch('/food/photo/preview', {
      method: 'POST',
      body:   JSON.stringify({ base64Image }),
    });
    if (!ok) {
      if (body?.error === 'zero_calories') throw new ZeroCaloriesError();
      if (isUpgradeRequired(status, body)) throw new ProRequiredError();
      return null;
    }
    // A successful scan may have spent a free use.
    void refreshFreeUses();
    const d = body.data as Record<string, unknown>;
    if (!d) return null;
    return previewFromApiRow(d);
  }, []);

  // ── Preview via barcode (lookup only, no DB save) ────────────────────────
  const previewBarcode = useCallback(async (barcode: string): Promise<BarcodePreview | null> => {
    const { ok, status, body } = await apiFetch('/food/barcode/preview', {
      method: 'POST',
      body:   JSON.stringify({ barcode }),
    });
    if (!ok) {
      if (isUpgradeRequired(status, body)) throw new ProRequiredError();
      return null;
    }
    const d = body.data as Record<string, unknown>;
    if (!d) return null;
    const base = previewFromApiRow(d);
    const imageUrl = typeof d.image_url === 'string' ? d.image_url : undefined;
    return { ...base, imageUrl };
  }, []);

  // ── Analyze via photo ────────────────────────────────────────────────────
  const analyzePhoto = useCallback(async (base64Image: string): Promise<MealItem | null> => {
    // Return cached result immediately if we've seen this image before
    const cached = await getCachedAnalysis(base64Image);
    if (cached) {
      setMeals((prev) => [...prev, cached]);
      applyTodayOptimistic({
        caloriesConsumed: cached.cals,
        proteinConsumed:  cached.protein ?? 0,
        carbsConsumed:    cached.carbs ?? 0,
        fatConsumed:      cached.fat ?? 0,
      });
      void syncToday();
      return cached;
    }

    const { ok, body } = await apiFetch('/food/photo', {
      method: 'POST',
      body:   JSON.stringify({
        base64Image,
        log_date:   todayDateString(),
        meal_label: deriveMealLabel(new Date()).toLowerCase(),
      }),
    });
    if (!ok || !body.data) return null;
    const item = fromApiLog(body.data as Record<string, unknown>);
    if (item.cals === 0) {
      // Remove the server-saved entry and ask the user to retry
      await apiFetch(`/food/log/${item.id}`, { method: 'DELETE' });
      throw new ZeroCaloriesError();
    }
    setMeals((prev) => [...prev, item]);
    cacheAnalysis(base64Image, item);
    applyTodayOptimistic({
      caloriesConsumed: item.cals,
      proteinConsumed:  item.protein ?? 0,
      carbsConsumed:    item.carbs ?? 0,
      fatConsumed:      item.fat ?? 0,
    });
    const bundle = extractTodayBundle(body);
    if (bundle) applyTodayReconcile(bundle);
    void syncToday();
    return item;
  }, [syncToday]);

  // ── Log via barcode ──────────────────────────────────────────────────────
  const logBarcode = useCallback(async (barcode: string) => {
    const { ok, status, body } = await apiFetch('/food/barcode', {
      method: 'POST',
      body:   JSON.stringify({ barcode, log_date: todayDateString() }),
    });
    if (!ok || !body.data) {
      if (isUpgradeRequired(status, body)) throw new ProRequiredError();
      throw new Error('Failed to look up barcode');
    }
    // A logged barcode may have spent a free use.
    void refreshFreeUses();
    const saved = fromApiLog(body.data as Record<string, unknown>);
    setMeals((prev) => [...prev, saved]);
    applyTodayOptimistic({
      caloriesConsumed: saved.cals,
      proteinConsumed:  saved.protein ?? 0,
      carbsConsumed:    saved.carbs ?? 0,
      fatConsumed:      saved.fat ?? 0,
    });
    const bundle = extractTodayBundle(body);
    if (bundle) applyTodayReconcile(bundle);
    void syncToday();
  }, [syncToday]);

  // ── Delete meal ──────────────────────────────────────────────────────────
  const deleteMeal = useCallback(async (id: string) => {
    const snapshot = meals;
    const removed  = meals.find((m) => m.id === id);
    setMeals((prev) => prev.filter((m) => m.id !== id));

    if (removed) {
      applyTodayOptimistic({
        caloriesConsumed: -removed.cals,
        proteinConsumed:  -(removed.protein ?? 0),
        carbsConsumed:    -(removed.carbs ?? 0),
        fatConsumed:      -(removed.fat ?? 0),
      });
    }

    const { ok, body } = await apiFetch(`/food/log/${id}`, { method: 'DELETE' });
    if (!ok) {
      setMeals(snapshot);
      if (removed) {
        applyTodayOptimistic({
          caloriesConsumed: removed.cals,
          proteinConsumed:  removed.protein ?? 0,
          carbsConsumed:    removed.carbs ?? 0,
          fatConsumed:      removed.fat ?? 0,
        });
      }
      throw new Error('Failed to delete meal');
    }
    deleteLocalMealPhoto(id);
    const bundle = extractTodayBundle(body);
    if (bundle) applyTodayReconcile(bundle);
    void syncToday();
  }, [meals, syncToday]);

  // Housekeeping for on-device meal photos (abandoned staged copies, old photos).
  useEffect(() => {
    pruneLocalMealPhotos();
  }, []);

  // ── Refresh ──────────────────────────────────────────────────────────────
  const refreshLogs = useCallback(async () => {
    await fetchLogs(todayDateString(), true);
  }, [fetchLogs]);

  // ── Fetch for any date without touching context state ─────────────────────
  const fetchForDate = useCallback(async (date: string, force = false): Promise<MealItem[]> => {
    if (!user?.id) return [];
    const key = buildResourceKey('food-logs', user.id, date);
    const rows = await fetchWithResourceCache<MealItem[]>(
      key,
      ttlForDate(date),
      async () => {
        const { ok, body } = await apiFetch(`/food/logs?date=${encodeURIComponent(date)}`);
        if (!ok) return null;
        return foodLogRowsFromResponse(body).map(fromApiLog);
      },
      { force },
    );
    return rows ?? [];
  }, [user?.id]);

  // ── Food database: search ────────────────────────────────────────────────
  const searchFoods = useCallback(async (query: string): Promise<Food[]> => {
    const q = normalizeFoodQuery(query);
    if (q.length < 2) return [];

    const fetchPage = async (): Promise<Food[] | null> => {
      const { ok, body } = await apiFetch(`/food/search?q=${encodeURIComponent(q)}`);
      if (!ok) return null;
      const foods = Array.isArray(body.data) ? (body.data as Food[]) : [];
      // Returning null for an empty page keeps "no results" out of the cache.
      // A miss is exactly the case worth retrying — the food may be added
      // upstream, or the request may have degraded to a partial result.
      return foods.length > 0 ? foods : null;
    };

    // No user id yet (cold start mid-auth) — still search, just uncached.
    if (!user?.id) return (await fetchPage()) ?? [];

    const key = foodSearchCacheKey(user.id, q);
    const foods = await fetchWithResourceCache<Food[]>(
      key,
      FOOD_SEARCH_TTL_MS,
      fetchPage,
      // Serve the previous page instantly and refresh behind it: results for a
      // given query are near-static, so waiting on the network to redraw an
      // identical list is pure latency.
      { allowStale: true },
    );

    if (foods) void rememberSearchKey(user.id, key);
    return foods ?? [];
  }, [user?.id]);

  // ── Food database: detail ────────────────────────────────────────────────
  const getFood = useCallback(async (foodId: string): Promise<Food | null> => {
    if (!user?.id) return null;

    // Foods are effectively immutable, so this can be cached hard — it saves a
    // round trip every time the same food is opened from search or recents.
    const key = buildResourceKey('food-item', user.id, foodId);
    const food = await fetchWithResourceCache<Food | null>(
      key,
      FOOD_DETAIL_TTL_MS,
      async () => {
        const { ok, body } = await apiFetch(`/food/${encodeURIComponent(foodId)}`);
        if (!ok || !body.data) return null;
        return body.data as Food;
      },
    );
    return food ?? null;
  }, [user?.id]);

  // ── Food database: recents ───────────────────────────────────────────────
  const getRecentFoods = useCallback(async (): Promise<Food[]> => {
    if (!user?.id) return [];

    const key = buildResourceKey('food-recent', user.id);
    const foods = await fetchWithResourceCache<Food[]>(
      key,
      RECENT_FOODS_TTL_MS,
      async () => {
        const { ok, body } = await apiFetch('/food/recent');
        if (!ok) return null;
        return Array.isArray(body.data) ? (body.data as Food[]) : [];
      },
    );
    return foods ?? [];
  }, [user?.id]);

  // ── Log a food from the database ─────────────────────────────────────────
  const logFoodById = useCallback(async (
    food: Food,
    grams: number,
    label: ManualMealInput['label'],
  ) => {
    const now     = new Date();
    const tempId  = `optimistic-${Date.now()}`;
    // Computed locally only so the row appears instantly; the server recomputes
    // and the reconcile below replaces these with the authoritative values.
    const macros  = macrosForGrams(food, grams);

    const optimistic: MealItem = {
      id:      tempId,
      meal:    titleMealLabel(label),
      name:    food.name,
      cals:    macros.calories,
      protein: macros.protein,
      carbs:   macros.carbs,
      fat:     macros.fat,
      time:    now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      imageUrl: food.imageUrl,
    };

    setMeals((prev) => [...prev, optimistic]);
    applyTodayOptimistic({
      caloriesConsumed: macros.calories,
      proteinConsumed:  macros.protein,
      carbsConsumed:    macros.carbs,
      fatConsumed:      macros.fat,
    });

    const { ok, status, body } = await apiFetch('/food/log-by-id', {
      method: 'POST',
      body:   JSON.stringify({
        food_id:    food.id,
        grams,
        meal_label: label,
        log_date:   todayDateString(),
      }),
    });

    if (ok && body.data) {
      void refreshFreeUses();
      const saved = fromApiLog(body.data as Record<string, unknown>);
      saved.meal = titleMealLabel(label);
      setMeals((prev) => prev.map((m) => m.id === tempId ? saved : m));

      // A newly logged food becomes a "recent" — drop the cached list so the
      // search screen reflects it next time it opens.
      if (user?.id) {
        void invalidateResourceCache(buildResourceKey('food-recent', user.id));
      }

      const bundle = extractTodayBundle(body);
      if (bundle) applyTodayReconcile(bundle);
      void syncToday();
      return;
    }

    setMeals((prev) => prev.filter((m) => m.id !== tempId));
    applyTodayOptimistic({
      caloriesConsumed: -macros.calories,
      proteinConsumed:  -macros.protein,
      carbsConsumed:    -macros.carbs,
      fatConsumed:      -macros.fat,
    });
    if (isUpgradeRequired(status, body)) throw new ProRequiredError();
    throw new Error('Failed to log food');
  }, [syncToday, user?.id]);

  return (
    <FoodContext.Provider value={{
      meals, mealGoal, totalCalories, totalProtein, totalCarbs, totalFat,
      remaining, isLoading,
      addMeal, uploadMealPhoto, previewPhoto, previewBarcode, analyzePhoto, logBarcode, deleteMeal, refreshLogs, fetchForDate,
      searchFoods, getFood, getRecentFoods, logFoodById,
    }}>
      {children}
    </FoodContext.Provider>
  );
}

// ── Hook ──────────────────────────────────────────────────────────────────

export function useFood(): FoodContextValue {
  const ctx = useContext(FoodContext);
  if (!ctx) throw new Error('useFood must be used inside <FoodProvider>');
  return ctx;
}
