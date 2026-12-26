import { modelFile, modelSha256 } from "./pose-model.mjs";
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, writeFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

const sdk = dirname(fileURLToPath(import.meta.resolve("@mediapipe/tasks-vision")));
const target = "public/mediapipe";
await mkdir(target, { recursive: true });
for (const asset of ["vision_bundle.mjs", "wasm"]) {
  await cp(join(sdk, asset), join(target, asset), { recursive: true });
}

// Check cached and downloaded bytes against the same versioned model.
const model = join(target, modelFile);
const source = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const valid = data => data && createHash("sha256").update(data).digest("hex") === modelSha256;

async function download() {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(source, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error("Pose model download failed (HTTP " + response.status + ")");
      const data = new Uint8Array(await response.arrayBuffer());
      if (!valid(data)) throw new Error("Pose model checksum mismatch. Check the pinned model version.");
      return data;
    } catch (error) {
      if (attempt === 3) throw error;
      await wait(1000 * attempt);
    }
  }
}

const cached = await readFile(model).catch(error => {
  if (error.code !== "ENOENT") throw error;
});
if (!valid(cached)) {
  const data = await download();
  const temporary = model + "." + process.pid + ".tmp";
  try {
    await writeFile(temporary, data);
    await rename(temporary, model);
  } finally {
    await rm(temporary, { force: true });
  }
}
