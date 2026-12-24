import { afterEach, expect, it, vi } from "vitest";
import { setupGmail } from "../scripts/gmail-smtp.mjs";

const ref = "abcdefghijklmnopqrst";
const token = "sbp_test";
const email = "sender@gmail.com";
const password = "abcd efgh ijkl mnop";
const configure = (confirm = () => true) => setupGmail(ref, token, email, password, confirm);

afterEach(() => vi.unstubAllGlobals());

function mockAuth(initial = {}, onWrite = () => {}) {
  const config = { external_email_enabled: true, rate_limit_email_sent: 2, ...initial };
  const writes = [];
  const methods = [];
  vi.stubGlobal("fetch", async (url, options) => {
    expect(url).toBe("https://api.supabase.com/v1/projects/" + ref + "/config/auth");
    expect(options.headers.Authorization).toBe("Bearer " + token);
    expect(options.redirect).toBe("error");
    methods.push(options.method);
    if (options.method === "GET") return Response.json(config);
    expect(options.method).toBe("PATCH");
    const body = JSON.parse(options.body);
    writes.push(body);
    const failure = onWrite(body, writes.length);
    if (failure) return failure;
    Object.assign(config, body, { smtp_pass: "masked" });
    return Response.json({});
  });
  return { methods, writes, config };
}

it("verifies SMTP before enabling sign-in and confirmation codes without changing OTP length", async () => {
  const { methods, writes, config } = mockAuth({ mailer_otp_length: 8 });
  const confirm = vi.fn(() => true);
  await setupGmail(ref, token, " Sender@GMAIL.com ", password, confirm);
  expect(confirm).toHaveBeenCalledWith({ sender: email, replaceSmtp: false, limit: 30 });
  expect(methods).toEqual(["GET", "PATCH", "GET", "PATCH", "GET"]);
  expect(writes[0]).toEqual({
    smtp_host: "smtp.gmail.com", smtp_port: "587", smtp_user: email, smtp_admin_email: email,
    smtp_sender_name: "RehabMirror", smtp_pass: "abcdefghijklmnop",
  });
  expect(writes[1]).not.toHaveProperty("smtp_pass");
  expect(config.rate_limit_email_sent).toBe(30);
  expect(config.mailer_otp_length).toBe(8);
  for (const kind of ["magic_link", "confirmation"]) {
    const template = config["mailer_templates_" + kind + "_content"];
    expect(template).toContain("{{ .Token }}");
    expect(template).not.toMatch(/ConfirmationURL|href|abcdefghijklmnop/);
    expect(config["mailer_subjects_" + kind]).toContain("RehabMirror");
  }
  // A second run can rotate the password without rewriting matching templates.
  await setupGmail(ref, token, email, "ponmlkjihgfedcba", () => true);
  expect(writes).toHaveLength(3);
  expect(writes[2].smtp_pass).toBe("ponmlkjihgfedcba");
});

it("preserves custom limits and warns about an existing sender", async () => {
  const { writes } = mockAuth({ smtp_host: "mail.example.org", rate_limit_email_sent: 12 });
  const confirm = vi.fn(() => true);
  await configure(confirm);
  expect(confirm).toHaveBeenCalledWith({ sender: email, replaceSmtp: true, limit: undefined });
  expect(writes[1]).not.toHaveProperty("rate_limit_email_sent");
});

it("validates credentials before contact and supports cancellation before writes", async () => {
  const { methods } = mockAuth();
  await expect(setupGmail(ref, token, "bad", password, vi.fn())).rejects.toThrow("@gmail.com");
  await expect(setupGmail(ref, token, email, "too short", vi.fn())).rejects.toThrow("App Password");
  await expect(setupGmail(ref, "sb_publishable_example", email, password, vi.fn())).rejects.toThrow("personal access token");
  expect(methods).toEqual([]);
  await expect(configure(() => false)).rejects.toThrow("Cancelled");
  expect(methods).toEqual(["GET"]);
});

it("stops if email login is disabled", async () => {
  const { writes } = mockAuth({ external_email_magic_link_disabled: true });
  await expect(configure()).rejects.toThrow("supabase:setup");
  expect(writes).toEqual([]);
});

it("does not edit templates if SMTP was rejected or could not be verified", async () => {
  const { writes } = mockAuth({}, () => Response.json({ message: "secret" }, { status: 400 }));
  await expect(configure()).rejects.toThrow(/^Supabase PATCH .*HTTP 400\)\. Check these settings in Supabase Auth: [a-z_, ]+\.$/);
  expect(writes).toHaveLength(1);
  const retry = mockAuth({}, () => Response.json({}));
  await expect(configure()).rejects.toThrow("Stopped before editing templates");
  expect(retry.writes).toHaveLength(1);
});

it("reports a partial update without displaying the provider response or credentials", async () => {
  mockAuth({}, (_, i) => i === 2 ? Response.json({ message: password + token }, { status: 403 }) : null);
  await expect(configure()).rejects.toThrow(
    /^Supabase accepted the SMTP update\. Check Auth settings before retrying\. Supabase PATCH \/config\/auth failed \(HTTP 403\)\. Check the project and token permissions\.$/,
  );
});

it("detects a template write that returned success without saving", async () => {
  mockAuth({}, (_, i) => i === 2 ? Response.json({}) : null);
  await expect(configure()).rejects.toThrow("Could not verify the sender, email templates or rate limit");
});
