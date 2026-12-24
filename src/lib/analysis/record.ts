import { squatSettings, type SquatPhase, type SquatSample } from "../exercises/squat";

export type Rep = {
  minAngle: number;
  maxAngle: number;
  hipDropPct: number;
  downMs: number;
  bottomMs: number;
  upMs: number;
  visibilityPct: number;
};

export type Measurements = {
  version: 1;
  repetitions: Rep[];
  shallow: number;
  lowHipTravel: number;
  brief: number;
  unfinished: number;
};

export const attemptLimits = { maxAngle: 140, minMs: 300 };
export const maxRecordedReps = 500;
export const duration = (rep: Rep) => rep.downMs + rep.bottomMs + rep.upMs;

// Only a sustained bend that returns to standing is a missed attempt.
// A lost pose, side switch or pause discards the current movement entirely.
export function createRecorder() {
  const data: Measurements = {
    version: 1, repetitions: [], shallow: 0, lowHipTravel: 0, brief: 0, unfinished: 0,
  };
  let standingAngle = 0;
  let attempt: {
    start: number;
    last: number;
    phase: SquatPhase;
    rep: Rep;
    samples: number;
    visibility: number;
    reachedAngle: boolean;
    reachedBoth: boolean;
  } | null = null;

  function discard() {
    attempt = null;
    standingAngle = 0;
  }

  function sample({ time, phase, angle, drop, low, hipDropped, confidence }: SquatSample) {
    // Round boundaries once so consecutive phase durations add up exactly.
    const now = Math.round(time);
    if (!attempt && phase === "descending") {
      attempt = {
        start: now, last: now, phase, samples: 0, visibility: 0, reachedAngle: false, reachedBoth: false,
        rep: { minAngle: angle, maxAngle: standingAngle, hipDropPct: 0,
          downMs: 0, bottomMs: 0, upMs: 0, visibilityPct: 0 },
      };
    }
    if (phase === "standing" && angle >= squatSettings.upright) standingAngle = angle;
    if (!attempt) return;
    const { rep, last, phase: previous } = attempt;
    if (previous === "descending") rep.downMs += now - last;
    if (previous === "lowered") rep.bottomMs += now - last;
    if (previous === "ascending") rep.upMs += now - last;
    attempt.phase = phase;
    attempt.last = now;
    rep.minAngle = Math.min(rep.minAngle, angle);
    rep.maxAngle = Math.max(rep.maxAngle, angle);
    rep.hipDropPct = Math.max(rep.hipDropPct, Math.round(drop * 100));
    attempt.samples++;
    attempt.visibility += confidence;
    attempt.reachedAngle ||= low;
    attempt.reachedBoth ||= low && hipDropped;
    if (phase !== "standing") return;
    if (previous === "ascending") {
      rep.minAngle = Math.round(rep.minAngle);
      rep.maxAngle = Math.round(rep.maxAngle);
      rep.visibilityPct = Math.round(100 * attempt.visibility / attempt.samples);
      if (data.repetitions.length < maxRecordedReps) data.repetitions.push(rep);
    } else if (rep.minAngle <= attemptLimits.maxAngle && now - attempt.start >= attemptLimits.minMs) {
      if (!attempt.reachedAngle) data.shallow++;
      else if (!attempt.reachedBoth) data.lowHipTravel++;
      else data.brief++;
    }
    attempt = null;
  }

  function finish() {
    if (attempt && attempt.rep.minAngle <= attemptLimits.maxAngle && duration(attempt.rep) >= attemptLimits.minMs) data.unfinished = 1;
    discard();
    return data;
  }

  return { sample, discard, finish };
}
