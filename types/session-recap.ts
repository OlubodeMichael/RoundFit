import type { SessionMetricsSource } from '@/utils/session-metrics';

/** Post-session summary shown after a live workout is saved. */
export interface SessionRecapData {
  workoutName: string;
  durationMs: number;
  caloriesBurned: number;
  caloriesSource: SessionMetricsSource;
  avgHeartRate?: number;
  strainScore?: number;
  /** Strength sessions — total kg lifted (reps × weight). */
  volumeKg?: number;
  /** Cardio burn sessions — % of calorie goal reached. */
  goalPercent?: number;
  isStrength: boolean;
  /** Peak heart rate from Health / Watch, when available. */
  maxHeartRate?: number;
  /** Local ms timestamps for the "6:12 - 6:54 PM" range. */
  startedAt?: number;
  endedAt?: number;
  /** Strength sessions: per-exercise summary in logged order. */
  exercises?: SessionRecapExercise[];
  /** Strength sessions: every logged set in order, for the set-by-set chart. */
  sets?: SessionRecapSet[];
  /** Optional pre-fetched heart-rate samples (otherwise read from Health). */
  heartRatePoints?: { timestamp: Date; bpm: number }[];
}

export interface SessionRecapSet {
  exercise: string;
  reps: number;
  /** Kilograms. 0 = bodyweight. */
  weightKg: number;
}

export interface SessionRecapExercise {
  name: string;
  sets: number;
  reps: number;
  /** Heaviest set, kilograms. 0 = bodyweight only. */
  topWeightKg: number;
}
