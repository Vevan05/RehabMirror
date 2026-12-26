import type { NextRequest } from "next/server";
import { expired, failure, reply, supabase, withAccount } from "../../../lib/server/supabase";
import { fromHistoryRow, toSessionRow, toWorkoutRows } from "../../../lib/sessions/storage";
import { isId } from "../../../lib/assignments";

const pageSize = 20;

async function sessions(request: NextRequest) {
  return withAccount(request, async ({ config, token, userId }) => {
    if (request.method === "POST") {
      const input = await request.json().catch(() => null);
      const insert = "/rest/v1/sessions?on_conflict=participant_id,started_at,exercise_id";
      if (input?.sets !== undefined) {
        const rows = toWorkoutRows(input.sets);
        if (!rows || input.assignmentId !== undefined) return failure("Invalid workout.", 400);
        const response = await supabase(config, insert, token, rows, "resolution=ignore-duplicates,return=minimal");
        if (response.status === 401) return expired();
        if (!response.ok) return failure("Workout not saved. Please retry.", 502);
        return reply({ saved: true });
      }
      const row = toSessionRow(input);
      if (!row) return failure("Invalid session summary.", 400);
      const assignmentId = input.assignmentId;
      if (assignmentId !== undefined && !isId(assignmentId)) return failure("Invalid assignment.", 400);
      const response = await supabase(config, insert + (assignmentId ? "&select=assignment_id" : ""),
        token, assignmentId ? { ...row, assignment_id: assignmentId } : row,
        "resolution=ignore-duplicates,return=" + (assignmentId ? "representation" : "minimal"));
      if (response.status === 401) return expired();
      if (assignmentId && [403, 409].includes(response.status)) {
        return failure("This assignment is unavailable or already has a result. Check your dashboard.", 409);
      }
      if (!response.ok) return failure("Session not saved. Check the database configuration and retry.", 502);
      if (assignmentId && (await response.json())[0]?.assignment_id !== assignmentId) {
        // An ignored duplicate may be a retry, a private set, or a different assignment.
        const match = new URLSearchParams({
          select: "assignment_id", participant_id: "eq." + userId, started_at: "eq." + row.started_at,
          assignment_id: "eq." + assignmentId,
        });
        const previous = await supabase(config, "/rest/v1/sessions?" + match, token);
        if (previous.status === 401) return expired();
        if (!previous.ok || (await previous.json())[0]?.assignment_id !== assignmentId) {
          return failure("Could not confirm this assignment was submitted. Check your dashboard.", 409);
        }
      }
      return reply({ saved: true });
    }

    const page = Number(request.nextUrl.searchParams.get("page") ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return failure("Invalid page.", 400);
    const query = new URLSearchParams({
      select: "planned,sets", participant_id: "eq." + userId, exercise_id: "eq.bodyweight-squat", order: "started_at.desc",
      limit: String(pageSize + 1), offset: String(pageSize * page),
    });
    const response = await supabase(config, "/rest/v1/session_history?" + query, token);
    if (response.status === 401) return expired();
    if (!response.ok) return failure("Unable to load saved sessions.", 502);
    const rows = await response.json();
    return reply({
      sessions: rows.slice(0, pageSize).map(fromHistoryRow), more: rows.length > pageSize,
      // The extra row lets the last entry compare across the pagination boundary.
      previous: rows[pageSize] ? fromHistoryRow(rows[pageSize]) : null,
    });
  });
}

export { sessions as GET, sessions as POST };
