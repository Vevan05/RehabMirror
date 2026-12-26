import { afterEach, expect, it, vi } from "vitest";
import { GET as runner } from "../src/app/artwork/runner/route";
import { GET as squat } from "../src/app/artwork/squat/route";

afterEach(() => vi.unstubAllGlobals());

it.each([
  [runner, "https://cdn.pixabay.com/photo/2014/04/03/10/55/runner-311737_1280.png"],
  [squat, "https://cdn.pixabay.com/photo/2014/03/12/00/55/sport-285773_1280.png"],
] as const)("caches the published illustration and only serves image bytes from %s %s", async (GET, source) => {
  const data = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const fetchImage = vi.fn().mockResolvedValue(new Response(data, {
    headers: { "Content-Type": "image/png", "Set-Cookie": "unrelated=1" },
  }));
  vi.stubGlobal("fetch", fetchImage);
  const response = await GET();
  expect(fetchImage).toHaveBeenCalledWith(source,
    expect.objectContaining({ cache: "force-cache", redirect: "error" }));
  expect(response.headers.get("Content-Type")).toBe("image/png");
  expect(response.headers.get("Set-Cookie")).toBeNull();
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(data);
});

it("does not cache failures or pass through a provider error page", async () => {
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(new Response("unexpected response"))
    .mockRejectedValueOnce(new Error("Offline")));
  for (const GET of [squat, runner]) {
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toBe("");
  }
});
