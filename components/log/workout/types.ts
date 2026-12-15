export type WorkoutType = 'strength' | 'run' | 'cardio' | 'hiit' | 'yoga' | 'other';
export type Intensity = 'low' | 'moderate' | 'high' | 'max';

export type SetRow = {
  id: string;
  reps: string;
  weight: string;
  /** Unit `weight` was typed in. Missing = the user's profile unit. */
  unit?: 'kg' | 'lb';
};

export interface SelectedExercise {
  name: string;
  sets: SetRow[];
}

export type ExerciseSection = {
  category: string;
  exercises: string[];
};
