import { calculateCalorieBudget, calculateMacros, calculateNutritionPlan, type NutritionInput } from '@/utils/nutrition';

const base: NutritionInput = {
  sex: 'male',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  activityLevel: 'moderately_active',
  goal: 'maintain',
};

describe('calculateNutritionPlan (cited in constants/sources.ts)', () => {
  it('uses Mifflin-St Jeor for BMR', () => {
    // 10*80 + 6.25*180 - 5*30 + 5
    expect(calculateNutritionPlan(base).bmr).toBe(1780);
  });

  it('applies the -500 kcal deficit and the sex floors', () => {
    const plan = calculateNutritionPlan({ ...base, goal: 'lose_weight' });
    expect(plan.calorieBudget).toBe(plan.tdee - 500);
    expect(calculateCalorieBudget({ ...base, sex: 'female', weightKg: 45, heightCm: 150, age: 70, activityLevel: 'sedentary', goal: 'lose_weight' })).toBe(1200);
    expect(calculateCalorieBudget({ ...base, weightKg: 50, heightCm: 155, age: 70, activityLevel: 'sedentary', goal: 'lose_weight' })).toBe(1500);
  });

  it('uses goal-aware protein g/kg within the ISSN range', () => {
    expect(calculateMacros(base).proteinG).toBe(128); // 1.6 g/kg
    expect(calculateMacros({ ...base, goal: 'build_muscle' }).proteinG).toBe(160); // 2.0 g/kg
  });
});

describe('calculateMacros stays inside IOM bounds', () => {
  const heavyDeficit: NutritionInput = {
    sex: 'female', age: 40, heightCm: 160, weightKg: 120,
    activityLevel: 'sedentary', goal: 'lose_weight',
  };

  it('caps protein at 35% of calories', () => {
    const budget = calculateCalorieBudget(heavyDeficit);
    const m = calculateMacros(heavyDeficit, budget);
    expect(m.proteinKcal / budget).toBeLessThanOrEqual(0.35);
    expect(m.proteinG).toBeLessThan(240); // uncapped would be 2.0 g/kg
  });

  it('keeps carbs at or above 130 g and fat at or above 20%', () => {
    for (const goal of ['lose_weight', 'build_muscle', 'maintain', 'boost_energy'] as const) {
      for (const weightKg of [45, 70, 100, 140]) {
        const input = { ...heavyDeficit, goal, weightKg };
        const budget = calculateCalorieBudget(input);
        const m = calculateMacros(input, budget);
        expect(m.carbsG).toBeGreaterThanOrEqual(129); // rounding slack
        expect(m.fatKcal / budget).toBeGreaterThanOrEqual(0.195);
        expect(m.fatKcal / budget).toBeLessThanOrEqual(0.35);
      }
    }
  });

  it('leaves typical plans unchanged', () => {
    const m = calculateMacros(base, 2759);
    expect(m.fatKcal).toBe(Math.round(2759 * 0.28));
  });
});

describe('calculateMacros with a user-chosen protein target', () => {
  it('uses the override and recomputes carbs and fat around it', () => {
    const m = calculateMacros(base, 2500, 150);
    expect(m.proteinG).toBe(150);
    expect(m.proteinKcal + m.fatKcal + m.carbsKcal).toBeLessThanOrEqual(2500 + 4);
  });

  it('still caps an override at 35% of calories', () => {
    const m = calculateMacros(base, 1500, 300);
    expect(m.proteinKcal / 1500).toBeLessThanOrEqual(0.35);
  });
});
