import { afterEach, expect, it, vi } from "vitest";
import { checkDeployment } from "../scripts/check-deployment.mjs";

vi.mock("../scripts/pose-model.mjs", async () => {
  const { createHash } = await import("node:crypto");
  return { modelFile: "test.task", modelSha256: createHash("sha256").update("model").digest("hex") };
});

afterEach(() => vi.unstubAllGlobals());

function simulate({ configured = true, model = "model", accessible = false } = {}) {
  const handler = vi.fn(async (url, options) => {
    expect(options.credentials).toBe("omit");
    expect(options.redirect).toBe("manual");
    expect(options.method ?? "GET").toBe("GET");
    const path = url.pathname;
    if (path.startsWith("/api/")) {
      const status = path === "/api/account" || accessible ? 200 : configured ? 401 : 503;
      return Response.json({ configured, user: null }, { status, headers: { "Cache-Control": "private, no-store" } });
    }
    if (path.endsWith(".task")) return new Response(model);
    const mime = path.endsWith(".wasm") ? "application/wasm" : path.endsWith("js") ? "text/javascript" : "text/html";
    return new Response("", { headers: { "Content-Type": mime, "Permissions-Policy": "camera=(self)" } });
  });
  vi.stubGlobal("fetch", handler);
  return handler;
}

it("checks pages, signed-out routes and tracking assets without writing anything", async () => {
  const handler = simulate();
  await checkDeployment("https://release.example");
  expect(handler.mock.calls.map(([url]) => url.pathname)).toEqual(expect.arrayContaining([
    "/privacy", "/tracker", "/api/sessions", "/api/assignments", "/pose-worker.js", "/mediapipe/test.task",
  ]));
});

it("rejects public API access, damaged model files and a guest-only production deployment", async () => {
  simulate({ accessible: true });
  await expect(checkDeployment("https://release.example")).rejects.toThrow("/api/sessions");
  simulate({ model: "wrong" });
  await expect(checkDeployment("https://release.example")).rejects.toThrow("Unexpected deployed pose model");
  simulate({ configured: false });
  await expect(checkDeployment("https://release.example")).rejects.toThrow("Guest mode only");
  await checkDeployment("http://127.0.0.1:3000");
});
