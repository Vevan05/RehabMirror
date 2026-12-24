import type { NextRequest } from "next/server";
import { isId, toReviewLinks, validName } from "../../../lib/assignments";
import { expired, failure, reply, supabase, withAccount } from "../../../lib/server/supabase";
import { sessionFields } from "../../../lib/sessions/storage";

async function assignments(request: NextRequest) {
  return withAccount(request, async ({ config, token, userId }) => {
    if (request.method === "GET") {
      const id = request.nextUrl.searchParams.get("id");
      if (id !== null && !isId(id)) return failure("Invalid assignment.", 400);
      const query = new URLSearchParams({
        select: "id,participant_id,reviewer_id,participant_name,reviewer_name," +
          "assignments" + (id ? "!inner" : "") + "(id,target_reps,created_at,sessions(" + sessionFields + "))",
        order: "created_at.desc", "assignments.order": "created_at.desc",
      });
      if (id) {
        query.set("assignments.id", "eq." + id);
        query.set("participant_id", "eq." + userId);
      }
      const response = await supabase(config, "/rest/v1/review_links?" + query, token);
      if (response.status === 401) return expired();
      if (!response.ok) return failure("Could not load assignments. Check the database setup and retry.", 502);
      const links = toReviewLinks(await response.json(), userId);
      if (!id) return reply({ links });
      const link = links.find(item => item.role === "participant");
      const assignment = link?.assignments.find(item => item.id === id);
      if (!link || !assignment) return failure("This assignment is unavailable.", 404);
      if (assignment.result) return failure("This assignment already has a saved result.", 409);
      return reply({ id, owner: userId, reviewer: link.reviewer, target: assignment.target });
    }

    const data = await request.json().catch(() => null);
    let response: Response;
    if (request.method === "DELETE") {
      if (!isId(data?.linkId)) return failure("Invalid connection.", 400);
      response = await supabase(config, "/rest/v1/review_links?id=eq." + data.linkId + "&select=id",
        token, undefined, "return=representation", "DELETE");
      if (response.ok && !(await response.json()).length) return failure("Connection unavailable.", 404);
    } else if (data?.action === "connect") {
      if (!isId(data.reviewerId) || data.reviewerId.toLowerCase() === userId ||
          !validName(data.participant) || !validName(data.reviewer)) {
        return failure("Enter both names and a valid reviewer ID from another account.", 400);
      }
      response = await supabase(config, "/rest/v1/review_links", token, {
        reviewer_id: data.reviewerId, participant_name: data.participant.trim(), reviewer_name: data.reviewer.trim(),
      });
    } else if (data?.action === "assign") {
      if (!isId(data.linkId) || !Number.isInteger(data.target) || data.target < 1 || data.target > 100) {
        return failure("Choose a participant and a whole number from 1 to 100.", 400);
      }
      response = await supabase(config, "/rest/v1/assignments", token, {
        link_id: data.linkId, target_reps: data.target,
      });
    } else return failure("Unknown action.", 400);
    if (response.status === 401) return expired();
    if (response.status === 403) return failure("You don’t have access to that connection.", 403);
    if (response.status === 409) return failure("Check the reviewer ID and whether you’re already connected.", 409);
    if (!response.ok) return failure("Unable to update assignments. Please retry.", 502);
    return reply({ ok: true });
  });
}

export { assignments as GET, assignments as POST, assignments as DELETE };
