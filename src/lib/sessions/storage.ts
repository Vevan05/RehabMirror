import { readMeasurements } from "../analysis/validate";
import type { SessionResult } from "./result";
import { maxSets, maxTarget } from "./workout";

export const sessionFields = "id,exercise_id,started_at,ended_at,active_ms,reps,interruptions,average_confidence,measurements";

export type SavedSession = SessionResult & { id: string };

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647;
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

// Only validated numeric summaries and timestamps can cross the persistence boundary.
// Participant identity comes from the database and pace is derived on read.
export function toSessionRow(input: unknown) {
  if (!input || typeof input !== "object") return null;
  const { exerciseId, startedAt, endedAt, activeMs, reps, interruptions, averageConfidence, measurements } =
    input as Record<string, unknown>;
  if (exerciseId !== "bodyweight-squat" || !timestamp(startedAt) || !timestamp(endedAt) ||
      !count(activeMs) || !count(reps) || !count(interruptions)) return null;
  const duration = Date.parse(endedAt) - Date.parse(startedAt);
  if (duration < 0 || activeMs > duration + 1) return null;
  if (averageConfidence !== null && !(typeof averageConfidence === "number" &&
      averageConfidence >= 0 && averageConfidence <= 1)) return null;
  const clean = readMeasurements(measurements, reps, activeMs);
  if (measurements !== undefined && !clean) return null;
  return {
    ...(clean ? { measurements: clean } : {}),
    exercise_id: exerciseId, started_at: startedAt, ended_at: endedAt,
    active_ms: activeMs, reps, interruptions, average_confidence: averageConfidence,
  } as const;
}

type SessionRow = NonNullable<ReturnType<typeof toSessionRow>> & { id: string };

// A personal workout is one private batch. Reject the entire submission if
// any set is invalid, overlaps another set or requests reviewer access.
export function toWorkoutRows(sets: unknown) {
  if (!Array.isArray(sets) || !sets.length || sets.length > maxSets) return null;
  const rows = [];
  let workoutStart: string | undefined;
  let previous: ReturnType<typeof toSessionRow> = null;
  for (const set of sets) {
    const row = toSessionRow(set);
    if (!row || row.reps > maxTarget || set.assignmentId !== undefined ||
        (previous && (row.started_at < previous.ended_at || row.started_at === previous.started_at))) return null;
    previous = row;
    workoutStart ??= row.started_at;
    rows.push({ ...row, workout_started_at: workoutStart, measurements: row.measurements ?? null });
  }
  return rows;
}

export function fromSessionRow(row: SessionRow): SavedSession {
  const measurements = readMeasurements(row.measurements, row.reps, row.active_ms);
  return {
    ...(measurements ? { measurements } : {}),
    id: row.id, exerciseId: row.exercise_id, startedAt: row.started_at, endedAt: row.ended_at,
    activeMs: row.active_ms, reps: row.reps, interruptions: row.interruptions,
    averageConfidence: row.average_confidence,
    averageRepMs: row.reps === 0 ? null : row.active_ms / row.reps,
  };
}

export type SavedWorkout = Pick<SavedSession, "id" | "startedAt" | "activeMs" | "reps"> & {
  sets: SavedSession[];
};

export type HistoryEntry = SavedSession | SavedWorkout;

export function fromHistoryRow(row: { planned: boolean; sets: SessionRow[] }): HistoryEntry {
  const sets = row.sets.map(fromSessionRow);
  const first = sets[0];
  if (!row.planned) return first;
  return {
    id: first.id, startedAt: first.startedAt, sets,
    reps: sets.reduce((sum, set) => sum + set.reps, 0),
    activeMs: sets.reduce((sum, set) => sum + set.activeMs, 0),
  };
}
