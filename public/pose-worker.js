// Classic worker so MediaPipe's WASM loader can use importScripts.
async function initialize() {
  const { FilesetResolver, PoseLandmarker } = await import("/mediapipe/vision_bundle.mjs");
  const files = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
  const detector = await PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: "/mediapipe/pose_landmarker_lite_v1.task" },
    runningMode: "VIDEO",
    numPoses: 1,
  });

  self.onmessage = ({ data: { frame, timestamp } }) => {
    try {
      const result = detector.detectForVideo(frame, timestamp);
      self.postMessage({ type: "pose", points: result.landmarks[0] ?? [] });
    } catch {
      self.postMessage({ type: "error" });
    } finally {
      frame.close();
    }
  };
  self.postMessage({ type: "ready" });
}

initialize().catch(() => self.postMessage({ type: "error" }));
