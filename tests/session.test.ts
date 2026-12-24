import { fromSessionRow, toSessionRow } from "../src/lib/sessions/storage";
import { scoreSet } from "../src/lib/analysis/score";
import { describe, expect, it } from "vitest";
import { framingCue } from "../src/lib/pose/framing";
import { assessPose, type PoseFrame } from "../src/lib/pose/tracking";
import { createSquatSession } from "../src/lib/sessions/squatSession";
import { formatTime } from "../src/lib/sessions/result";
import { frame } from "./poseFixture";

function missing(time: number): PoseFrame {
  return { ...frame(175, time), points: [], pose: assessPose([]) };
}

function trial() {
  const session = createSquatSession(0);
  let now = 0;
  const view = () => session.snapshot(now);
  function feed(make: (time: number) => PoseFrame, duration = 50) {
    for (let i = 0; i < duration; i += 50) {
      now += 50;
      session.observe(make(now));
    }
    return view();
  }
  const hold = (angle: number, ms = 700) => feed(time => frame(angle, time), ms);
  return {
    session, hold, feed, view,
    arm: () => session.arm(now),
    pause: () => session.pause(now),
    finish: () => { session.finish(now); return view().result; },
  };
}

describe("camera readiness", () => {
  it("distinguishes absent, cropped and obscured poses", () => {
    expect(framingCue(missing(0))).toMatch(/Step into view/);
    const pose = frame(175);
    pose.points[0].y = 0.01;
    expect(framingCue(pose)).toMatch(/Step back/);
    pose.points[7] = { x: 0.55, y: 0.1, visibility: 0.9 };
    expect(framingCue(pose)).toBeNull();
    pose.points[27].y = 0.99;
    expect(framingCue(pose)).toMatch(/Step back/);
    pose.points[27].y = 0.85;
    pose.points[25].visibility = 0.1;
    pose.pose = assessPose(pose.points);
    expect(framingCue(pose)).toMatch(/hip, knee and ankle/);
  });

  it("does not count preview squats or start time until fully framed and standing", () => {
    const s = trial();
    s.hold(175);
    s.hold(90);
    expect(s.hold(175)).toMatchObject({ status: "setup", activeMs: 0, reps: 0, averageConfidence: null });
    s.arm();
    s.feed(time => {
      const pose = frame(175, time);
      pose.points[0].y = -1;
      return pose;
    }, 1000);
    expect(s.view()).toMatchObject({ status: "readying", started: false });
    s.hold(90);
    expect(s.hold(175, 100).started).toBe(false);
    expect(s.hold(175)).toMatchObject({ status: "active", interruptions: 0, reps: 0 });
  });

  it("cancels readiness without creating a result", () => {
    const s = trial();
    s.arm();
    s.feed(missing);
    s.pause();
    expect(s.view().status).toBe("setup");
    expect(s.finish()).toBeNull();
  });
});

describe("squat sessions", () => {
  it("excludes preview, pauses and resume preparation from active time", () => {
    const s = trial();
    s.arm();
    expect(s.hold(175, 300)).toMatchObject({ status: "active", activeMs: 0 });
    s.hold(90);
    expect(s.hold(175).reps).toBe(1);
    s.pause();
    s.pause();
    s.feed(missing, 5000);
    s.hold(90);
    expect(s.hold(175)).toMatchObject({ status: "paused", activeMs: 1400, reps: 1, interruptions: 0 });
    s.arm();
    s.hold(175, 300);
    s.hold(90);
    s.hold(175);
    const result = s.finish();
    expect(result?.measurements?.repetitions).toHaveLength(2);
    expect(result).toMatchObject({
      exerciseId: "bodyweight-squat", startedAt: new Date(300).toISOString(),
      endedAt: new Date(9800).toISOString(), activeMs: 2800, reps: 2, interruptions: 0,
      averageRepMs: 1400, averageConfidence: 1,
    });
  });

  it("discards an unfinished cycle and late frames across a pause", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.hold(90);
    s.pause();
    s.arm();
    s.session.observe(frame(175, 1350));
    s.hold(175, 200);
    expect(s.view().status).toBe("readying");
    expect(s.hold(175)).toMatchObject({ status: "active", reps: 0 });
    s.hold(90);
    expect(s.hold(175).reps).toBe(1);
  });

  it("counts an outage once until standing is re-established and includes missing frames in confidence", () => {
    const s = trial();
    s.arm();
    s.hold(175, 300);
    expect(s.feed(missing, 150)).toMatchObject({ interruptions: 1, averageConfidence: 0.25 });
    s.hold(90);
    s.feed(missing);
    expect(s.hold(175)).toMatchObject({ interruptions: 1, reps: 0 });
    s.feed(missing, 500);
    expect(s.finish()).toMatchObject({ interruptions: 2, activeMs: 2100, averageRepMs: null });
  });

  it("handles side changes and frame gaps as separate interruptions", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.feed(t => frame(175, t, "right"), 600);
    expect(s.view().interruptions).toBe(1);
    s.session.observe(frame(175, 2000, "right"));
    expect(s.session.snapshot(2000)).toMatchObject({ interruptions: 2, phase: "waiting" });
  });

  it("keeps a frozen zero-rep result after finishing while paused", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.pause();
    s.feed(missing, 2000);
    const result = s.finish();
    expect(result).toMatchObject({ activeMs: 400, reps: 0, averageRepMs: null });
    s.arm();
    s.hold(90);
    s.hold(175);
    expect(s.finish()).toEqual(result);
    expect(s.view().status).toBe("finished");
    expect(trial().view()).toMatchObject({ result: null, activeMs: 0, reps: 0, status: "setup" });
  });

  it("formats active time from milliseconds without wrapping after an hour", () => {
    expect(formatTime(0)).toBe("00:00");
    expect(formatTime(3_601_500)).toBe("60:01");
  });
});

describe("rep measurements", () => {
  it("keeps reps across pauses and excludes rests and interrupted attempts", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.hold(90);
    s.hold(175, 5000);
    s.hold(120, 500);
    s.feed(missing, 500);
    s.hold(175);
    s.hold(90);
    s.pause();
    s.hold(175, 5000);
    s.arm();
    s.hold(175);
    s.hold(90);
    s.hold(175);
    const result = s.finish()!;
    const data = result.measurements!;
    expect(result).toMatchObject({ reps: 2, interruptions: 1 });
    expect(data).toMatchObject({ shallow: 0, brief: 0, lowHipTravel: 0, unfinished: 0 });
    expect(data.repetitions).toHaveLength(2);
    const [a, b] = data.repetitions;
    expect(a).toEqual(b);
    expect(a).toMatchObject({ minAngle: 90, maxAngle: 175, hipDropPct: 29, visibilityPct: 100 });
    expect(a.downMs + a.bottomMs + a.upMs).toBeLessThan(1400);
    expect(a.bottomMs).toBeGreaterThan(0);
  });

  it("separates short holds, missing hip travel, depth and finishing mid-rep from minor bends", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.hold(150);
    s.hold(175);
    s.hold(90, 50);
    s.hold(175);
    s.hold(125);
    s.hold(175);
    s.feed(time => {
      const pose = frame(90, time);
      for (const i of pose.pose.indices) pose.points[i].y -= 0.145;
      return pose;
    }, 700);
    s.hold(175);
    s.hold(130, 500);
    s.hold(90, 100);
    s.hold(175);
    s.hold(90);
    expect(s.finish()).toMatchObject({
      reps: 0,
      measurements: { shallow: 1, lowHipTravel: 1, brief: 1, unfinished: 1, repetitions: [] },
    });
  });

  it("records one rep when the movement reverses before reaching standing", () => {
    const s = trial();
    s.arm();
    s.hold(175);
    s.hold(90);
    s.hold(130);
    s.hold(85);
    s.hold(175);
    const rep = s.finish()!.measurements!.repetitions;
    expect(rep).toHaveLength(1);
    expect(rep[0].minAngle).toBe(85);
    expect(rep[0].bottomMs).toBeGreaterThan(850);
    expect(rep[0].upMs).toBeGreaterThan(750);
  });
});


it.each([16, 33, 66, 125])("preserves eight measured reps and their score after storage at %i ms per frame", step => {
  const session = createSquatSession(0);
  session.arm(0);
  let now = 0;
  const feed = (angle: number) => session.observe(frame(angle, now += step));
  for (let t = 0; t < 600; t += step) feed(175);
  for (let i = 0; i < 8; i++) {
    const ms = i < 6 ? 3200 : 1800;
    for (let t = 0; t < ms; t += step) feed(132.5 + 42.5 * Math.cos(2 * Math.PI * t / ms));
    for (let t = 0; t < 700; t += step) feed(175);
  }
  session.finish(now);
  const result = session.snapshot(now).result!;
  expect(result.reps).toBe(8);
  expect(result.measurements?.repetitions).toHaveLength(8);
  const row = toSessionRow(result);
  expect(row).not.toBeNull();
  const reopened = fromSessionRow({ ...row!, id: "saved" });
  expect(reopened.measurements).toEqual(result.measurements);
  const score = scoreSet(reopened.measurements!)!;
  expect(score.flags.map(f => f.tempo)).toEqual(["", "", "", "", "", "", "Faster", "Faster"]);
});
