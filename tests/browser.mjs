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
  await page.goto(url);
  const button = name => page.getByRole("button", { name, exact: true });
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
        let start;
        return { detectForVideo(frame, timestamp) {
          if (!(frame instanceof ImageBitmap)) throw Error("Missing frame");
          start ??= timestamp;
          const elapsed = timestamp - start;
          const bent = elapsed > 1200 && elapsed < 2500;
          const points = Array.from({ length: 33 }, () => ({x: 0, y: 0, visibility: 0}));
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
  await metrics.getByText("1", { exact: true }).waitFor();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  await metrics.getByText("180°", { exact: true }).waitFor();
  assert(await page.locator("canvas").evaluate(canvas => {
    const ctx = canvas.getContext("2d");
    return ctx.getImageData(canvas.width * 0.4, canvas.height * 0.60, 1, 1).data[3] > 0;
  }));
  await button("Reset set").click();
  await metrics.getByText("0", { exact: true }).waitFor();
  await metrics.getByText("00:00", { exact: true }).waitFor();
  await metrics.getByText("Standing", { exact: true }).waitFor();
  assert(await page.locator("video").evaluate(video => video.srcObject.active));
  await page.getByRole("switch").click();
  assert(await page.locator("canvas").isHidden());
  await button("Mirror video").click();
  assert(await page.evaluate(() => ["video", "canvas"].every(tag =>
    getComputedStyle(document.querySelector(tag)).transform === "none")));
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
