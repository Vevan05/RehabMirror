import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import SessionInsights from "../src/components/SessionInsights";
import AssignmentList from "../src/components/dashboard/AssignmentList";
import { scoreSet } from "../src/lib/analysis/score";
import { feedback } from "../src/lib/analysis/feedback";
import { type Measurements, type Rep } from "../src/lib/analysis/record";
import { fromSessionRow, toSessionRow } from "../src/lib/sessions/storage";

const regular: Rep = {
  minAngle: 90, maxAngle: 173, hipDropPct: 29, downMs: 1200, bottomMs: 300, upMs: 1000, visibilityPct: 95,
};
function measurements(n: number): Measurements {
  return {
    version: 1, shallow: 0, lowHipTravel: 0, brief: 0, unfinished: 0,
    repetitions: Array.from({ length: n }, () => ({ ...regular })),
  };
}
function session(data: Measurements) {
  return {
    id: "new", exerciseId: "bodyweight-squat" as const, measurements: data,
    startedAt: "2026-12-24T10:00:00.000Z", endedAt: "2026-12-24T10:01:00.000Z",
    activeMs: 36000, reps: data.repetitions.length, interruptions: 0, averageConfidence: 0.95, averageRepMs: 4500,
  };
}

it("identifies the specific faster reps in an eight-rep set and explains missed attempts", () => {
  const data = measurements(8);
  data.repetitions[6].downMs = 500;
  data.repetitions[7].downMs = 550;
  data.repetitions[7].minAngle = 104;
  data.shallow = 1;
  const rating = scoreSet(data)!;
  expect(rating.typicalMs).toBe(2500);
  expect(rating.measures.map(m => m.hits)).toEqual([7, 6, 8]);
  expect(rating.score).toBe(Math.round(100 * (7 / 8 + 6 / 8 + 8 / 9) / 3));
  const { notes, next } = feedback(data, rating, 0);
  expect(notes.join(" ")).toContain("Reps 7 and 8 were faster");
  expect(notes.join(" ")).toContain("Rep 8 was shallower");
  expect(notes.join(" ")).toContain("1 attempt ended");
  expect(next).toContain("prescribed range");
});

it("uses inclusive limits and gives no weight to visibility, interrupted or stopped movements", () => {
  const data = measurements(4);
  Object.assign(data.repetitions[0], { minAngle: 80, downMs: 700, visibilityPct: 65 });
  Object.assign(data.repetitions[3], { minAngle: 100, downMs: 1700 });
  data.unfinished = 1;
  const rating = scoreSet(data)!;
  expect(rating.score).toBe(100);
  expect(feedback(data, rating, 4).notes.join(" ")).toContain("Tracking broke 4 times");
  data.repetitions[3].downMs++;
  data.repetitions[0].minAngle--;
  expect(scoreSet(data)?.flags[3].tempo).toBe("Slower");
  expect(scoreSet(data)?.flags[0].depth).toBe("Deeper");
});

it.each([0, 1, 2])("still explains missed attempts with %i reps without inventing a rating", n => {
  const data = { ...measurements(n), lowHipTravel: 1, brief: 2 };
  expect(scoreSet(data)).toBeNull();
  const html = renderToStaticMarkup(createElement(SessionInsights, { result: session(data) }));
  expect(html).toContain("at least 3");
  expect(html).toContain("hip movement");
  expect(html).toContain("100 ms");
  expect(html.includes("Rep breakdown")).toBe(n > 0);
  expect(html).not.toMatch(/NaN|Infinity|\/ 100/);
});

it("recomputes the score and strips extra fields on both write and read", () => {
  const data = measurements(3);
  Object.assign(data, { score: 3, video: "private" });
  Object.assign(data.repetitions[0], { points: [1, 2, 3] });
  const row = toSessionRow(session(data))!;
  expect(row.measurements).toEqual(measurements(3));
  const saved = fromSessionRow({ ...row, id: "abc", measurements: data });
  expect(saved.measurements).toEqual(measurements(3));
  expect(scoreSet(saved.measurements!)?.score).toBe(100);
  const old = fromSessionRow({ ...row, id: "old", measurements: undefined });
  expect(old.measurements).toBeUndefined();
  expect(renderToStaticMarkup(createElement(SessionInsights, { result: old }))).toBe("");
  expect(fromSessionRow({ ...row, id: "invalid", measurements: measurements(1) }).measurements).toBeUndefined();
});

it("rejects mismatched, out-of-range and impossible measurements before saving", () => {
  const result = session(measurements(3));
  for (const patch of [
    { version: 2 }, { repetitions: [] }, { repetitions: [null, {}, {}] }, { brief: -1 },
    { lowHipTravel: 1.2 }, { unfinished: 2 }, { shallow: 1000 },
  ]) expect(toSessionRow({ ...result, measurements: { ...result.measurements, ...patch } })).toBeNull();
  for (const patch of [
    { minAngle: 109 }, { maxAngle: 155 }, { hipDropPct: -1 }, { upMs: 0 },
    { visibilityPct: 110 }, { bottomMs: 36000 }, { downMs: "950" },
  ]) {
    const data = measurements(3);
    Object.assign(data.repetitions[0], patch);
    expect(toSessionRow(session(data))).toBeNull();
  }
});

it("renders the phase chart, feedback and the difference from the previous saved set", () => {
  const current = session(measurements(3));
  const previous = session({ ...measurements(4), brief: 4 });
  const html = renderToStaticMarkup(createElement(SessionInsights, { result: current, previous }));
  for (const label of ["Session consistency", "Very consistent", "What stood out", "Next set", "Rep 3",
    "2.50 s", "Hip drop", "Visibility", "Previous saved set", "83 → 100 (+17)"]) expect(html).toContain(label);
});

it("compares reviewer results only within a connection in recording order", () => {
  const recent = session(measurements(4));
  const other = { ...session(measurements(7)), id: "other" };
  const earlier = { ...session(measurements(3)), id: "prior", startedAt: "2026-12-23T10:00:00.000Z" };
  const task = (result: typeof recent) => ({ result, target: 8, id: result.id, createdAt: recent.startedAt });
  const pair = { role: "reviewer" as const, participant: "Sky", reviewer: "Robin" };
  const html = renderToStaticMarkup(createElement(AssignmentList, { reviewing: true, links: [
    { ...pair, id: "a", assignments: [task(recent), task(earlier)] },
    { ...pair, id: "b", assignments: [task(other)] },
  ] }));
  expect(html.match(/Previous shared set/g)).toHaveLength(1);
  expect(html).toContain("3 reps → 4 reps");
});
