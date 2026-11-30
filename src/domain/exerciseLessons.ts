export interface ExerciseLesson {
  readonly exerciseId: string;
  readonly title: string;
  readonly visual: 'pec-fly-storyboard-v1';
}

const lessons: readonly ExerciseLesson[] = [
  {
    exerciseId: 'seated-pec-fly',
    title: 'Seated pec fly movement',
    visual: 'pec-fly-storyboard-v1',
  },
];

export function lessonForExercise(exerciseId: string): ExerciseLesson | null {
  return lessons.find((lesson) => lesson.exerciseId === exerciseId) ?? null;
}
