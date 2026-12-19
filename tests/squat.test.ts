import { describe, expect, it } from "vitest";
import { createSquatCounter, type SquatStats } from "../src/lib/exercises/squat";
import { measureLeg } from "../src/lib/pose/geometry";
import { assessPose, type PoseFrame, type Side } from "../src/lib/pose/tracking";

// Equal length thigh and shin. The ankle stays fixed as the knee moves forward.
function frame(degrees: number, timestamp = 0, side: Side = "left", width = 1280): PoseFrame {
  const height = 720;
  const half = degrees * Math.PI / 360;
  const rise = 0.25 * Math.sin(half);
  const forward = 0.25 * Math.cos(half) * height / width;
  const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  const hip = side === "left" ? 23 : 24;
  points[hip] = { x: 0.5, y: 0.85 - 2 * rise, visibility: 1 };
  points[hip + 2] = { x: 0.5 + forward, y: 0.85 - rise, visibility: 1 };
  points[hip + 4] = { x: 0.5, y: 0.85, visibility: 1 };
  return { timestamp, width, height, points, pose: assessPose(points) };
}

function trial(step = 50) {
  let time = 0;
  const counter = createSquatCounter();
  const sample = (degrees: number, side: Side = "left") => {
    time += step;
    return frame(degrees, time, side);
  };
  const hold = (degrees: number, ms = 700, side: Side = "left") => {
    let stats: SquatStats;
    for (let elapsed = 0; elapsed < ms; elapsed += step) {
      stats = counter.update(sample(degrees, side))!;
    }
    return stats!;
  };
  return { hold, sample, update: counter.update };
}

describe("knee geometry", () => {
  it.each([480, 720, 1280])("corrects the aspect ratio at width %i", width => {
    for (const angle of [90, 120, 175, 180]) {
      expect(measureLeg(frame(angle, 0, "right", width))?.angle).toBeCloseTo(angle);
    }
  });

  it("rejects overlapping points and unreliable tracking", () => {
    const pose = frame(90);
    pose.points[23] = pose.points[25];
    expect(measureLeg(pose)).toBeNull();
    expect(measureLeg({ ...frame(90), pose: assessPose([]) })).toBeNull();
  });
});

describe("squat counter", () => {
  it.each([16, 33, 66, 125])("counts two continuous cycles with %i ms between samples", step => {
    const { hold, sample, update } = trial(step);
    expect(hold(175).phase).toBe("standing");
    for (let rep = 1; rep <= 2; rep++) {
      const phases = new Set<string>();
      for (let t = 0; t < 2400; t += step) {
        const angle = 132.5 + 42.5 * Math.cos(2 * Math.PI * t / 2400);
        phases.add(update(sample(angle))!.phase);
      }
      expect([...phases]).toEqual(["standing", "descending", "lowered", "ascending"]);
      expect(hold(175)).toMatchObject({ phase: "standing", reps: rep });
    }
  });

  it("smooths a brief change without depending on the sampling frequency", () => {
    const a = trial(50);
    const b = trial(100);
    a.hold(175);
    b.hold(175);
    const smoothed = a.hold(120, 100).angle!;
    expect(smoothed).toBeGreaterThan(120);
    expect(smoothed).toBeLessThan(175);
    expect(b.hold(120, 100).angle).toBeCloseTo(smoothed);
  });

  it("ignores a crouched start, unstable standing, partial dips and single-frame noise", () => {
    const { hold } = trial();
    expect(hold(90, 3000)).toMatchObject({ phase: "waiting", reps: 0, seconds: 0 });
    hold(175, 200);
    hold(90);
    expect(hold(175).reps).toBe(0);
    hold(120);
    hold(175);
    hold(80, 50);
    expect(hold(175, 4000)).toMatchObject({ reps: 0, phase: "standing" });
  });

  it("rejects knee bending while the hip stays at standing height", () => {
    const { hold, sample, update } = trial();
    hold(175);
    for (let i = 0; i < 20; i++) {
      const step = sample(90);
      for (const index of step.pose.indices) step.points[index].y -= 0.145;
      update(step);
    }
    expect(hold(175).reps).toBe(0);
  });

  it("keeps a paused squat through a reversal and requires an upright return", () => {
    const { hold } = trial();
    hold(175);
    expect(hold(90, 3000)).toMatchObject({ phase: "lowered", reps: 0 });
    expect(hold(130).phase).toBe("ascending");
    hold(90);
    expect(hold(150).reps).toBe(0);
    expect(hold(175, 5000).reps).toBe(1);
  });

  it.each(["missing", "partial", "side switch", "gap", "invalid geometry"])(
    "discards the current cycle on %s and preserves completed reps", failure => {
      const { hold, update, sample } = trial();
      hold(175);
      hold(90);
      hold(175);
      hold(90);
      const side = failure === "side switch" ? "right" : "left";
      if (failure === "gap") for (let i = 0; i < 12; i++) sample(90);
      const interruption = sample(90, side);
      if (failure === "missing") interruption.points = [];
      if (failure === "partial") interruption.points[27].visibility = 0.1;
      if (failure === "invalid geometry") interruption.points[25] = interruption.points[27];
      interruption.pose = assessPose(interruption.points);
      expect(update(interruption)).toMatchObject({ phase: "waiting", reps: 1 });
      expect(hold(175, 700, side).reps).toBe(1);
      hold(90, 700, side);
      expect(hold(175, 700, side).reps).toBe(2);
    },
  );

  it("times from confirmed standing, includes pauses and ignores stale results after reset", () => {
    const { hold, update, sample } = trial();
    expect(hold(175, 300).seconds).toBe(0);
    expect(hold(175, 1000).seconds).toBe(1);
    const lost = sample(90);
    lost.pose = assessPose([]);
    expect(update(lost)?.seconds).toBe(1);
    expect(hold(90, 1000).seconds).toBe(2);
    const old = sample(175);
    const fresh = createSquatCounter(old.timestamp + 1);
    expect(fresh.update(old)).toBeNull();
    const next = sample(90);
    expect(fresh.update(next)).toMatchObject({ phase: "waiting", reps: 0, seconds: 0 });
    expect(fresh.update(next)).toBeNull();
  });
});
