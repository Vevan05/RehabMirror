import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import ActivityOverview, { ActivityChart } from "../src/components/dashboard/ActivityOverview";
import AssignmentList from "../src/components/dashboard/AssignmentList";
import Connections from "../src/components/dashboard/Connections";
import { SaveSession } from "../src/components/ParticipantAccount";
import type { AccountControls } from "../src/hooks/useAccount";
import type { ReviewLink } from "../src/lib/assignments";

const result = {
  id: "set", exerciseId: "bodyweight-squat", startedAt: "2026-12-24T10:00:00Z", endedAt: "2026-12-24T10:01:00Z",
  reps: 8, activeMs: 40000, averageRepMs: 5000, averageConfidence: 0.94, interruptions: 2,
} as const;
const task = { id: "assigned", target: 10, createdAt: result.startedAt, result: null };
const link: ReviewLink = {
  id: "pair", role: "participant", participant: "Sky", reviewer: "Robin", assignments: [task],
};

it("offers pending sets only to the participant", () => {
  const render = (reviewing: boolean) => renderToStaticMarkup(createElement(AssignmentList, { links: [link], reviewing }));
  expect(render(false)).toContain('href="/tracker/assigned"');
  expect(render(false)).toContain("From Robin");
  expect(render(true)).toContain("For Sky");
  expect(render(true)).not.toContain("Open set");
});

it("shows the saved performance with its target and closes the assignment", () => {
  const html = renderToStaticMarkup(createElement(AssignmentList, {
    links: [{ ...link, assignments: [{ ...task, result }] }], reviewing: false,
  }));
  for (const label of ["Submitted", "8 / 10 reps", "00:40 active", "5.0 s", "94%"]) expect(html).toContain(label);
  expect(html).not.toContain("Open set");
});

it("separates the two sides of a connection", () => {
  const render = (reviewing: boolean) => renderToStaticMarkup(createElement(Connections, {
    reviewing, links: [link], selected: "", id: "user", select() {}, update: async () => true, busy: false,
  }));
  expect(render(true)).toContain("Copy reviewer ID");
  expect(render(true)).toContain("Target reps");
  expect(render(true)).not.toContain("Disconnect");
  expect(render(false)).toContain("Disconnect");
  expect(render(false)).not.toContain("Assign set");
});

it("requires explicit sharing and prevents submission from a different account", () => {
  const render = (id: string) => {
    const controls: AccountControls = {
      account: { configured: true, user: { id, email: "sky@example.test" } },
      open: false, message: "", change() {}, expire() {}, show() {}, hide() {},
    };
    return renderToStaticMarkup(createElement(SaveSession, {
      controls, result, assignment: { id: "task", reviewer: "Robin", target: 10, owner: "sky" },
    }));
  };
  expect(render("sky")).toContain("Save and share result");
  expect(render("sky")).toContain("Robin");
  expect(render("different")).not.toContain("Save and share result");
});

it("summarizes pending and submitted assignments and only charts shared sets for reviewers", () => {
  const links = [{ ...link, assignments: [task, { ...task, id: "done", result }] }];
  const render = (reviewing: boolean) => renderToStaticMarkup(createElement(ActivityOverview, {
    id: "user", links, reviewing, revision: 0, expire() {},
  }));
  const reviewer = render(true);
  expect(reviewer).toContain("50%");
  expect(reviewer).toContain("Recent submissions");
  expect(reviewer).toContain("Sky ·");
  expect(reviewer).toContain("8 reps · 00:40 active");
  expect(reviewer).not.toContain("Your recent sessions");
  expect(render(false)).toContain("Your recent sessions");
});

it("shows an honest empty dashboard without example activity or division by zero", () => {
  const html = renderToStaticMarkup(createElement(ActivityOverview, {
    id: "user", links: [], reviewing: true, revision: 0, expire() {},
  }));
  expect(html).toContain("Submitted sets will appear");
  expect(html).not.toMatch(/NaN|Infinity|Sample session|session-bars/);
});

it("plots up to eight recent sets with the latest set selected and both chart metrics available", () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({ result: { ...result, id: String(i), reps: 10 - i } }));
  const html = renderToStaticMarkup(createElement(ActivityChart, { entries, reviewing: false }));
  expect(html.match(/<time /g)).toHaveLength(8);
  expect(html).toContain("10 reps · 00:40 active");
  expect(html).not.toContain("2 reps · 00:40 active");
  expect(html).toContain(">Time</button>");
  expect(html).toContain(">Reps</button>");
});
