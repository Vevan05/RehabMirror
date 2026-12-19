import { measureLeg } from "../pose/geometry";
import type { PoseFrame, Side } from "../pose/tracking";

// Starting parameters for side-view trials. Angles are internal knee angles.
export const squatSettings = {
  upright: 160,
  lowered: 105,
  margin: 5,
  minHipDrop: 0.15,
  smoothingMs: 90,
  readyMs: 250,
  bottomMs: 100,
  returnMs: 150,
  maxGapMs: 500,
};

export type SquatPhase = "waiting" | "standing" | "descending" | "lowered" | "ascending";
export type SquatStats = {
  phase: SquatPhase;
  angle: number | null;
  started: boolean;
  reps: number;
  seconds: number;
};

export const emptyStats: SquatStats = { phase: "waiting", angle: null, started: false, reps: 0, seconds: 0 };

export function createSquatCounter(resetAt = -Infinity) {
  const config = squatSettings;
  let phase: SquatPhase = "waiting";
  let reps = 0;
  let startedAt: number | null = null;
  let lastTime = -Infinity;
  let side: Side | undefined;
  let angle: number | null = null;
  let standingHip = 0;
  let standingLength = 0;
  let candidateSince: number | null = null;

  function interrupt() {
    phase = "waiting";
    side = undefined;
    angle = null;
    candidateSince = null;
  }

  // Each phase has only one timed transition. A break in its condition restarts the hold.
  function held(condition: boolean, duration: number, now: number) {
    if (!condition) {
      candidateSince = null;
      return false;
    }
    candidateSince ??= now;
    return now - candidateSince >= duration;
  }

  function update(frame: PoseFrame): SquatStats | null {
    const now = frame.timestamp;
    // A bitmap sent before Reset may still be in the worker.
    if (!Number.isFinite(now) || now < resetAt || now <= lastTime) return null;
    const dt = now - lastTime;
    lastTime = now;
    const leg = measureLeg(frame);
    if (!leg || side !== frame.pose.side || dt > config.maxGapMs) interrupt();

    if (leg) {
      side = frame.pose.side;
      const weight = 1 - Math.exp(-dt / config.smoothingMs);
      angle = angle === null ? leg.angle : angle + weight * (leg.angle - angle);
      const upright = angle >= config.upright && leg.angle >= config.upright;
      const low = angle <= config.lowered && leg.angle <= config.lowered;
      const hipDropped = leg.hipY - standingHip >= config.minHipDrop * standingLength;

      switch (phase) {
        case "waiting":
          if (held(upright, config.readyMs, now)) {
            startedAt ??= now;
            phase = "standing";
          }
          break;
        case "standing":
          if (angle < config.upright - config.margin) phase = "descending";
          break;
        case "descending":
          if (upright) phase = "standing";
          else if (held(low && hipDropped, config.bottomMs, now)) phase = "lowered";
          break;
        case "lowered":
          if (angle > config.lowered + config.margin) phase = "ascending";
          break;
        case "ascending":
          if (low) phase = "lowered";
          else if (held(upright, config.returnMs, now)) {
            reps++;
            phase = "standing";
          }
          break;
      }

      if (phase === "standing" && upright) {
        standingHip = leg.hipY;
        standingLength = leg.legLength;
      }
      if (phase === "standing" || phase === "lowered") candidateSince = null;
    }

    return {
      phase, angle, reps, started: startedAt !== null,
      seconds: startedAt === null ? 0 : Math.floor((now - startedAt) / 1000),
    };
  }

  return { update };
}
