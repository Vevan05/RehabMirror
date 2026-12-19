import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Home from "../src/app/page";
import SquatMetrics from "../src/components/SquatMetrics";

it("renders the participant setup before browser APIs are available", () => {
  const html = renderToStaticMarkup(createElement(Home));
  for (const label of ["Bodyweight squat", "Camera off", "Start camera", "Pose overlay",
    "Camera setup", "Pose tracking", "Hip", "Knee", "Ankle",
    "Reps", "Time", "00:00", "Knee angle", "Movement", "Reset set"]) {
    expect(html).toContain(label);
  }
  expect(html).not.toContain("autoplay");
});

it("keeps the last count and time visible on stop and hides stale measurements", () => {
  const stats = { phase: "lowered", started: true, seconds: 125, angle: 91.6, reps: 3 } as const;
  const render = (live: boolean) => renderToStaticMarkup(createElement(SquatMetrics, { stats, live, reset() {} }));
  expect(render(true)).toContain("92°");
  expect(render(true)).toContain("Lowered");
  const stopped = render(false);
  expect(stopped).toContain("Stopped");
  expect(stopped).toContain("02:05");
  expect(stopped).toContain("<dd>3</dd>");
  expect(stopped).not.toContain("92°");
});
