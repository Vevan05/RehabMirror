import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as api from "../src/app/api/assignments/route";
import * as sessions from "../src/app/api/sessions/route";
import { toSessionRow } from "../src/lib/sessions/storage";
import { toReviewLinks } from "../src/lib/assignments";

const participant = "00000000-0000-0000-0000-000000000001";
const reviewer = "00000000-0000-0000-0000-000000000002";
const linkId = "00000000-0000-0000-0000-000000000003";
const task = "00000000-0000-0000-0000-000000000004";
const service = vi.fn<typeof fetch>();
const summary = {
  exerciseId: "bodyweight-squat", startedAt: "2026-12-24T10:00:00.000Z", endedAt: "2026-12-24T10:01:00.000Z",
  reps: 8, activeMs: 40000, interruptions: 1, averageConfidence: 0.95, assignmentId: task,
};
const row = {
  id: linkId, participant_id: participant, reviewer_id: reviewer,
  participant_name: "Sky", reviewer_name: "Robin",
  assignments: [{ id: task, created_at: summary.startedAt, target_reps: 10, sessions: null }],
};

function request(method: string, id: string, body?: object, path = "assignments") {
  return new NextRequest("https://example.test/api/" + path, {
    method, headers: { "x-rehabmirror": "1", "x-participant": id, cookie: "rehab_access=session",
      origin: "https://example.test", "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
}

function asUser(id: string) {
  service.mockResolvedValueOnce(Response.json({ id, email: "user@example.test" }));
}

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://project.example.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubGlobal("fetch", service.mockReset());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("derives the role from the connection and maps only visible results", () => {
  const result = { ...toSessionRow(summary)!, id: "set" };
  for (const response of [result, [result]]) {
    const rows = [{ ...row, assignments: [{ ...row.assignments[0], sessions: response }] }];
    const [link] = toReviewLinks(rows, reviewer);
    expect(link.role).toBe("reviewer");
    expect(link.assignments[0].result).toMatchObject({ reps: 8, averageRepMs: 5000 });
    expect(link).not.toHaveProperty("participant_id");
    expect(toReviewLinks(rows, participant)[0].role).toBe("participant");
    expect(toReviewLinks(rows, "other")).toEqual([]);
  }
});

it("allows only the owner to open a pending assignment", async () => {
  for (const id of [participant, reviewer]) {
    asUser(id);
    service.mockResolvedValueOnce(Response.json([row]));
    const response = await api.GET(request("GET", id, undefined, "assignments?id=" + task));
    if (id === reviewer) expect(response.status).toBe(404);
    else expect(await response.json()).toEqual({ id: task, owner: participant, reviewer: "Robin", target: 10 });
    const url = new URL(String(service.mock.calls.at(-1)![0]));
    expect(url.searchParams.get("participant_id")).toBe("eq." + id);
    expect(url.searchParams.get("assignments.id")).toBe("eq." + task);
  }
});

it("blocks opening an assignment after submission", async () => {
  asUser(participant);
  service.mockResolvedValueOnce(Response.json([{ ...row, assignments: [
    { ...row.assignments[0], sessions: { ...toSessionRow(summary), id: "set" } },
  ] }]));
  expect((await api.GET(request("GET", participant, undefined, "assignments?id=" + task))).status).toBe(409);
});

it("rejects stale accounts before reading any connections", async () => {
  asUser(participant);
  expect((await api.GET(request("GET", reviewer))).status).toBe(401);
  expect(service).toHaveBeenCalledOnce();
});

it.each([
  { action: "assign", linkId, target: 0 },
  { action: "assign", linkId, target: 2.5 },
  { action: "assign", linkId: "bad", target: 10 },
  { action: "connect", reviewerId: participant, participant: "Sky", reviewer: "Robin" },
  { action: "connect", reviewerId: reviewer, participant: " ", reviewer: "Robin" },
])("rejects invalid assignment requests %o", async body => {
  asUser(participant);
  expect((await api.POST(request("POST", participant, body))).status).toBe(400);
  expect(service).toHaveBeenCalledOnce();
});

it("ignores forged participant, reviewer and exercise fields", async () => {
  for (const [id, body, expected] of [
    [participant, { action: "connect", reviewerId: reviewer, participant: "Sky", reviewer: "Robin" },
      { reviewer_id: reviewer, participant_name: "Sky", reviewer_name: "Robin" }],
    [reviewer, { action: "assign", linkId, target: 10 }, { link_id: linkId, target_reps: 10 }],
  ] as const) {
    asUser(id);
    service.mockResolvedValueOnce(new Response(null, { status: 201 }));
    const response = await api.POST(request("POST", id, { ...body, participant_id: reviewer, reviewer_id: participant,
      exercise_id: "other" }));
    expect(response.ok).toBe(true);
    expect(JSON.parse(String(service.mock.calls.at(-1)![1]?.body))).toEqual(expected);
  }
});

it("only confirms disconnection if the database removed the link", async () => {
  asUser(reviewer);
  service.mockResolvedValueOnce(Response.json([]));
  expect((await api.DELETE(request("DELETE", reviewer, { linkId }))).status).toBe(404);
  expect(service.mock.calls[1][1]?.method).toBe("DELETE");
  expect(service.mock.calls[1][0]).toContain("id=eq." + linkId);
});

it("submits an assigned summary and ignores extra payload fields", async () => {
  asUser(participant);
  service.mockResolvedValueOnce(Response.json([{ assignment_id: task }], { status: 201 }));
  const saved = await sessions.POST(request("POST", participant, { ...summary, landmarks: [1] }, "sessions"));
  expect(saved.ok).toBe(true);
  expect(JSON.parse(String(service.mock.calls[1][1]?.body))).toEqual({ ...toSessionRow(summary), assignment_id: task });
});

it.each([true, false])("checks the assignment on a duplicate save, matching=%s", async matching => {
  asUser(participant);
  service.mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json(matching ? [{ assignment_id: task }] : []));
  const response = await sessions.POST(request("POST", participant, summary, "sessions"));
  expect(response.status).toBe(matching ? 200 : 409);
  expect(service.mock.calls[2][0]).toContain("participant_id=eq." + participant);
});
