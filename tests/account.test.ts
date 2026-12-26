import { createHash } from "node:crypto";
import { GET as callback } from "../src/app/api/account/callback/route";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as account from "../src/app/api/account/route";
import * as sessions from "../src/app/api/sessions/route";
import { toSessionRow } from "../src/lib/sessions/storage";

const service = vi.fn<typeof fetch>();
const user = { id: "test-user", email: "participant@example.test" };
const result = {
  exerciseId: "bodyweight-squat", startedAt: "2026-12-20T10:00:00.000Z", endedAt: "2026-12-20T10:01:00.000Z",
  reps: 10, activeMs: 45000, averageRepMs: 4500, interruptions: 1, averageConfidence: 0.9,
};

function request(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("https://app.example.test/api/" + path, {
    method, body: JSON.stringify(body),
    headers: {
      cookie: "rehab_access=test-token", "x-rehabmirror": "1", "x-participant": user.id,
      origin: "https://app.example.test", "content-type": "application/json", ...headers,
    },
  });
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

describe("participant authentication", () => {
  it("supports guest use without configuration or with a secret key supplied by mistake", async () => {
    for (const key of ["", "sb_secret_example"]) {
      vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", key);
      expect(await (await account.GET(request("account"))).json()).toEqual({ configured: false, user: null });
      expect((await sessions.POST(request("sessions", "POST", result))).status).toBe(503);
    }
    expect(service).not.toHaveBeenCalled();
  });

  it.each([["login", false], ["signup", true]] as const)(
    "%s requests and verifies a code with the correct account creation setting", async (mode, createUser) => {
      service.mockResolvedValueOnce(Response.json({})).mockResolvedValueOnce(Response.json({
        access_token: "access-value", refresh_token: "refresh-value", expires_in: 3600, user,
      }));
      const send = await account.POST(request("account", "POST", { email: user.email, mode }));
      expect(send.ok).toBe(true);
      const endpoint = new URL(String(service.mock.calls[0][0]));
      expect(endpoint.pathname).toBe("/auth/v1/otp");
      expect(endpoint.searchParams.get("redirect_to")).toBe("https://app.example.test/api/account/callback");
      const verifier = send.cookies.get("rehab_verifier");
      expect(verifier).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/api/account" });
      expect(JSON.parse(String(service.mock.calls[0][1]?.body))).toEqual({
        email: user.email, create_user: createUser, code_challenge_method: "s256",
        code_challenge: createHash("sha256").update(verifier!.value).digest("base64url"),
      });
      expect(await send.json()).toEqual({ sent: true });
      const verified = await account.POST(request("account", "POST", { email: user.email, mode, code: "012345" }));
      expect(JSON.parse(String(service.mock.calls[1][1]?.body))).toEqual({ email: user.email, token: "012345", type: "email" });
      expect(await verified.json()).toEqual({ user });
      expect(verified.cookies.get("rehab_access")).toMatchObject({
        value: "access-value", path: "/api", httpOnly: true, secure: true, maxAge: 3600,
      });
      expect(verified.headers.get("cache-control")).toContain("no-store");
    },
  );

  it("exchanges the emailed code with the browser verifier and returns to the tracker", async () => {
    service.mockResolvedValueOnce(Response.json({ access_token: "access-value", expires_in: 3600, user }));
    const response = await callback(request("account/callback?code=single-use&next=https://other.test", "GET",
      undefined, { cookie: "rehab_verifier=my-verifier" }));
    expect(service.mock.calls[0][0]).toMatch(/token\?grant_type=pkce$/);
    expect(JSON.parse(String(service.mock.calls[0][1]?.body))).toEqual({
      auth_code: "single-use", code_verifier: "my-verifier",
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/tracker");
    expect(response.cookies.get("rehab_access")).toMatchObject({ value: "access-value", httpOnly: true });
    expect(response.cookies.get("rehab_verifier")?.maxAge).toBe(0);
  });

  it("rejects missing, cross-browser and expired links without creating a session", async () => {
    for (const path of ["account/callback", "account/callback?code=elsewhere"]) {
      expect((await callback(request(path))).headers.get("location")).toBe("/login?link=invalid");
    }
    expect(service).not.toHaveBeenCalled();
    service.mockResolvedValueOnce(Response.json({ error: "expired" }, { status: 400 }));
    const response = await callback(request("account/callback?code=stale", "GET", undefined, {
      cookie: "rehab_verifier=my-verifier",
    }));
    expect(response.headers.get("location")).toBe("/login?link=invalid");
    expect(response.cookies.getAll()).toHaveLength(0);
  });

  it("rejects foreign origins, malformed codes and missing write headers", async () => {
    expect((await account.POST(request("account", "POST", { email: user.email }, { origin: "https://foreign.test" }))).status).toBe(403);
    expect((await account.POST(request("account", "POST", { email: user.email, code: "" }))).status).toBe(400);
    expect((await account.POST(request("account", "POST", { email: user.email, mode: "other" }))).status).toBe(400);
    expect((await account.DELETE(request("account", "DELETE", undefined, { "x-rehabmirror": "" }))).status).toBe(403);
    expect(service).not.toHaveBeenCalled();
  });

  it("accepts same-origin writes when Next.js normalizes a loopback address", async () => {
    const local = new NextRequest("http://127.0.0.1:3000/api/account", {
      method: "DELETE",
      headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000", "x-rehabmirror": "1" },
    });
    expect((await account.DELETE(local)).ok).toBe(true);
  });

  it("restores the account and clears the local cookie even when logout is offline", async () => {
    service.mockResolvedValueOnce(Response.json(user)).mockRejectedValueOnce(new Error("offline"));
    expect(await (await account.GET(request("account"))).json()).toEqual({ configured: true, user });
    const reply = await account.DELETE(request("account", "DELETE"));
    expect(reply.cookies.get("rehab_access")?.maxAge).toBe(0);
  });

  it.each([
    ["email_address_not_authorized", 403, "SMTP"],
    ["otp_disabled", 503, "Auth settings"],
    ["signup_disabled", 503, "Auth settings"],
  ] as const)("reports the email setup issue %s without leaking provider details", async (code, status, hint) => {
    service.mockResolvedValueOnce(Response.json({ code, message: "private detail" }, { status: 400 }));
    const response = await account.POST(request("account", "POST", { email: user.email, mode: "signup" }));
    expect(response.status).toBe(status);
    const body = await response.text();
    expect(body).toContain(hint);
    expect(body).not.toContain("private detail");
    expect(response.cookies.getAll()).toHaveLength(0);
  });

  it("reports invalid codes without exposing provider messages or creating a cookie", async () => {
    service.mockResolvedValueOnce(Response.json({ message: "private detail" }, { status: 403 }));
    const response = await account.POST(request("account", "POST", { email: user.email, code: "123456" }));
    expect(response.status).toBe(400);
    expect(response.cookies.getAll()).toHaveLength(0);
    expect(await response.text()).not.toContain("private detail");
  });
});

describe("session API", () => {
  const second = { ...result, startedAt: "2026-12-20T10:02:00.000Z", endedAt: "2026-12-20T10:03:00.000Z" };
  it("saves a workout as one private, retryable batch of sanitized sets", async () => {
    service.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(new Response(null, { status: 201 }));
    const saved = await sessions.POST(request("sessions", "POST", {
      sets: [{ ...result, participant_id: "other", landmarks: [1] }, { ...second, assignment_id: "other" }],
    }));
    expect(saved.ok).toBe(true);
    expect(service).toHaveBeenCalledTimes(2);
    const [url, options] = service.mock.calls[1];
    expect(url).toContain("on_conflict=participant_id,started_at,exercise_id");
    expect(options?.headers).toMatchObject({ Prefer: "resolution=ignore-duplicates,return=minimal" });
    expect(JSON.parse(String(options?.body))).toEqual([result, second].map(set => ({
      ...toSessionRow(set), workout_started_at: result.startedAt, measurements: null,
    })));
  });

  it("rejects the entire workout before storage for invalid, overlapping or assigned sets", async () => {
    for (const body of [
      { sets: [] }, { sets: [result, null] }, { sets: [result, result] },
      { sets: [result, { ...second, reps: -1 }] }, { sets: [second, result] },
      { sets: [{ ...result, assignmentId: "task" }] }, { sets: [result], assignmentId: "task" },
      { sets: Array(11).fill(result) },
    ]) {
      service.mockResolvedValueOnce(Response.json(user));
      expect((await sessions.POST(request("sessions", "POST", body))).status).toBe(400);
    }
    expect(service.mock.calls.every(([url]) => String(url).endsWith("/auth/v1/user"))).toBe(true);
  });

  it("refuses missing, expired or switched accounts before accessing storage", async () => {
    expect((await sessions.GET(request("sessions", "GET", undefined, { cookie: "" }))).status).toBe(401);
    service.mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ ...user, id: "other" }));
    expect((await sessions.GET(request("sessions"))).status).toBe(401);
    expect((await sessions.POST(request("sessions", "POST", result))).status).toBe(401);
    expect(service).toHaveBeenCalledTimes(2);
    expect(service.mock.calls.every(([url]) => String(url).endsWith("/auth/v1/user"))).toBe(true);
  });

  it("forwards only allowed summary fields and the authenticated token", async () => {
    service.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(new Response(null, { status: 201 }));
    const saved = await sessions.POST(request("sessions", "POST", {
      ...result, participant_id: "forged", landmarks: [1, 2], video: "forbidden",
    }));
    expect(saved.ok).toBe(true);
    const [url, options] = service.mock.calls[1];
    expect(url).toContain("on_conflict=participant_id,started_at,exercise_id");
    expect(options?.headers).toMatchObject({
      Authorization: "Bearer test-token", apikey: "sb_publishable_test", Prefer: expect.stringContaining("ignore-duplicates"),
    });
    expect(JSON.parse(String(options?.body))).toEqual({
      exercise_id: "bodyweight-squat", started_at: result.startedAt, ended_at: result.endedAt,
      active_ms: 45000, reps: 10, interruptions: 1, average_confidence: 0.9,
    });
  });

  it("returns a whole workout at a page boundary and keeps a single free session separate", async () => {
    const sets = [0, 1, 2].map(index => ({ ...toSessionRow(result), id: "set" + index, reps: 3, active_ms: 12000 }));
    const free = { planned: false, sets: [{ ...toSessionRow(result), id: "free" }] };
    const rows = [...Array(19).fill(free), { planned: true, sets }, free];
    service.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(Response.json(rows));
    const response = await sessions.GET(request("sessions?page=0"));
    const history = await response.json();
    expect(service.mock.calls[1][0]).toContain("/rest/v1/session_history?");
    expect(history.sessions).toHaveLength(20);
    expect(history.sessions.at(-1)).toMatchObject({
      id: "set0", activeMs: 36000, reps: 9, sets: [{ id: "set0" }, { id: "set1" }, { id: "set2" }],
    });
    expect(history.previous).toEqual({ ...result, id: "free" });
    expect(history.more).toBe(true);
  });

  it("reopens saved measurements in newest-first pages and derives pace on read", async () => {
    const rows = Array.from({ length: 21 }, (_, id) => ({ ...toSessionRow(result), id: String(id), reps: id }));
    service.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(Response.json(rows.map(set => ({ planned: false, sets: [set] }))));
    const response = await sessions.GET(request("sessions?page=1"));
    const history = await response.json();
    expect(history.more).toBe(true);
    expect(history.sessions).toHaveLength(20);
    expect(history.previous.id).toBe("20");
    expect(history.sessions[0].averageRepMs).toBeNull();
    expect(history.sessions[10]).toEqual({ ...result, id: "10" });
    expect(service.mock.calls[1][0]).toContain("participant_id=eq." + user.id);
    expect(service.mock.calls[1][0]).toContain("order=started_at.desc&limit=21&offset=20");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("rejects invalid summaries", async () => {
    for (const patch of [
      { reps: -1 }, { reps: 1.5 }, { exerciseId: "other" }, { activeMs: 80000 }, { averageConfidence: 90 },
      { startedAt: "2026-02-31T10:00:00.000Z" }, { endedAt: result.startedAt }, { interruptions: null },
    ]) expect(toSessionRow({ ...result, ...patch })).toBeNull();
    service.mockResolvedValueOnce(Response.json(user));
    expect((await sessions.POST(request("sessions", "POST", {}))).status).toBe(400);
    expect(service).toHaveBeenCalledOnce();
  });

  it("never reports success if the database refuses a save", async () => {
    service.mockResolvedValueOnce(Response.json(user)).mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await sessions.POST(request("sessions", "POST", result))).ok).toBe(false);
  });
});
