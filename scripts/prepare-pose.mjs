import { existsSync } from "node:fs";
import { cp, mkdir, writeFile, rename } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const sdk = dirname(fileURLToPath(import.meta.resolve("@mediapipe/tasks-vision")));
const target = "public/mediapipe";
await mkdir(target, { recursive: true });
for (const asset of ["vision_bundle.mjs", "wasm"]) {
  await cp(join(sdk, asset), join(target, asset), { recursive: true });
}

// Fetch only during setup. A participant's browser contacts just the app origin.
const model = join(target, "pose_landmarker_lite_v1.task");
if (!existsSync(model)) {
  const response = await fetch(
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    { signal: AbortSignal.timeout(90_000) },
  );
  if (!response.ok) throw new Error(`Pose model download failed (HTTP ${response.status})`);
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.length < 1_000_000) throw new Error("Incomplete pose model download");
  await writeFile(model + ".tmp", data);
  await rename(model + ".tmp", model);
}
