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
      history.push({ ...route.request().postDataJSON(), id: "test-set" });
      return route.fulfill({ json: { saved: true } });
    }
    return route.fulfill({ json: { sessions: history, more: false } });
  });
  await page.goto(url);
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
  const activeTrack = await page.locator("video").evaluateHandle(video => video.srcObject.getVideoTracks()[0]);
  await button("Finish session").click();
  await page.getByRole("heading", { name: "Session summary" }).waitFor();
  assert.equal(await activeTrack.evaluate(track => track.readyState), "ended");
  assert.equal(await page.locator(".totals dd").first().innerText(), "1");
  await button("Sign in to save this session").click();
  await verifyEmail("Send sign-in email");
  await button("Save session").waitFor();
  assert.equal(history.length, 0);
  await button("Save session").click();
  await button("Saved · View history").click();
  await page.locator(".saved-session summary").click();
  await page.locator(".saved-session").getByText("Average confidence").waitFor();
  assert.equal(history.length, 1);
  assert.equal(history[0].reps, 1);
  await button("Close account").click();
  await button("Exercise again").click();
  await page.reload();
  await button("History").click();
  await page.locator(".saved-session summary").waitFor();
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
  await page.getByRole("alert").waitFor();
  assert.match(await page.getByRole("alert").innerText(), /blocked/);
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
