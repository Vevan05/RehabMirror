import type { Measurements } from "../analysis/record";

export type ExerciseId = "bodyweight-squat";

// Numeric summaries only. Older sessions have no rep measurements.
export type SessionResult = Readonly<{
  exerciseId: ExerciseId;
  measurements?: Measurements;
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
