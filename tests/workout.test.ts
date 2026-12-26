import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WorkoutSetup, WorkoutTimer, WorkoutProgress } from "../src/components/Workout";
import SessionControls from "../src/components/SessionControls";
import { HistoryItem } from "../src/components/ParticipantAccount";
import WorkoutSummary from "../src/components/WorkoutSummary";
import { reviewWorkout } from "../src/lib/analysis/workout";
import { createSquatSession } from "../src/lib/sessions/squatSession";
import { toWorkoutRows } from "../src/lib/sessions/storage";
import { createWorkout, preset, validPlan, type WorkoutPlan } from "../src/lib/sessions/workout";
import { frame } from "./poseFixture";

const quick = { sets: 2, reps: 1, restSeconds: 5 };

function trial(plan: WorkoutPlan | null = quick) {
  const workout = createWorkout(() => createSquatSession(0), plan);
  let time = 0;
  const view = () => workout.snapshot(time);
  function hold(angle: number, duration = 700) {
    for (let i = 0; i < duration; i += 50) {
      time += 50;
      workout.observe(frame(angle, time));
    }
    return view();
  }
  function rep() {
    hold(90);
    return hold(175);
  }
  return { hold, rep, view, reset: workout.resetSet,
    start: () => workout.arm(time), pause: () => workout.pause(time),
    skip: () => workout.skipRest(time), finish: () => workout.finish(time) };
}

describe("planned workouts", () => {
  it("accepts only whole targets and bounded rest durations", () => {
    expect(validPlan(preset)).toBe(true);
    expect(validPlan({ sets: 10, reps: 100, restSeconds: 300 })).toBe(true);
    for (const invalid of [{ sets: 0 }, { sets: 11 }, { reps: 101 }, { reps: 2.2 },
      { restSeconds: NaN }, { restSeconds: -1 }, { restSeconds: 301 }]) {
      const plan = { ...preset, ...invalid };
      expect(validPlan(plan)).toBe(false);
      expect(() => trial(plan)).toThrow(RangeError);
    }
  });

  it("waits for countdown and standing, then rests and stops automatically at the last target", () => {
    const t = trial();
    t.start();
    expect(t.rep()).toMatchObject({ interval: "countdown", reps: 0, activeMs: 0 });
    expect(t.hold(90, 2000)).toMatchObject({ status: "readying", started: false });
    t.hold(175);
    expect(t.rep()).toMatchObject({ interval: "rest", reps: 0, activeMs: 0, done: false });
    const first = t.view().sets[0];
    expect(first.reps).toBe(1);
    expect(t.rep().sets).toEqual([first]);
    expect(t.hold(175, 4000)).toMatchObject({ interval: "countdown", started: false });
    expect(t.hold(175, 3000)).toMatchObject({ status: "active", reps: 0 });
    expect(t.rep().done).toBe(true);
    t.finish();
    t.finish();
    t.rep();
    expect(t.view().sets.map(set => set.reps)).toEqual([1, 1]);
    const [a, b] = t.view().sets;
    expect(Date.parse(b.startedAt) - Date.parse(a.endedAt)).toBeGreaterThanOrEqual(8000);
    expect(toWorkoutRows(t.view().sets)).toHaveLength(2);
    expect(reviewWorkout(t.view().sets, quick)).toMatchObject({
      activeMs: a.activeMs + b.activeMs, reps: 2, completed: 2,
    });
  });

  it("freezes countdowns and rests on pause, including while the tab is hidden", () => {
    const t = trial();
    t.start();
    t.hold(175, 1000);
    t.pause();
    expect(t.hold(175, 7000)).toMatchObject({ intervalPaused: true, seconds: 2 });
    t.start();
    t.hold(175, 2500);
    const rest = t.rep();
    t.pause();
    t.skip();
    expect(t.hold(175, 9000)).toMatchObject({ interval: "rest", seconds: rest.seconds });
    t.start();
    t.skip();
    expect(t.view()).toMatchObject({ interval: "countdown", seconds: 3 });
    t.hold(175, 3500);
    t.pause();
    expect(t.rep()).toMatchObject({ status: "paused", reps: 0 });
    t.start();
    t.hold(175);
    expect(t.rep().done).toBe(true);
  });

  it("skips zero rests and preserves completed sets through reset and an early stop", () => {
    const t = trial({ ...quick, restSeconds: 0, reps: 2 });
    t.start();
    t.hold(175, 3500);
    t.rep();
    expect(t.rep().interval).toBe("countdown");
    t.hold(175, 3500);
    t.rep();
    t.pause();
    t.reset();
    expect(t.view()).toMatchObject({ reps: 0, status: "setup" });
    t.start();
    t.hold(175, 3500);
    t.rep();
    t.finish();
    expect(t.view().sets.map(set => set.reps)).toEqual([2, 1]);
    expect(t.view().sets[1].measurements?.repetitions).toHaveLength(1);
  });

  it("retains only recorded sets on camera close during rest or preparation", () => {
    const t = trial();
    t.start();
    t.hold(175, 3500);
    t.rep();
    t.finish();
    expect(t.view()).toMatchObject({ done: true, interval: null, sets: [{ reps: 1 }] });
    const empty = trial();
    empty.start();
    empty.finish();
    expect(empty.view().sets).toHaveLength(0);
  });

  it("keeps free and assigned sets open until explicitly finished", () => {
    const t = trial(null);
    t.start();
    t.hold(175);
    t.rep();
    expect(t.rep()).toMatchObject({ interval: null, done: false, reps: 2, sets: [] });
    t.finish();
    expect(t.view().result?.reps).toBe(2);
  });

  it("compares first and last time per rep and reports the strongest scored set", () => {
    const t = trial({ sets: 1, reps: 3, restSeconds: 30 });
    t.start();
    t.hold(175, 3500);
    t.rep();
    t.rep();
    const first = t.rep().sets[0];
    const last = { ...first, averageRepMs: first.averageRepMs! * 1.28,
      measurements: { ...first.measurements!, shallow: 2 } };
    const summary = reviewWorkout([first, last], preset);
    expect(summary.notes.join(" ")).toMatch(/28% longer.*Set 1 was your most consistent.*2 missed attempts/);
    expect(reviewWorkout([first, first], preset).notes.join(" ")).not.toContain("most consistent");
  });

  it("switches controls from start to pause, resume and finish across rest", () => {
    const t = trial();
    const controls = () => renderToStaticMarkup(createElement(SessionControls, {
      camera: "live", view: t.view(), start() {}, stop() {}, arm() {}, pause() {},
      overlay: true, mirror: true, toggleOverlay() {}, toggleMirror() {},
    }));
    expect(controls()).toContain("Start workout");
    t.start();
    expect(controls()).toContain("Pause");
    t.hold(175, 3500);
    t.rep();
    expect(controls()).toContain("Finish workout");
    t.pause();
    expect(controls()).toContain("Resume");
    expect(controls()).not.toContain("Stop camera");
  });

  it("renders setup, progress, rest, and a short workout without claiming a rating", () => {
    const setup = renderToStaticMarkup(createElement(WorkoutSetup, {
      plan: quick, planned: true, change() {}, toggle() {},
    }));
    for (const label of ["Plan workout", "Sets", "Reps per set", "Rest (sec)"]) expect(setup).toContain(label);
    const t = trial();
    t.start();
    const view = t.hold(175, 3500);
    expect(renderToStaticMarkup(createElement(WorkoutProgress, { view }))).toContain("Set 1 of 2");
    expect(renderToStaticMarkup(createElement(WorkoutTimer, { view: t.rep(), skip() {} }))).toContain("Skip rest");
    t.finish();
    const html = renderToStaticMarkup(createElement(WorkoutSummary, {
      sets: t.view().sets, plan: quick, again() {},
    }));
    for (const label of ["Workout summary", "Ended early", "Set comparison", "Set 1 details", "Rep breakdown"]) {
      expect(html).toContain(label);
    }
    expect(html).not.toMatch(/NaN|Infinity|<video|most consistent/);
  });
});

it("opens three saved sets inside one workout and keeps a standalone session independent", () => {
  const t = trial({ sets: 3, reps: 3, restSeconds: 0 });
  t.start();
  for (let i = 0; i < 3; i++) {
    t.hold(175, 3500);
    t.rep();
    t.rep();
    t.rep();
  }
  const sets = t.view().sets.map((set, index) => ({ ...set, id: String(index) }));
  const entry = { id: sets[0].id, sets, startedAt: sets[0].startedAt, reps: 9, activeMs: 15000 };
  const html = renderToStaticMarkup(createElement(HistoryItem, { entry }));
  expect(html.match(/class="saved-session"/g)).toHaveLength(1);
  for (const label of ["Squat workout", "3 sets", "9 reps", "00:15", "Set comparison",
    "Set 1 details", "Set 2 details", "Set 3 details", "Rep breakdown"]) expect(html).toContain(label);
  const single = renderToStaticMarkup(createElement(HistoryItem, { entry: sets[0] }));
  expect(single).toContain("Bodyweight squat");
  expect(single).not.toContain("Set comparison");
  expect(single).toContain("Rep breakdown");
});
