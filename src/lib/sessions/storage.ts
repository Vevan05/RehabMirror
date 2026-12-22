import type { SessionResult } from "./result";

export type SavedSession = SessionResult & { id: string };

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647;
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

// Only these aggregate values can cross the persistence boundary.
// Participant identity comes from the database and pace is derived on read.
export function toSessionRow(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const { exerciseId, startedAt, endedAt, activeMs, reps, interruptions, averageConfidence } =
    input as Record<string, unknown>;
  if (exerciseId !== "bodyweight-squat" || !timestamp(startedAt) || !timestamp(endedAt) ||
      !count(activeMs) || !count(reps) || !count(interruptions)) return null;
  const duration = Date.parse(endedAt) - Date.parse(startedAt);
  if (duration < 0 || activeMs > duration + 1) return null;
  if (averageConfidence !== null && !(typeof averageConfidence === "number" &&
      averageConfidence >= 0 && averageConfidence <= 1)) return null;
  return {
    exercise_id: exerciseId, started_at: startedAt, ended_at: endedAt,
    active_ms: activeMs, reps, interruptions, average_confidence: averageConfidence,
  } as const;
}

type SessionRow = NonNullable<ReturnType<typeof toSessionRow>> & { id: string };

export function fromSessionRow(row: SessionRow): SavedSession {
  return {
    id: row.id, exerciseId: row.exercise_id, startedAt: row.started_at, endedAt: row.ended_at,
    activeMs: row.active_ms, reps: row.reps, interruptions: row.interruptions,
    averageConfidence: row.average_confidence,
    averageRepMs: row.reps === 0 ? null : row.active_ms / row.reps,
  };
}
