import { strict as assert } from "node:assert";
import { chromium } from "playwright";

const url = process.env.APP_URL || "http://localhost:3000";
const browser = await chromium.launch({
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader"],
});

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  // Exercise the account UI without emailing a real address or writing to a live project.
  const user = { id: "participant", email: "participant@example.test" };
  let signedIn = false;
  let expectedMode = "signup";
  const history = [];
  await page.route("**/api/account", route => {
    const request = route.request();
    if (request.method() === "POST") {
      const { email, code, mode } = request.postDataJSON();
      assert.equal(mode, expectedMode);
      assert.equal(email, user.email);
      if (!code) return route.fulfill({ json: { sent: true } });
      assert.equal(code, "123456");
      signedIn = true;
    }
    if (request.method() === "DELETE") signedIn = false;
    return route.fulfill({ json: { configured: true, user: signedIn ? user : null } });
  });
  await page.route("**/api/sessions*", route => {
    assert(signedIn);
    if (route.request().method() === "POST") {
      const submitted = route.request().postDataJSON();
      const id = "test-set-" + history.length;
      const sets = submitted.sets;
      history.push(sets ? {
        id, sets, startedAt: sets[0].startedAt,
        reps: sets.reduce((sum, set) => sum + set.reps, 0),
        activeMs: sets.reduce((sum, set) => sum + set.activeMs, 0),
      } : { ...submitted, id });
      return route.fulfill({ json: { saved: true } });
    }
    return route.fulfill({ json: { sessions: history, more: false } });
  });
  const landing = await page.goto(url);
  assert.equal(landing.status(), 200);
  assert.match(landing.headers()["permissions-policy"], /camera=\(self\)/);
  assert.equal(landing.headers()["x-content-type-options"], "nosniff");
  const button = name => page.getByRole("button", { name, exact: true });
  const link = name => page.getByRole("link", { name, exact: true });
  async function verifyEmail(action) {
    await page.getByLabel("Email address").fill(user.email);
    await button(action).click();
    await page.getByLabel("Email code").fill("123456");
    await button("Verify and sign in").click();
  }
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await page.locator("video").count(), 0);
  }
  await link("Privacy").focus();
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Privacy and data" }).waitFor();
  await link("Back to home").click();
  await button("Tracking guide").click();
  await page.locator('.tracker-preview img[src="/squat.svg"]').waitFor();
  await button("Tracking guide").click();
  await page.getByRole("img", { name: "Silhouette of a runner in full stride" }).waitFor();
  await page.locator("#sample").getByText("Rep breakdown", { exact: true }).click();
  await page.locator("#sample").getByText("Rep 8", { exact: true }).waitFor();
  await link("Sign in").click();
  await page.waitForURL("**/login");
  await button("Send sign-in email").waitFor();
  await link("Sign up").click();
  await page.waitForURL("**/signup");
  await verifyEmail("Send sign-up email");
  await page.waitForURL("**/tracker");
  await button("History").click();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  expectedMode = "login";
  await link("RehabMirror").click();
  await link("Sign in").click();
  await verifyEmail("Send sign-in email");
  await page.waitForURL("**/tracker");
  await button("History").click();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  await link("RehabMirror").click();
  await link("Try as guest").click();
  await page.waitForURL("**/tracker");
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert(await button("Start camera").isVisible());
  }
  await button("Setup help").click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await button("Expand view").click();
  await button("Exit expanded view").waitFor();
  await page.keyboard.press("Escape");
  await button("Expand view").waitFor();

  // Exercise real model startup on Chromium's synthetic camera (no person).
  await button("Start camera").click();
  await page.getByText("No pose detected").waitFor();
  const track = await page.locator("video").evaluateHandle(video => video.srcObject.getVideoTracks()[0]);
  await button("Stop camera").click();
  await button("Start camera").waitFor();
  assert.equal(await track.evaluate(track => track.readyState), "ended");

  // Isolate the overlay from model accuracy while retaining real frames and worker transfer.
  await page.context().route("**/mediapipe/vision_bundle.mjs", route => route.fulfill({
    contentType: "text/javascript",
    body: `
      export const FilesetResolver = { forVisionTasks() {} };
      export const PoseLandmarker = { createFromOptions() {
        let bent = false;
        const control = new BroadcastChannel("test-squat");
        control.onmessage = event => { bent = event.data; };
        return { detectForVideo(frame) {
          if (!(frame instanceof ImageBitmap)) throw Error("Missing frame");
          const points = Array.from({ length: 33 }, () => ({x: 0, y: 0, visibility: 0}));
          points[0] = {x: 0.4, y: 0.12, visibility: 1};
          const reach = bent ? 0.2 : 0;
          points[23] = {x: 0.4, y: bent ? 0.55 : 0.35, visibility: 1};
          points[25] = {x: 0.4 + reach * frame.height / frame.width, y: bent ? 0.75 : 0.60, visibility: 1};
          points[27] = {x: 0.4, y: bent ? 0.95 : 0.85, visibility: 1};
          return { landmarks: [points] };
        }};
      }};
    `,
  }));
  await button("Start camera").click();
  await page.getByText("Tracking left leg").waitFor();
  const metrics = page.getByRole("region", { name: "Squat set" });
  const bend = value => page.evaluate(bent => {
    const channel = new BroadcastChannel("test-squat");
    channel.postMessage(bent);
    channel.close();
  }, value);
  assert(await metrics.count() === 0);
  await button("Start session").click();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  await metrics.getByText("180°", { exact: true }).waitFor();
  assert(await page.locator("canvas").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    return ctx.getImageData(canvas.width * 0.4, canvas.height * 0.60, 1, 1).data[3] > 0;
  }));
  await bend(true);
  await metrics.getByText("Lowered", { exact: true }).waitFor();
  await bend(false);
  await metrics.getByText("1", { exact: true }).waitFor();
  await button("Pause").click();
  await button("Resume").waitFor();
  const clock = metrics.locator("dd").nth(1);
  const pausedAt = await clock.innerText();
  await bend(true);
  await metrics.getByText("90°", { exact: true }).waitFor();
  await bend(false);
  await metrics.getByText("180°", { exact: true }).waitFor();
  assert.equal(await clock.innerText(), pausedAt);
  await button("Resume").click();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  await button("Reset set").click();
  await button("Cancel").click();
  await metrics.getByText("1", { exact: true }).waitFor();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  await page.getByRole("switch").click();
  assert(await page.locator("canvas").isHidden());
  await button("Mirror video").click();
  assert(await page.evaluate(() => ["video", "canvas"].every(tag =>
    getComputedStyle(document.querySelector(tag)).transform === "none")));
  await button("Resume").click();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  for (const count of ["2", "3"]) {
    await bend(true);
    await metrics.getByText("Lowered", { exact: true }).waitFor();
    await bend(false);
    await metrics.getByText(count, { exact: true }).waitFor();
  }
  const activeTrack = await page.locator("video").evaluateHandle(video => video.srcObject.getVideoTracks()[0]);
  await button("Finish session").click();
  await page.getByRole("heading", { name: "Session summary" }).waitFor();
  assert.equal(await activeTrack.evaluate(track => track.readyState), "ended");
  assert.equal(await page.locator(".totals dd").first().innerText(), "3");
  await page.getByText("Session consistency", { exact: true }).waitFor();
  await page.getByText("Rep breakdown", { exact: true }).click();
  await page.getByText("Rep 3", { exact: true }).click();
  await page.getByText("Hip drop", { exact: true }).last().waitFor();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  let warned = false;
  page.once("dialog", async dialog => {
    warned = dialog.type() === "confirm" && dialog.message().includes("unsaved results");
    await dialog.dismiss();
  });
  await button("Exercise again").click();
  assert(warned);
  await button("Sign in to save this session").click();
  await verifyEmail("Send sign-in email");
  await button("Save session").waitFor();
  assert.equal(history.length, 0);
  await button("Save session").click();
  await button("Saved · View history").click();
  await page.locator(".saved-session > summary").click();
  await page.locator(".saved-session").getByText("Average confidence").waitFor();
  assert.equal(history.length, 1);
  assert.equal(history[0].reps, 3);
  assert.equal(history[0].measurements.repetitions.length, 3);
  await page.locator(".saved-session").getByText("Session consistency").waitFor();
  await button("Close account").click();
  await button("Exercise again").click();
  await page.reload();
  await button("History").click();
  await page.locator(".saved-session > summary").waitFor();
  await button("Close account").click();

  // Start a planned workout, skip rest and verify automatic finish and explicit saving.
  await button("Plan workout").click();
  await page.getByLabel("Sets", { exact: true }).fill("2");
  await page.getByLabel("Reps per set").fill("1");
  await page.getByLabel("Rest (sec)").fill("60");
  await button("Start camera").click();
  await button("Start workout").click();
  const workoutTrack = await page.locator("video").evaluateHandle(video => video.srcObject.getVideoTracks()[0]);
  for (let i = 0; i < 2; i++) {
    await metrics.getByText("Standing", { exact: true }).waitFor();
    await bend(true);
    await metrics.getByText("Lowered", { exact: true }).waitFor();
    await bend(false);
    if (i === 0) await button("Skip rest").click();
  }
  await page.getByRole("heading", { name: "Workout summary" }).waitFor();
  await page.getByText(/Goal reached/).waitFor();
  assert.equal(await workoutTrack.evaluate(track => track.readyState), "ended");
  assert.equal(history.length, 1);
  await button("Save workout").click();
  await button("Saved · View history").waitFor();
  assert.equal(history.length, 2);
  assert.deepEqual(history[1].sets.map(entry => entry.reps), [1, 1]);
  await button("Saved · View history").click();
  const workout = page.locator(".saved-session").filter({ hasText: "Squat workout" });
  await workout.locator(":scope > summary").click();
  assert.equal(await page.locator(".saved-session").count(), 2);
  await workout.getByText("Set comparison").waitFor();
  await workout.getByText("Set 2 details").click();
  await workout.getByText("Average confidence").last().waitFor();
  const downloaded = page.waitForEvent("download");
  await workout.getByRole("button", { name: "Download results" }).click();
  const file = await downloaded;
  assert.match(file.suggestedFilename(), /^RehabMirror-workout-.*\.json$/);
  await file.delete();
  await button("Close account").click();
  await button("Exercise again").click();
  await button("Free set").click();

  // Exercise both roles with isolated responses. No real accounts or results are modified.
  const participant = user.id;
  const reviewer = "00000000-0000-0000-0000-000000000002";
  const pair = { id: "pair", participant: "Sky", reviewer: "Robin", assignments: [] };
  let connected = false;
  const dashboard = new URL("/dashboard", url).href;
  await page.route("**/api/assignments*", route => {
    const request = route.request();
    const json = value => route.fulfill({ json: value });
    if (request.method() === "POST") {
      const data = request.postDataJSON();
      if (data.action === "connect") {
        assert.equal(data.reviewerId, reviewer);
        connected = true;
      } else {
        assert.equal(user.id, reviewer);
        assert.equal(data.linkId, pair.id);
        pair.assignments.push({ id: "task", target: data.target, createdAt: new Date().toISOString(), result: null });
      }
      return json({ ok: true });
    }
    if (request.method() === "DELETE") {
      connected = false;
      return json({ ok: true });
    }
    if (new URL(request.url()).searchParams.has("id")) {
      return json({ id: "task", owner: participant, reviewer: "Robin", target: 1 });
    }
    const role = user.id === reviewer ? "reviewer" : "participant";
    pair.assignments.forEach(task => { task.result = history.find(set => set.assignmentId === task.id) ?? null; });
    return json({ links: connected ? [{ ...pair, role }] : [] });
  });
  await link("Dashboard →").click();
  await button("Time").click();
  assert.equal(await button("Time").getAttribute("aria-pressed"), "true");
  await button("Reps").click();
  await page.getByLabel("Your display name").fill("Sky");
  await page.getByLabel("Reviewer name").fill("Robin");
  await page.getByLabel("Reviewer ID", { exact: true }).fill(reviewer);
  await button("Connect reviewer").click();
  await button("Disconnect").waitFor();
  user.id = reviewer;
  await page.reload();
  await button("Reviewer").click();
  await page.locator("select[name=link]").selectOption(pair.id);
  await page.getByLabel("Target reps").fill("1");
  await button("Assign set").click();
  await page.getByText("Pending", { exact: true }).waitFor();
  await page.getByLabel("Filter by status").selectOption("Submitted");
  await page.getByText("No submitted sets.").waitFor();
  await page.getByLabel("Filter by status").selectOption("All");
  user.id = participant;
  await page.reload();
  await link("Open set").click();
  assert.equal(await button("Plan workout").count(), 0);
  await button("Start camera").click();
  await button("Start session").click();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  await bend(true);
  await metrics.getByText("Lowered", { exact: true }).waitFor();
  await bend(false);
  await metrics.getByText("1", { exact: true }).waitFor();
  await button("Finish session").click();
  await button("Save and share result").click();
  await button("Saved · View history").waitFor();
  assert.equal(history.at(-1).assignmentId, "task");
  user.id = reviewer;
  await page.goto(dashboard);
  await button("Reviewer").click();
  await page.getByText("1 / 1 reps").click();
  await page.getByText("Average confidence").waitFor();
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  user.id = participant;
  await page.reload();
  await button("Disconnect").click();
  await button("Confirm disconnect").click();
  await page.getByText("No assignments yet").waitFor();
  await link("Tracker").click();
  await button("History").click();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  await button("Start camera").click();
  await button("Start session").click();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  await metrics.getByText("0", { exact: true }).waitFor();
  await button("Reset set").click();
  await button("Reset session").click();
  await button("Start session").waitFor();
  assert(await page.locator("video").evaluate(video => video.srcObject.active));
  await button("Stop camera").click();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("Blocked", "NotAllowedError"); };
  });
  await button("Start camera").click();
  const cameraError = page.getByRole("region", { name: "Camera preview", exact: true }).getByRole("alert");
  await cameraError.waitFor({ state: "visible" });
  assert.match(await cameraError.innerText(), /Camera access was blocked\./);
  const missing = await page.goto(new URL("/missing-test-route", url).href);
  assert.equal(missing.status(), 404);
  await page.getByRole("heading", { name: "Page not found" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
