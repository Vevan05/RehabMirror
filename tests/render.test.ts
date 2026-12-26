import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Home from "../src/app/page";
import Login from "../src/app/login/page";
import Signup from "../src/app/signup/page";
import Tracker from "../src/app/tracker/page";
import SquatMetrics from "../src/components/SquatMetrics";
import SessionControls from "../src/components/SessionControls";
import SessionSummary from "../src/components/SessionSummary";
import { ParticipantAccount, SaveSession } from "../src/components/ParticipantAccount";
import type { AccountControls } from "../src/hooks/useAccount";
import { createWorkout } from "../src/lib/sessions/workout";
import { createSquatSession } from "../src/lib/sessions/squatSession";

it("offers saving only when configured and shows the destination account before saving", () => {
  const controls: AccountControls = {
    account: { configured: false, user: null }, open: true, message: "",
    change() {}, expire() {}, show() {}, hide() {},
  };
  const result = { exerciseId: "bodyweight-squat", startedAt: "", endedAt: "", activeMs: 25000,
    reps: 5, interruptions: 0, averageConfidence: 0.94, averageRepMs: 5000 } as const;
  const header = () => renderToStaticMarkup(createElement(ParticipantAccount, { controls }));
  const save = () => renderToStaticMarkup(createElement(SaveSession, { result, controls }));
  expect(header()).toContain("Guest mode");
  expect(save()).toBe("");
  controls.account = { configured: true, user: null };
  expect(header()).toContain("Send sign-in email");
  expect(save()).toContain("Sign in to save this session");
  controls.account.user = { id: "a", email: "a@example.test" };
  expect(header()).toContain("Session history");
  expect(save()).toContain("Save to a@example.test");
  expect(save()).toContain("Save session");
  const workout = renderToStaticMarkup(createElement(SaveSession, { sets: [result], controls }));
  expect(workout).toContain("Save workout");
  expect(workout).toContain("one private workout with set details");
  expect(workout).not.toContain("share result");
});

it("offers signup, login and guest access without starting the camera on the landing page", () => {
  const html = renderToStaticMarkup(createElement(Home));
  for (const href of ["/login", "/signup", "/tracker", "#how"]) expect(html).toContain(`href="${href}"`);
  for (const label of ["Webcam exercise tracker", "you move", "bodyweight squats", "Show tracking guide",
    "Art by Clker-Free-Vector-Images", "/artwork/runner", "Silhouette of a runner in full stride", "Sample session",
    "Rep breakdown", "Reps 7 and 8 were faster", 'href="#sample"']) expect(html).toContain(label);
  expect(html).not.toContain("/artwork/squat");
  expect(html).not.toContain("<video");
});

it.each([
  [Login, "Sign in", "Send sign-in email"],
  [Signup, "Sign up", "Send sign-up email"],
] as const)("renders the correct account form for %s", (page, label, action) => {
  const html = renderToStaticMarkup(createElement(page));
  expect(html).toContain(label);
  expect(html).toContain(action);
  expect(html).toContain("/artwork/squat");
  expect(html).toContain('type="email"');
  expect(html).toContain('href="/tracker"');
  expect(html).not.toContain("<video");
});

it("renders setup separately from the session before browser APIs are available", () => {
  const html = renderToStaticMarkup(createElement(Tracker));
  for (const label of ["Bodyweight squat", "Camera off", "Start camera", "Pose overlay",
    "Camera setup", "Pose tracking", "Hip", "Knee", "Ankle"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("/squat.svg");
  expect(html).not.toContain("autoplay");
  expect(html).not.toContain("Reset set");
});

it("displays active time and requires confirmation before resetting", () => {
  const view = { ...createSquatSession(0).snapshot(0), phase: "lowered", status: "active",
    started: true, activeMs: 125000, angle: 91.6, reps: 3 } as const;
  const html = renderToStaticMarkup(createElement(SquatMetrics, { view, pause() {}, reset() {} }));
  for (const label of ["92°", "Lowered", "02:05", "<dd>3</dd>", "Reset this session?", "Cancel"]) {
    expect(html).toContain(label);
  }
});

it("renders the aggregate result without a camera or invalid averages", () => {
  const html = renderToStaticMarkup(createElement(SessionSummary, {
    result: { exerciseId: "bodyweight-squat", startedAt: "", endedAt: "", activeMs: 25000,
      reps: 0, interruptions: 3, averageConfidence: 0.824, averageRepMs: null },
    again() {},
  }));
  for (const label of ["00:25", "No complete reps", "82%", "Exercise again", "Tracking interruptions"]) {
    expect(html).toContain(label);
  }
  expect(html).not.toMatch(/NaN|Infinity|<video/);
});

it.each([
  ["setup", false, "Start session", "Stop camera"],
  ["readying", false, "Cancel", "Stop camera"],
  ["active", true, "Pause", "Finish session"],
  ["paused", true, "Resume", "Finish session"],
  ["readying", true, "Cancel", "Finish session"],
] as const)("offers the correct controls for %s with started=%s", (status, started, primary, secondary) => {
  const view = { ...createWorkout(() => createSquatSession(0), null).snapshot(0), status, started };
  const html = renderToStaticMarkup(createElement(SessionControls, {
    camera: "live", view, start() {}, stop() {}, arm() {}, pause() {},
    overlay: true, mirror: true, toggleOverlay() {}, toggleMirror() {},
  }));
  expect(html).toContain(primary + "</button>");
  expect(html).toContain(secondary + "</button>");
});
