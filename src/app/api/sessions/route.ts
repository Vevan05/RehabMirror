import type { NextRequest } from "next/server";
import { configuration, cookieName, currentUser, expired, failure, reply, supabase, validWrite } from "../../../lib/server/supabase";
import { fromSessionRow, toSessionRow } from "../../../lib/sessions/storage";

const fields = "id,exercise_id,started_at,ended_at,active_ms,reps,interruptions,average_confidence";
const pageSize = 20;

async function sessions(request: NextRequest) {
  const write = request.method === "POST";
  if (write && !validWrite(request)) return failure("Invalid request.", 403);
  const config = configuration();
  if (!config) return failure("Accounts are not configured.", 503);
  const token = request.cookies.get(cookieName)?.value;
  if (!token) return expired();
  try {
    const user = await currentUser(config, token);
    // A second tab may have changed accounts since this page was opened.
    if (!user || request.headers.get("x-participant") !== user.id) return expired();
    if (write) {
      const row = toSessionRow(await request.json().catch(() => null));
      if (!row) return failure("Invalid session summary.", 400);
      const response = await supabase(config,
        "/rest/v1/sessions?on_conflict=participant_id,started_at,exercise_id",
        token, row, "resolution=ignore-duplicates,return=minimal");
      if (response.status === 401) return expired();
      if (!response.ok) return failure("Session not saved. Check the database configuration and retry.", 502);
      return reply({ saved: true });
    }

    const page = Number(request.nextUrl.searchParams.get("page") ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return failure("Invalid page.", 400);
    const query = new URLSearchParams({
      select: fields, exercise_id: "eq.bodyweight-squat", order: "started_at.desc",
      limit: String(pageSize + 1), offset: String(pageSize * page),
    });
    const response = await supabase(config, "/rest/v1/sessions?" + query, token);
    if (response.status === 401) return expired();
    if (!response.ok) return failure("Unable to load saved sessions.", 502);
    const rows = await response.json();
    return reply({ sessions: rows.slice(0, pageSize).map(fromSessionRow), more: rows.length > pageSize });
  } catch {
    return failure("The session service is unavailable. Please retry.", 503);
  }
}

export { sessions as GET, sessions as POST };
