import { readFile } from "node:fs/promises";

const migrations = [
  ["participant_sessions", new URL("../supabase/migrations/20261222102044_participant_sessions.sql", import.meta.url)],
  ["reviewer_assignments", new URL("../supabase/migrations/20261224100949_reviewer_assignments.sql", import.meta.url)],
  ["session_measurements", new URL("../supabase/migrations/20261224113648_session_measurements.sql", import.meta.url)],
  ["workout_history", new URL("../supabase/migrations/20261226103307_workout_history.sql", import.meta.url)],
];
const inspection = new URL("./inspect-sessions.sql", import.meta.url);

export function emailChanges(config) {
  if (typeof config?.external_email_enabled !== "boolean") {
    throw new Error("Unexpected Supabase Auth configuration. Check token permissions.");
  }
  if (config.security_captcha_enabled) {
    throw new Error("This project requires CAPTCHA. Set up a CAPTCHA client before enabling email sign-in.");
  }
  const changes = {};
  if (!config.external_email_enabled) changes.external_email_enabled = true;
  if (config.disable_signup) changes.disable_signup = false;
  if (config.mailer_autoconfirm) changes.mailer_autoconfirm = false;
  if (config.external_email_magic_link_disabled) changes.external_email_magic_link_disabled = false;
  // The built-in mail service may lock template edits. Both default links
  // and existing numeric code templates work without changing their contents.
  return changes;
}

// The admin token goes only to the Management API. Never log response bodies,
// which may include unrelated project settings and provider credentials.
export function projectManager(ref, token) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sbp_\S+$/.test(token)) {
    throw new Error("Expected a hosted project reference and a personal access token beginning with sbp_.");
  }
  return async function manage(path, method = "GET", body) {
    const response = await fetch("https://api.supabase.com/v1/projects/" + ref + path, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      let hint = [401, 403].includes(response.status) ? " Check the project and token permissions." : "";
      if (method === "PATCH" && response.status === 400) {
        const error = await response.json().catch(() => null);
        const restricted = JSON.stringify(error).includes("entitlement_required");
        hint = (restricted ? " Your project plan restricts this change." : "") +
          " Check these settings in Supabase Auth: " + Object.keys(body).join(", ") + ".";
      }
      throw new Error(`Supabase ${method} ${path} failed (HTTP ${response.status}).${hint}`);
    }
    return response.json().catch(() => null);
  };
}

export async function setupProject(ref, token, confirm) {
  const manage = projectManager(ref, token);
  const query = await readFile(inspection, "utf8");
  async function appliedCount() {
    const rows = await manage("/database/query/read-only", "POST", { query });
    const state = rows?.[0];
    const measured = state?.measurement_state === "ready" && state.matches_migration && state.assignment_state === "ready";
    if (measured && state.workout_state === "ready") return 4;
    if (state?.workout_state !== "missing") throw new Error("Could not confirm a matching schema for workout history.");
    if (measured) return 3;
    if (state?.measurement_state !== "missing") throw new Error("Could not confirm a matching schema for session measurements.");
    if (state?.empty_schema === true && state.assignment_state === "missing") return 0;
    if (state?.matches_migration === true && state.assignment_state === "missing") return 1;
    if (state?.matches_migration === true && state.assignment_state === "ready") return 2;
    throw new Error("Could not confirm a matching schema. Inspect the session and assignment tables before continuing.");
  }

  const start = await appliedCount();
  const pending = migrations.slice(start);
  const config = await manage("/config/auth");
  const changes = emailChanges(config);
  const fields = Object.keys(changes);
  if (pending.length || fields.length) {
    if (!await confirm({ ref, migrations: pending.map(([name]) => name), fields })) throw new Error("Cancelled before making changes.");
    for (const [index, [name, file]] of pending.entries()) {
      await manage("/database/migrations", "POST", { name, query: await readFile(file, "utf8") });
      if (await appliedCount() !== start + index + 1) throw new Error("Could not verify migration " + name);
    }
    if (fields.length) {
      await manage("/config/auth", "PATCH", changes);
      const updated = await manage("/config/auth");
      if (Object.keys(emailChanges(updated)).length) throw new Error("Could not verify the email settings. Check Supabase Auth.");
    }
  }
  return { migrated: pending.length > 0, updatedAuth: fields.length > 0, hasSmtp: Boolean(config.smtp_host) };
}
