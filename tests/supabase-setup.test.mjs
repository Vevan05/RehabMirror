import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, expect, it, vi } from "vitest";
import { setupProject } from "../scripts/supabase-setup.mjs";

const ref = "abcdefghijklmnopqrst";
const token = "sbp_example";

afterEach(() => vi.unstubAllGlobals());

it("migrates an empty project, preserves default templates and skips an existing setup", async () => {
  const db = new PGlite();
  const config = {
    external_email_enabled: false, disable_signup: true, mailer_autoconfirm: true,
    mailer_templates_confirmation_content: "{{ .ConfirmationURL }}",
    mailer_templates_magic_link_content: "{{ .ConfirmationURL }}",
  };
  const changes = [];
  try {
    await db.exec(await readFile("tests/database/fixture.sql", "utf8"));
    vi.stubGlobal("fetch", async (url, options) => {
      const prefix = "https://api.supabase.com/v1/projects/" + ref;
      expect(url.startsWith(prefix)).toBe(true);
      expect(options.redirect).toBe("error");
      expect(options.headers.Authorization).toBe("Bearer " + token);
      const action = options.method + " " + url.slice(prefix.length);
      const data = options.body && JSON.parse(options.body);
      if (action === "POST /database/query/read-only") {
        const { rows } = await db.query(data.query);
        return Response.json(rows, { status: 201 });
      }
      if (action === "GET /config/auth") return Response.json(config);
      changes.push(action);
      if (action === "POST /database/migrations") await db.exec(data.query);
      else if (action === "PATCH /config/auth") {
        expect(data).toEqual({ external_email_enabled: true, disable_signup: false, mailer_autoconfirm: false });
        Object.assign(config, data);
      }
      else throw new Error("Unexpected request");
      return Response.json({});
    });
    await expect(setupProject(ref, token, () => false)).rejects.toThrow("Cancelled");
    expect(changes).toEqual([]);
    await expect(setupProject(ref, token, () => true)).resolves.toEqual({
      migrated: true, updatedAuth: true, hasSmtp: false,
    });
    expect(config).toMatchObject({
      external_email_enabled: true,
      disable_signup: false, mailer_autoconfirm: false,
      mailer_templates_magic_link_content: "{{ .ConfirmationURL }}",
      mailer_templates_confirmation_content: "{{ .ConfirmationURL }}",
    });
    config.mailer_templates_magic_link_content = "Use {{.Token}} to sign in";
    await expect(setupProject(ref, token, vi.fn())).resolves.toMatchObject({ migrated: false, updatedAuth: false });
    await db.exec("alter table public.sessions disable row level security");
    await expect(setupProject(ref, token, () => true)).rejects.toThrow("matching schema");
    expect(changes).toEqual(["POST /database/migrations", "POST /database/migrations", "POST /database/migrations", "POST /database/migrations", "PATCH /config/auth"]);
  } finally {
    await db.close();
  }
}, 30000);

it("does not send publishable keys to the management service or expose provider details", async () => {
  const service = vi.fn().mockResolvedValue(Response.json({ message: "private data" }, { status: 403 }));
  vi.stubGlobal("fetch", service);
  await expect(setupProject(ref, "sb_publishable_wrong", vi.fn())).rejects.toThrow("personal access token");
  expect(service).not.toHaveBeenCalled();
  await expect(setupProject(ref, token, vi.fn())).rejects.toThrow(/HTTP 403\)\. Check the project and token permissions\.$/);
  expect(service).toHaveBeenCalledOnce();
});

it("does not request any writes for matching tables and built-in email links", async () => {
  const service = vi.fn()
    .mockResolvedValueOnce(Response.json([{ matches_migration: true, assignment_state: "ready", measurement_state: "ready", workout_state: "ready" }]))
    .mockResolvedValueOnce(Response.json({
      external_email_enabled: true, disable_signup: false, mailer_autoconfirm: false,
      mailer_templates_magic_link_content: "{{ .ConfirmationURL }}",
      mailer_templates_confirmation_content: "{{ .ConfirmationURL }}",
    }));
  vi.stubGlobal("fetch", service);
  const confirm = vi.fn();
  await expect(setupProject(ref, token, confirm)).resolves.toMatchObject({ migrated: false, updatedAuth: false });
  expect(confirm).not.toHaveBeenCalled();
  expect(service).toHaveBeenCalledTimes(2);
});

it("explains a rejected Auth change without displaying private provider text", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json([{ matches_migration: true, assignment_state: "ready", measurement_state: "ready", workout_state: "ready" }]))
    .mockResolvedValueOnce(Response.json({ external_email_enabled: true, disable_signup: true }))
    .mockResolvedValueOnce(Response.json({ code: "entitlement_required", message: "private data" }, { status: 400 })));
  await expect(setupProject(ref, token, () => true)).rejects.toThrow(
    "Supabase PATCH /config/auth failed (HTTP 400). Your project plan restricts this change. Check these settings in Supabase Auth: disable_signup.",
  );
});
