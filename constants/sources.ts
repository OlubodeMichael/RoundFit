// RoundFit medical and scientific sources registry.
// Used for in-app citations (App Store Guideline 1.4.1).
// Every rule, score and algorithm the app shows should map to a group below,
// and every number quoted in a group's `howWeUseIt` must match the code that
// implements it (see the file named in each group's comment).

export interface Source {
  title: string;
  authors: string;
  year: number;
  publisher: string;
  url: string;
  /** Plain-English summary of what this source supports in RoundFit (shown in-app). */
  supports: string;
}

export const SOURCES = {
  // ── Calories ─────────────────────────────────────────────────────────
  mifflin1990: {
    title: 'A new predictive equation for resting energy expenditure in healthy individuals',
    authors: 'Mifflin MD, St Jeor ST, Hill LA, et al.',
    year: 1990,
    publisher: 'American Journal of Clinical Nutrition 51(2):241-247',
    url: 'https://doi.org/10.1093/ajcn/51.2.241',
    supports: 'The Mifflin-St Jeor equation RoundFit uses to estimate your resting metabolic rate from age, sex, height and weight.',
  },
  frankenfield2005: {
    title: 'Comparison of predictive equations for resting metabolic rate in healthy nonobese and obese adults: a systematic review',
    authors: 'Frankenfield D, Roth-Yousey L, Compher C',
    year: 2005,
    publisher: 'Journal of the American Dietetic Association 105(5):775-789',
    url: 'https://doi.org/10.1016/j.jada.2005.02.005',
    supports: 'Why Mifflin-St Jeor is used over older equations such as Harris-Benedict.',
  },
  fao2004Energy: {
    title: 'Human energy requirements: report of a Joint FAO/WHO/UNU Expert Consultation',
    authors: 'Food and Agriculture Organization, World Health Organization, United Nations University',
    year: 2004,
    publisher: 'FAO Food and Nutrition Technical Report Series No. 1',
    url: 'https://www.fao.org/4/y5686e/y5686e00.htm',
    supports: 'Estimating daily energy needs by multiplying resting metabolic rate by an activity factor.',
  },
  jensen2014Obesity: {
    title: '2013 AHA/ACC/TOS Guideline for the Management of Overweight and Obesity in Adults',
    authors: 'Jensen MD, Ryan DH, Apovian CM, et al.',
    year: 2014,
    publisher: 'Circulation 129(25 Suppl 2):S102-S138',
    url: 'https://doi.org/10.1161/01.cir.0000437739.71477.ee',
    supports: 'A 500 kcal/day deficit for weight loss (about 0.5 kg per week), and minimum intakes of 1,200 kcal (women) and 1,500 kcal (men).',
  },
  iraki2019Surplus: {
    title: 'Nutrition Recommendations for Bodybuilders in the Off-Season: A Narrative Review',
    authors: 'Iraki J, Fitschen P, Espinar S, Helms E',
    year: 2019,
    publisher: 'Sports 7(7):154',
    url: 'https://doi.org/10.3390/sports7070154',
    supports: 'A small calorie surplus for muscle gain, aiming for slow weight gain of about 0.25-0.5% of body weight per week.',
  },

  // ── Macros ───────────────────────────────────────────────────────────
  iomAmdr2005: {
    title: 'Dietary Reference Intakes for Energy, Carbohydrate, Fiber, Fat, Fatty Acids, Cholesterol, Protein, and Amino Acids',
    authors: 'Institute of Medicine, Food and Nutrition Board',
    year: 2005,
    publisher: 'National Academies Press',
    url: 'https://doi.org/10.17226/10490',
    supports: 'Acceptable macronutrient ranges for adults (fat 20-35%, protein 10-35% of energy) and the 130 g/day minimum for carbohydrate.',
  },
  issnProtein2017: {
    title: 'International Society of Sports Nutrition Position Stand: protein and exercise',
    authors: 'Jäger R, Kerksick CM, Campbell BI, et al.',
    year: 2017,
    publisher: 'Journal of the International Society of Sports Nutrition 14:20',
    url: 'https://doi.org/10.1186/s12970-017-0177-8',
    supports: 'Protein targets for active people of 1.4-2.0 g/kg/day, with the higher end for calorie deficits and muscle gain.',
  },

  // ── Sleep ────────────────────────────────────────────────────────────
  watson2015Sleep: {
    title: 'Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the AASM and SRS',
    authors: 'Watson NF, Badr MS, Belenky G, et al.',
    year: 2015,
    publisher: 'Sleep 38(6):843-844',
    url: 'https://doi.org/10.5665/sleep.4716',
    supports: 'Adults should sleep 7 or more hours per night; basis for the sleep target.',
  },
  hirshkowitz2015Sleep: {
    title: "National Sleep Foundation's sleep time duration recommendations: methodology and results summary",
    authors: 'Hirshkowitz M, Whiton K, Albert SM, et al.',
    year: 2015,
    publisher: 'Sleep Health 1(1):40-43',
    url: 'https://doi.org/10.1016/j.sleh.2014.12.010',
    supports: '7-9 hours is the recommended range for adults; the sleep score is highest in this range.',
  },
  ohayon2004Stages: {
    title: 'Meta-analysis of quantitative sleep parameters from childhood to old age in healthy individuals',
    authors: 'Ohayon MM, Carskadon MA, Guilleminault C, Vitiello MV',
    year: 2004,
    publisher: 'Sleep 27(7):1255-1273',
    url: 'https://doi.org/10.1093/sleep/27.7.1255',
    supports: 'Typical share of deep and REM sleep in healthy adults, used to score sleep stages.',
  },

  // ── Activity & steps ─────────────────────────────────────────────────
  paluch2022Steps: {
    title: 'Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts',
    authors: 'Paluch AE, Bajpai S, Bassett DR, et al.',
    year: 2022,
    publisher: 'The Lancet Public Health 7(3):e219-e228',
    url: 'https://doi.org/10.1016/S2468-2667(21)00302-9',
    supports: 'Daily step goals; benefits level off around 6,000-8,000 steps (60+) and 8,000-10,000 steps (under 60).',
  },
  who2020Activity: {
    title: 'World Health Organization 2020 guidelines on physical activity and sedentary behaviour',
    authors: 'Bull FC, Al-Ansari SS, Biddle S, et al.',
    year: 2020,
    publisher: 'British Journal of Sports Medicine 54:1451-1462',
    url: 'https://doi.org/10.1136/bjsports-2020-102955',
    supports: 'Weekly activity guidance for adults (150-300 min moderate or 75-150 min vigorous, plus strength training).',
  },
  ainsworth2011Compendium: {
    title: '2011 Compendium of Physical Activities: a second update of codes and MET values',
    authors: 'Ainsworth BE, Haskell WL, Herrmann SD, et al.',
    year: 2011,
    publisher: 'Medicine & Science in Sports & Exercise 43(8):1575-1581',
    url: 'https://doi.org/10.1249/MSS.0b013e31821ece12',
    supports: 'MET values used to estimate calories burned by each activity (MET x body weight x time).',
  },

  // ── Hydration ────────────────────────────────────────────────────────
  efsa2010Water: {
    title: 'Scientific Opinion on Dietary Reference Values for water',
    authors: 'EFSA Panel on Dietetic Products, Nutrition, and Allergies',
    year: 2010,
    publisher: 'EFSA Journal 8(3):1459',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459',
    supports: 'Adequate total water intake of 2.0 L/day for women and 2.5 L/day for men; basis for the 2 L default water goal.',
  },

  // ── Recovery / readiness ─────────────────────────────────────────────
  hrvTaskForce1996: {
    title: 'Heart rate variability: standards of measurement, physiological interpretation and clinical use',
    authors: 'Task Force of the European Society of Cardiology and the North American Society of Pacing and Electrophysiology',
    year: 1996,
    publisher: 'Circulation 93(5):1043-1065',
    url: 'https://doi.org/10.1161/01.CIR.93.5.1043',
    supports: 'Standard definitions of the HRV measures used in the recovery score.',
  },
  plews2013Hrv: {
    title: 'Training adaptation and heart rate variability in elite endurance athletes: opening the door to effective monitoring',
    authors: 'Plews DJ, Laursen PB, Stanley J, Kilding AE, Buchheit M',
    year: 2013,
    publisher: 'Sports Medicine 43(9):773-781',
    url: 'https://doi.org/10.1007/s40279-013-0071-8',
    supports: 'Comparing HRV against your personal baseline to judge recovery and training readiness.',
  },
  buchheit2014Monitoring: {
    title: 'Monitoring training status with HR measures: do all roads lead to Rome?',
    authors: 'Buchheit M',
    year: 2014,
    publisher: 'Frontiers in Physiology 5:73',
    url: 'https://doi.org/10.3389/fphys.2014.00073',
    supports: 'Combining resting heart rate and HRV to monitor fatigue and training status.',
  },

  // ── Illness signals ──────────────────────────────────────────────────
  mishra2020Smartwatch: {
    title: 'Pre-symptomatic detection of COVID-19 from smartwatch data',
    authors: 'Mishra T, Wang M, Metwally AA, et al.',
    year: 2020,
    publisher: 'Nature Biomedical Engineering 4:1208-1220',
    url: 'https://doi.org/10.1038/s41551-020-00640-6',
    supports: 'Resting heart rate rising above your personal baseline can be an early sign of illness.',
  },
  radin2020Ili: {
    title: 'Harnessing wearable device data to improve state-level real-time surveillance of influenza-like illness in the USA',
    authors: 'Radin JM, Wineinger NE, Topol EJ, Steinhubl SR',
    year: 2020,
    publisher: 'The Lancet Digital Health 2(2):e85-e93',
    url: 'https://doi.org/10.1016/S2589-7500(19)30222-5',
    supports: 'Elevated resting heart rate measured by wearables tracks influenza-like illness.',
  },
  hirten2021Hrv: {
    title: 'Use of Physiological Data From a Wearable Device to Identify SARS-CoV-2 Infection and Symptoms and Predict COVID-19 Diagnosis',
    authors: 'Hirten RP, Danieletto M, Tomalin L, et al.',
    year: 2021,
    publisher: 'Journal of Medical Internet Research 23(2):e26107',
    url: 'https://doi.org/10.2196/26107',
    supports: 'A drop in HRV below your baseline, measured by Apple Watch, can accompany infection.',
  },

  // ── Training load ────────────────────────────────────────────────────
  gabbett2016Paradox: {
    title: 'The training-injury prevention paradox: should athletes be training smarter and harder?',
    authors: 'Gabbett TJ',
    year: 2016,
    publisher: 'British Journal of Sports Medicine 50(5):273-280',
    url: 'https://doi.org/10.1136/bjsports-2015-095788',
    supports: 'Comparing recent (acute) with usual (chronic) training load, and keeping the ratio near 0.8-1.3 instead of spiking.',
  },
  impellizzeri2020Acwr: {
    title: 'Acute:Chronic Workload Ratio: Conceptual Issues and Fundamental Pitfalls',
    authors: 'Impellizzeri FM, Tenan MS, Kempton T, Novak A, Coutts AJ',
    year: 2020,
    publisher: 'International Journal of Sports Physiology and Performance 15(6):907-913',
    url: 'https://doi.org/10.1123/ijspp.2019-0864',
    supports: 'Limits of workload ratios; why RoundFit treats load as guidance, not injury prediction.',
  },

  // ── Soreness ─────────────────────────────────────────────────────────
  cheung2003Doms: {
    title: 'Delayed onset muscle soreness: treatment strategies and performance factors',
    authors: 'Cheung K, Hume P, Maxwell L',
    year: 2003,
    publisher: 'Sports Medicine 33(2):145-164',
    url: 'https://doi.org/10.2165/00007256-200333020-00005',
    supports: 'Muscle soreness peaks 24-72 hours after exercise; basis for weighting the days after a workout.',
  },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

export type SourceGroupId =
  | 'calorieTarget'
  | 'macroTargets'
  | 'sleepTarget'
  | 'activity'
  | 'hydration'
  | 'recoveryScore'
  | 'illnessSignals'
  | 'trainingLoad'
  | 'sorenessEstimate';

export interface SourceGroup {
  id: SourceGroupId;
  title: string;
  /** What RoundFit actually does. Numbers here must match the implementation. */
  howWeUseIt: string;
  sources: SourceId[];
}

export const SOURCE_GROUPS: Record<SourceGroupId, SourceGroup> = {
  // utils/nutrition.ts (calculateBMR / calculateTDEE / calculateCalorieBudget),
  // app/onboarding/reveal.tsx (WEEKLY_DELTA)
  calorieTarget: {
    id: 'calorieTarget',
    title: 'Daily calorie target',
    howWeUseIt:
      'Your resting metabolic rate is estimated with the Mifflin-St Jeor equation, then multiplied by an activity factor (1.2 sedentary to 1.725 very active). ' +
      'To lose weight we subtract 500 kcal a day (about 0.45 kg or 1 lb per week); to build muscle we add 300 kcal (about 0.25 kg per week). ' +
      'Your target never goes below 1,200 kcal for women or 1,500 kcal for men.',
    sources: ['mifflin1990', 'frankenfield2005', 'fao2004Energy', 'jensen2014Obesity', 'iraki2019Surplus'],
  },
  // utils/nutrition.ts (calculateMacros)
  macroTargets: {
    id: 'macroTargets',
    title: 'Protein, carbs and fat',
    howWeUseIt:
      'Protein is set at 1.6 g per kg of body weight, or 2.0 g/kg when losing weight or building muscle, and never more than 35% of your calories. ' +
      'Fat is 25-30% of calories (never below 20%). Carbs fill the rest, with at least 130 g a day.',
    sources: ['issnProtein2017', 'iomAmdr2005'],
  },
  // utils/metric-targets.ts (DEFAULT_SLEEP_TARGET), utils/sleep-quality.ts
  sleepTarget: {
    id: 'sleepTarget',
    title: 'Sleep target and sleep score',
    howWeUseIt:
      'The default sleep target is 7.5 hours. Your sleep score is highest at 8-9 hours and drops below 7 hours. ' +
      'When stage data is available, deep sleep of 15-25% and REM of 20-25% score best.',
    sources: ['watson2015Sleep', 'hirshkowitz2015Sleep', 'ohayon2004Stages'],
  },
  // utils/metric-targets.ts (DEFAULT_STEPS_TARGET), utils/burn-prescription.ts
  activity: {
    id: 'activity',
    title: 'Steps, activity and calories burned',
    howWeUseIt:
      'The default step goal is 8,000 steps a day. Calories burned by an activity are estimated from its MET value, your body weight and the duration.',
    sources: ['paluch2022Steps', 'who2020Activity', 'ainsworth2011Compendium'],
  },
  // context/water-context.tsx (DEFAULT_GOAL_ML)
  hydration: {
    id: 'hydration',
    title: 'Water goal',
    howWeUseIt:
      'The default water goal is 2 L of drinks a day. Food supplies the remaining water in the reference intakes. You can change the goal at any time.',
    sources: ['efsa2010Water'],
  },
  // utils/readiness.ts (HRV_BREAKPOINTS, resting HR penalty)
  recoveryScore: {
    id: 'recoveryScore',
    title: 'Recovery score',
    howWeUseIt:
      "Today's HRV is compared with your own baseline: the further below it, the lower your score. " +
      'A resting heart rate more than 10% above your baseline also lowers the score.',
    sources: ['hrvTaskForce1996', 'plews2013Hrv', 'buchheit2014Monitoring'],
  },
  // utils/assemble-coaching-input.ts (deriveIllnessSignals), utils/daily-coaching.ts
  illnessSignals: {
    id: 'illnessSignals',
    title: 'Possible illness signals',
    howWeUseIt:
      'A resting heart rate at least 5% above your baseline or HRV at least 20% below it is treated as a possible sign you are run down. ' +
      'One signal limits suggestions to light activity; two suggest rest. This is not a diagnosis.',
    sources: ['mishra2020Smartwatch', 'radin2020Ili', 'hirten2021Hrv'],
  },
  // utils/readiness.ts (training load / ACR)
  trainingLoad: {
    id: 'trainingLoad',
    title: 'Training load',
    howWeUseIt:
      'Your last 3 days of training are compared with your average over the past week. A ratio of 0.85-1.15 is balanced; above 1.3 is flagged as a spike. ' +
      'This is guidance, not an injury prediction.',
    sources: ['gabbett2016Paradox', 'impellizzeri2020Acwr'],
  },
  // utils/infer-soreness.ts (DOMS_WEIGHT)
  sorenessEstimate: {
    id: 'sorenessEstimate',
    title: 'Soreness estimate',
    howWeUseIt:
      'Workouts count most toward soreness 1-2 days later and fade by day 3, following the typical timing of delayed onset muscle soreness.',
    sources: ['cheung2003Doms'],
  },
};

/** Groups behind the onboarding plan reveal (calories, macros, projection). */
export const NUTRITION_GROUP_IDS: SourceGroupId[] = ['calorieTarget', 'macroTargets'];

/** Every group, in display order, for the Profile sources screen. */
export const ALL_GROUP_IDS: SourceGroupId[] = [
  'calorieTarget',
  'macroTargets',
  'sleepTarget',
  'activity',
  'hydration',
  'recoveryScore',
  'illnessSignals',
  'trainingLoad',
  'sorenessEstimate',
];
