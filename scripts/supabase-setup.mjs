import { readFile } from "node:fs/promises";

const migration = new URL("../supabase/migrations/202612200001_participant_sessions.sql", import.meta.url);
const inspection = new URL("./inspect-sessions.sql", import.meta.url);

function emailChanges(config) {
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
export async function setupProject(ref, token, confirm) {
  if (!/^[a-z0-9]{20}$/.test(ref) || !/^sbp_\S+$/.test(token)) {
    throw new Error("Expected a hosted project reference and a personal access token beginning with sbp_.");
  }
  async function manage(path, method = "GET", body) {
    const response = await fetch("https://api.supabase.com/v1/projects/" + ref + path, {
      method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      let hint = [401, 403].includes(response.status) ? " Check the project and token permissions." : "";
      if (method === "PATCH" && response.status === 400) {
        const error = await response.json().catch(() => null);
        const restricted = JSON.stringify(error).includes("entitlement_required");
        hint = " The database check passed. " + (restricted ? "Your project plan restricts this change. " : "") +
          "Check these settings in Supabase Auth: " + Object.keys(body).join(", ") + ".";
      }
      throw new Error(`Supabase ${method} ${path} failed (HTTP ${response.status}).${hint}`);
    }
    return response.json().catch(() => null);
  }

  const query = await readFile(inspection, "utf8");
  async function needsMigration() {
    const rows = await manage("/database/query/read-only", "POST", { query });
    if (rows?.[0]?.empty_schema === true) return true;
    if (rows?.[0]?.matches_migration === true) return false;
    throw new Error("Could not confirm a matching schema. Inspect public.sessions and public.exercises before continuing.");
  }

  const migrate = await needsMigration();
  const config = await manage("/config/auth");
  const changes = emailChanges(config);
  const fields = Object.keys(changes);
  if (migrate || fields.length) {
    if (!await confirm({ ref, migrate, fields })) throw new Error("Cancelled before making changes.");
    if (migrate) {
      await manage("/database/migrations", "POST", {
        name: "participant_sessions", query: await readFile(migration, "utf8"),
      });
      if (await needsMigration()) throw new Error("Could not verify the new tables. Check the project's migration history.");
    }
    if (fields.length) {
      await manage("/config/auth", "PATCH", changes);
      const updated = await manage("/config/auth");
      if (Object.keys(emailChanges(updated)).length) throw new Error("Could not verify the email settings. Check Supabase Auth.");
    }
  }
  return { migrated: migrate, updatedAuth: fields.length > 0, hasSmtp: Boolean(config.smtp_host) };
}
