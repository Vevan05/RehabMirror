export type ExerciseId = "bodyweight-squat";

// Only aggregate measurements and timestamps leave the session controller.
export type SessionResult = Readonly<{
  exerciseId: ExerciseId;
  startedAt: string;
  endedAt: string;
  activeMs: number;
  reps: number;
  averageRepMs: number | null;
  interruptions: number;
  averageConfidence: number | null;
}>;

export function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
}
