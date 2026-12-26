import type { PoseFrame } from "../pose/tracking";
import type { SessionResult } from "./result";

export type WorkoutPlan = Readonly<{ sets: number; reps: number; restSeconds: number }>;
export const preset: WorkoutPlan = { sets: 3, reps: 10, restSeconds: 60 };
export const maxSets = 10;
export const maxTarget = 100;
export const maxRestSeconds = 300;
export const countdownMs = 3000;

export function validPlan({ sets, reps, restSeconds }: WorkoutPlan) {
  return Number.isInteger(sets) && sets >= 1 && sets <= maxSets &&
    Number.isInteger(reps) && reps >= 1 && reps <= maxTarget &&
    Number.isInteger(restSeconds) && restSeconds >= 0 && restSeconds <= maxRestSeconds;
}

type SetView = { started: boolean; reps: number; result: SessionResult | null };
type ExerciseSet<T> = {
  snapshot(now: number): T;
  observe(frame: PoseFrame): void;
  arm(now: number): void;
  pause(now: number): void;
  finish(now: number): void;
};
type Interval = { kind: "rest" | "countdown"; until: number };

// The exercise owns rep detection and active time. The workout only advances
// on confirmed reps and never forwards rest or countdown frames to a set.
export function createWorkout<T extends SetView>(makeSet: () => ExerciseSet<T>, plan: WorkoutPlan | null) {
  if (plan && !validPlan(plan)) throw new RangeError("Invalid workout plan");
  let current = makeSet();
  let sets: readonly SessionResult[] = [];
  let interval: Interval | null = null;
  let pausedAt: number | null = null;
  let done = false;

  function snapshot(now: number) {
    return {
      ...current.snapshot(now), plan, sets, done,
      interval: interval?.kind ?? null,
      seconds: interval ? Math.max(1, Math.ceil((interval.until - (pausedAt ?? now)) / 1000)) : 0,
      intervalPaused: pausedAt !== null,
    };
  }

  function countdown(now: number) {
    interval = { kind: "countdown", until: now + countdownMs };
  }

  function arm(now: number) {
    if (done) return;
    if (interval && pausedAt !== null) {
      interval.until += now - pausedAt;
      pausedAt = null;
    } else if (!interval) {
      if (plan && !current.snapshot(now).started) countdown(now);
      else current.arm(now);
    }
  }

  function pause(now: number) {
    if (done) return;
    if (interval) pausedAt ??= now;
    else current.pause(now);
  }

  function skipRest(now: number) {
    if (interval?.kind === "rest" && pausedAt === null) countdown(now);
  }

  function resetSet() {
    if (!done && !interval) current = makeSet();
  }

  function record(now: number) {
    current.finish(now);
    const { result } = current.snapshot(now);
    if (result) sets = [...sets, result];
  }

  function finish(now: number) {
    if (done) return;
    interval = null;
    pausedAt = null;
    record(now);
    done = true;
  }

  function observe(frame: PoseFrame) {
    if (done || pausedAt !== null) return;
    const now = frame.timestamp;
    if (interval) {
      if (now < interval.until) return;
      if (interval.kind === "rest") {
        countdown(now);
        return;
      }
      interval = null;
      current.arm(now);
    }
    current.observe(frame);
    if (!plan || current.snapshot(now).reps < plan.reps) return;
    record(now);
    if (sets.length === plan.sets) {
      done = true;
      return;
    }
    current = makeSet();
    if (plan.restSeconds) interval = { kind: "rest", until: now + plan.restSeconds * 1000 };
    else countdown(now);
  }

  return { snapshot, observe, arm, pause, skipRest, resetSet, finish };
}
