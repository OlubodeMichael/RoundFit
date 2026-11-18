/**
 * Client-side nutrition math: BMR, TDEE, calorie budget, and macro targets.
 *
 * All functions are pure and deterministic. They take canonical profile types
 * (see `@/context/auth-context`) so callers with raw onboarding IDs must
 * normalise first (e.g. via `sign-up.tsx`'s `mapGoal` / `mapActivity`).
 *
 * Formula references (cited in-app via `@/constants/sources`, keep in sync
 * with SOURCE_GROUPS.calorieTarget / macroTargets when changing numbers):
 *   - BMR: Mifflin-St Jeor (1990), preferred per Frankenfield 2005.
 *   - TDEE: BMR x activity factor (FAO/WHO/UNU 2004 method).
 *   - Deficit -500 kcal and 1,200 / 1,500 kcal floors: AHA/ACC/TOS 2013.
 *   - Surplus +300 kcal: Iraki 2019.
 *   - Protein 1.6-2.0 g/kg: ISSN position stand 2017 (1.4-2.0 g/kg).
 *   - Protein <= 35%, fat >= 20%, carbs >= 130 g: IOM DRI 2005.
 */

import type { UserProfile, UserGoal } from '@/context/auth-context';

// ── Types ──────────────────────────────────────────────────────────────────

export type Sex           = UserProfile['sex'];
export type ActivityLevel = UserProfile['activityLevel'];

export interface NutritionInput {
  sex:           Sex;
  /** Whole years. */
  age:           number;
  heightCm:      number;
  weightKg:      number;
  activityLevel: ActivityLevel;
  goal:          UserGoal;
}

export interface MacroTargets {
  /** Protein target in grams/day. */
  proteinG:    number;
  /** Carbs target in grams/day. */
  carbsG:      number;
  /** Fat target in grams/day. */
  fatG:        number;
  /** Kcal contributed by protein (proteinG × 4). */
  proteinKcal: number;
  /** Kcal contributed by carbs (carbsG × 4). */
  carbsKcal:   number;
  /** Kcal contributed by fat (fatG × 9). */
  fatKcal:     number;
}

export interface NutritionPlan {
  /** Basal metabolic rate (kcal/day). */
  bmr:           number;
  /** Total daily energy expenditure (kcal/day). */
  tdee:          number;
  /** Target intake for the user's goal (kcal/day). */
  calorieBudget: number;
  /** Macro breakdown for `calorieBudget`. */
  macros:        MacroTargets;
}

// ── Constants ──────────────────────────────────────────────────────────────

/** Kcal per gram of each macronutrient. */
export const KCAL_PER_G_PROTEIN = 4;
export const KCAL_PER_G_CARBS   = 4;
export const KCAL_PER_G_FAT     = 9;

/** Activity multiplier applied to BMR to yield TDEE. */
const ACTIVITY_MULTIPLIER: Record<ActivityLevel, number> = {
  sedentary:         1.2,
  lightly_active:    1.375,
  moderately_active: 1.55,
  very_active:       1.725,
};

/** Calorie delta vs TDEE for each goal (kcal/day). */
const GOAL_CALORIE_DELTA: Record<UserGoal, number> = {
  lose_weight:  -500,
  build_muscle:  300,
  boost_energy:    0,
  maintain:        0,
};

/** Protein target in g per kg of bodyweight, tuned per goal. */
const PROTEIN_G_PER_KG: Record<UserGoal, number> = {
  lose_weight:  2.0,
  build_muscle: 2.0,
  boost_energy: 1.6,
  maintain:     1.6,
};

/** Fraction of total daily kcal that should come from fat. */
const FAT_KCAL_SHARE: Record<UserGoal, number> = {
  lose_weight:  0.28,
  build_muscle: 0.25,
  boost_energy: 0.30,
  maintain:     0.28,
};

/** IOM AMDR upper bound for protein as a share of energy. */
const PROTEIN_MAX_KCAL_SHARE = 0.35;

/** IOM AMDR lower bound for fat as a share of energy. */
const FAT_MIN_KCAL_SHARE = 0.20;

/** IOM RDA for carbohydrate (g/day, adults). */
const CARBS_MIN_G = 130;

/** Safety floors so aggressive goals don't produce unsafe budgets. */
const MIN_CALORIE_BUDGET_MALE   = 1500;
const MIN_CALORIE_BUDGET_FEMALE = 1200;

/** Lowest daily calorie target allowed for `sex` (AHA/ACC/TOS 2013). */
export function minimumCalorieBudget(sex: Sex): number {
  return sex === 'female' ? MIN_CALORIE_BUDGET_FEMALE : MIN_CALORIE_BUDGET_MALE;
}

// ── Core calculators ───────────────────────────────────────────────────────

/**
 * Mifflin-St Jeor basal metabolic rate.
 * Returns kcal/day rounded to the nearest integer.
 */
export function calculateBMR(
  input: Pick<NutritionInput, 'sex' | 'age' | 'heightCm' | 'weightKg'>,
): number {
  const { sex, age, heightCm, weightKg } = input;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  const bmr  = sex === 'male' ? base + 5 : base - 161;
  return Math.round(bmr);
}

/**
 * Total daily energy expenditure = BMR × activity multiplier.
 * Represents maintenance calories before any goal adjustment.
 */
export function calculateTDEE(
  input: Pick<NutritionInput, 'sex' | 'age' | 'heightCm' | 'weightKg' | 'activityLevel'>,
): number {
  const bmr = calculateBMR(input);
  return Math.round(bmr * ACTIVITY_MULTIPLIER[input.activityLevel]);
}

/**
 * Target daily calories for the user's goal, floor-clamped by sex.
 * Formula: TDEE + goal delta, never below the safety floor.
 */
export function calculateCalorieBudget(input: NutritionInput): number {
  const tdee     = calculateTDEE(input);
  const adjusted = tdee + GOAL_CALORIE_DELTA[input.goal];
  const floor    = minimumCalorieBudget(input.sex);
  return Math.max(floor, Math.round(adjusted));
}

/**
 * Macro targets for a given calorie budget.
 *
 * Allocation order (protein first, fat second, carbs fill the rest):
 *   1. Protein  → goal-aware g/kg, capped at 35% of kcal (IOM AMDR)
 *   2. Fat      → goal-aware share of kcal (25-30%, within the 20-35% AMDR)
 *   3. Carbs    → whatever kcal remain. If that falls under the 130 g RDA,
 *                 fat gives way down to its 20% floor to make room.
 *
 * If `calorieBudget` is omitted it is computed from `input`.
 * `proteinOverrideG` replaces the goal-aware protein (a user-chosen target);
 * it is still capped at 35% of kcal.
 */
export function calculateMacros(
  input: NutritionInput,
  calorieBudget: number = calculateCalorieBudget(input),
  proteinOverrideG?: number,
): MacroTargets {
  const proteinByWeight =
    typeof proteinOverrideG === 'number' && proteinOverrideG > 0
      ? Math.round(proteinOverrideG)
      : Math.round(input.weightKg * PROTEIN_G_PER_KG[input.goal]);
  const proteinCapG     = Math.floor((calorieBudget * PROTEIN_MAX_KCAL_SHARE) / KCAL_PER_G_PROTEIN);
  const proteinG        = Math.max(0, Math.min(proteinByWeight, proteinCapG));
  const proteinKcal     = proteinG * KCAL_PER_G_PROTEIN;

  let fatKcal = Math.round(calorieBudget * FAT_KCAL_SHARE[input.goal]);
  const carbsFloorKcal = CARBS_MIN_G * KCAL_PER_G_CARBS;
  if (calorieBudget - proteinKcal - fatKcal < carbsFloorKcal) {
    const fatFloorKcal = Math.round(calorieBudget * FAT_MIN_KCAL_SHARE);
    fatKcal = Math.max(fatFloorKcal, calorieBudget - proteinKcal - carbsFloorKcal);
  }
  const fatG = Math.round(fatKcal / KCAL_PER_G_FAT);

  const remainingKcal = Math.max(0, calorieBudget - proteinKcal - fatKcal);
  const carbsG        = Math.round(remainingKcal / KCAL_PER_G_CARBS);
  const carbsKcal     = carbsG * KCAL_PER_G_CARBS;

  return { proteinG, carbsG, fatG, proteinKcal, carbsKcal, fatKcal };
}

/**
 * The user's effective daily protein target in grams — single source of truth
 * shared by the home macros and the profile daily-targets so they never
 * disagree. Uses a manually-set target when present, otherwise the goal-aware
 * calculated value (`calculateMacros`).
 */
export function resolveProteinTargetG(
  input: NutritionInput,
  proteinTarget?: number | null,
): number {
  if (typeof proteinTarget === 'number' && proteinTarget > 0) {
    return Math.round(proteinTarget);
  }
  return calculateMacros(input).proteinG;
}

/**
 * One-shot: BMR + TDEE + calorie budget + macros.
 * This is the function the onboarding reveal screen should call.
 */
export function calculateNutritionPlan(input: NutritionInput): NutritionPlan {
  const bmr           = calculateBMR(input);
  const tdee          = calculateTDEE(input);
  const calorieBudget = calculateCalorieBudget(input);
  const macros        = calculateMacros(input, calorieBudget);
  return { bmr, tdee, calorieBudget, macros };
}
