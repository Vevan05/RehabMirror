import { createRecorder, maxRecordedReps } from "../analysis/record";
import { createSquatCounter, emptyStats } from "../exercises/squat";
import { framingCue } from "../pose/framing";
import { measureLeg } from "../pose/geometry";
import type { PoseFrame } from "../pose/tracking";
import type { SessionResult } from "./result";

export type SessionStatus = "setup" | "readying" | "active" | "paused" | "finished";

// Frame timestamps and UI actions share the performance.now() clock.
export function createSquatSession(timeOrigin: number) {
  let status: SessionStatus = "setup";
  const recorder = createRecorder();
  let counter = createSquatCounter();
  let stats = emptyStats;
  let cue: string | null = null;
  let lastFrame = -Infinity;
  let startTime: number | null = null;
  let segmentStart = 0;
  let elapsed = 0;
  let bankedReps = 0;
  let interruptions = 0;
  let confidenceTotal = 0;
  let samples = 0;
  let result: SessionResult | null = null;

  function snapshot(now: number) {
    const activeMs = Math.round(elapsed + (status === "active" ? Math.max(0, now - segmentStart) : 0));
    const reps = bankedReps + stats.reps;
    return {
      status, cue, phase: stats.phase, angle: stats.angle, started: startTime !== null,
      reps, activeMs, interruptions, result,
      averageConfidence: samples ? confidenceTotal / samples : null,
      averageRepMs: reps ? activeMs / reps : null,
    };
  }

  function arm(now: number) {
    if (status !== "setup" && status !== "paused") return;
    status = "readying";
    lastFrame = now;
    counter = createSquatCounter(now, recorder);
    stats = emptyStats;
    cue = null;
  }

  function observe(frame: PoseFrame) {
    const now = frame.timestamp;
    if (status === "finished" || now <= lastFrame || !Number.isFinite(now)) return;
    lastFrame = now;
    cue = framingCue(frame);
    if (status === "setup" || status === "paused") {
      stats = { ...emptyStats, angle: measureLeg(frame)?.angle ?? null };
      return;
    }
    // Check head-to-foot framing before starting. During a set the leg alone
    // drives counting so a briefly hidden face does not discard a valid rep.
    if (status === "readying" && cue) {
      counter.interrupt();
      stats = emptyStats;
      return;
    }
    const next = counter.update(frame);
    if (!next) return;
    if (status === "readying" && next.phase === "standing") {
      status = "active";
      startTime ??= now;
      segmentStart = now;
    }
    if (status === "active") {
      if (next.phase === "waiting" && stats.phase !== "waiting") interruptions++;
      confidenceTotal += frame.pose.confidence;
      samples++;
    }
    stats = next;
  }

  function pause(now: number) {
    if (status !== "active" && status !== "readying") return;
    if (status === "active") elapsed += Math.max(0, now - segmentStart);
    recorder.discard();
    bankedReps += stats.reps;
    stats = emptyStats;
    lastFrame = now;
    status = startTime === null ? "setup" : "paused";
  }

  function finish(now: number) {
    if (startTime === null || result) return;
    const measurements = recorder.finish();
    pause(now);
    const { reps, activeMs, averageRepMs, averageConfidence } = snapshot(now);
    result = {
      exerciseId: "bodyweight-squat",
      ...(reps <= maxRecordedReps ? { measurements } : {}),
      startedAt: new Date(timeOrigin + startTime).toISOString(),
      endedAt: new Date(timeOrigin + now).toISOString(),
      reps, activeMs, averageRepMs, interruptions, averageConfidence,
    };
    status = "finished";
  }

  return { arm, observe, pause, finish, snapshot };
}

export type SessionView = ReturnType<ReturnType<typeof createSquatSession>["snapshot"]>;
