// Public, signed-out requests only. This check never sends an email or saves a session.
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { modelFile, modelSha256 } from "./pose-model.mjs";

export async function checkDeployment(address) {
  if (!address) throw new Error("Use npm run smoke -- https://your-deployment.example");
  const url = new URL(address);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Expected an HTTPS site origin or localhost without a path or credentials.");
  }

  async function request(path, status = 200) {
    const response = await fetch(new URL(path, url), {
      redirect: "manual", credentials: "omit", signal: AbortSignal.timeout(30000),
    });
    assert.equal(response.status, status, path + " returned HTTP " + response.status + ", expected " + status);
    return response;
  }

  for (const path of ["/", "/privacy", "/login", "/signup", "/tracker", "/dashboard"]) {
    const page = await request(path);
    assert.match(page.headers.get("content-type") ?? "", /text\/html/);
    assert.match(page.headers.get("permissions-policy") ?? "", /camera=\(self\)/);
    await page.body?.cancel();
  }
  const account = await request("/api/account");
  assert.match(account.headers.get("cache-control") ?? "", /no-store/);
  const state = await account.json();
  assert.equal(state.user, null);
  assert.equal(typeof state.configured, "boolean");
  if (!local && !state.configured) throw new Error("Guest mode only. Check production Supabase environment variables.");
  for (const path of ["/api/sessions", "/api/assignments"]) {
    const denied = await request(path, state.configured ? 401 : 503);
    assert.match(denied.headers.get("cache-control") ?? "", /no-store/);
    await denied.body?.cancel();
  }
  for (const path of ["/pose-worker.js", "/mediapipe/vision_bundle.mjs"]) {
    const script = await request(path);
    assert.match(script.headers.get("content-type") ?? "", /javascript/);
    await script.body?.cancel();
  }
  const wasm = await request("/mediapipe/wasm/vision_wasm_internal.wasm");
  assert.match(wasm.headers.get("content-type") ?? "", /application\/wasm/);
  await wasm.body?.cancel();
  const model = await request("/mediapipe/" + modelFile);
  const digest = createHash("sha256").update(new Uint8Array(await model.arrayBuffer())).digest("hex");
  assert.equal(digest, modelSha256, "Unexpected deployed pose model");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  checkDeployment(process.argv[2] || process.env.APP_URL).then(() => {
    console.log("Pages, camera policy, signed-out access and tracking assets passed.");
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
