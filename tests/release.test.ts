import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import nextConfig from "../next.config.mjs";
import { readConfiguration, checkBuildConfiguration } from "../src/lib/server/configuration.mjs";
import { resultFile } from "../src/components/DownloadResults";
import Privacy from "../src/app/privacy/page";
import PageError from "../src/app/error";
import NotFound from "../src/app/not-found";

const config = { SUPABASE_URL: "https://example.test/", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" };

it("keeps guest-only builds possible and rejects partial or invalid account settings", () => {
  expect(() => checkBuildConfiguration({})).not.toThrow();
  expect(readConfiguration(config)).toEqual({ url: "https://example.test", key: "sb_publishable_test" });
  for (const patch of [
    { SUPABASE_URL: undefined }, { SUPABASE_PUBLISHABLE_KEY: undefined },
    { SUPABASE_URL: "https://example.test/rest/v1" }, { SUPABASE_URL: "http://example.test" },
    { SUPABASE_PUBLISHABLE_KEY: "sb_secret_private" },
  ]) {
    const env = { ...config, ...patch };
    expect(readConfiguration(env)).toBeNull();
    expect(() => checkBuildConfiguration(env)).toThrow(/^Check SUPABASE_URL/);
  }
});

it("limits camera use to this origin and prevents framing", async () => {
  const options = nextConfig(PHASE_PRODUCTION_BUILD);
  expect(options.poweredByHeader).toBe(false);
  const [rule] = await options.headers();
  expect(rule.source).toBe("/:path*");
  const headers = Object.fromEntries(rule.headers.map(h => [h.key, h.value]));
  expect(headers["Permissions-Policy"]).toContain("camera=(self), microphone=()");
  expect(headers["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  expect(headers["X-Content-Type-Options"]).toBe("nosniff");
  expect(headers["Referrer-Policy"]).toBe("no-referrer");
});

it("renders privacy guidance and recovery routes without exposing exception details", () => {
  const page = renderToStaticMarkup(createElement(Privacy));
  for (const label of ["Privacy and data", "Download results", "reviewer", "cookies"]) expect(page).toContain(label);
  expect(page).not.toContain("<video");
  const error = renderToStaticMarkup(createElement(PageError, { error: new Error("internal details"), retry() {} }));
  expect(error).toContain("Try again");
  expect(error).not.toContain("internal details");
  const missing = renderToStaticMarkup(createElement(NotFound));
  expect(missing).toContain("Page not found");
  expect(missing).toContain('href="/tracker"');
});

it("exports a selected history entry without account, database or connection identifiers", () => {
  const set = {
    exerciseId: "bodyweight-squat", startedAt: "2026-12-25T10:00:00Z", endedAt: "2026-12-25T10:00:06Z",
    id: "private-id", email: "private@example.test", assignmentId: "private-assignment",
    reps: 3, activeMs: 6000, interruptions: 0, averageRepMs: 2000, averageConfidence: 0.98,
  } as const;
  expect(resultFile(set)).toMatchObject({ type: "session", sets: [{ reps: 3 }] });
  const workout = resultFile({ ...set, sets: [set, { ...set, reps: 2 }] });
  expect(workout).toMatchObject({ type: "workout", sets: [{ reps: 3 }, { reps: 2 }] });
  expect(JSON.stringify(workout)).not.toContain("private");
});
