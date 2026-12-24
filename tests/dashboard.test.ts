import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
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
