import { assessPose, type Assessment, type Landmark, type PoseFrame, type Side } from "./pose/tracking";
import { drawPose } from "./pose/draw";

export type FrameHandler = (frame: PoseFrame, canvas: HTMLCanvasElement) => void;

export type CameraState =
  | { status: "off" | "requesting" | "loading" }
  | { status: "live"; pose: Assessment }
  | { status: "error"; message: string };

type Reply = { type: "ready" | "error" } | { type: "pose"; points: Landmark[] };

function cameraMessage(error: unknown) {
  switch (error instanceof Error ? error.name : "") {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access was blocked. Allow camera access in your browser’s site settings and try again.";
    case "NotFoundError":
      return "No camera found. Connect a webcam and try again.";
    case "NotReadableError":
      return "The camera may be in use. Close other camera apps and try again.";
    default:
      return "The camera could not start. Check your device and try again.";
  }
}

// A session owns its resources even while permission or a frame is pending.
export function openCamera(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  publish: (state: CameraState) => void,
  onFrame?: FrameHandler,
) {
  let stopped = false;
  let stream: MediaStream | undefined;
  let worker: Worker | undefined;
  let animation = 0;
  let timeout: ReturnType<typeof setTimeout>;
  let previous: Side | undefined;
  let lastTime = -1;
  let capturedAt = 0;
  let lastUpdate = -Infinity;
  let lastState: Assessment["state"] | undefined;

  function dispose() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timeout);
    video.ownerDocument?.removeEventListener("visibilitychange", watchFrames);
    cancelAnimationFrame(animation);
    worker?.terminate();
    stream?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
  }

  function fail(message: string) {
    if (stopped) return;
    dispose();
    publish({ status: "error", message });
  }

  function watchdog(ms: number, message: string) {
    clearTimeout(timeout);
    timeout = setTimeout(() => fail(message), ms);
  }

  const modelError = "Pose tracking could not start. Check your connection and WebGL support, then try again.";
  const lostCamera = "Camera feed interrupted. Check your webcam and try again.";

  // Hidden tabs suspend animation frames. Restart the stall timeout on return.
  function watchFrames() {
    clearTimeout(timeout);
    if (!stopped && !video.ownerDocument?.hidden) watchdog(8000, lostCamera);
  }

  // Only request another frame once the worker has answered. Never queue stale poses.
  async function sendFrame(now: number) {
    if (stopped || !worker) return;
    if (video.readyState < 2 || video.currentTime === lastTime) {
      animation = requestAnimationFrame(sendFrame);
      return;
    }
    lastTime = video.currentTime;
    let frame: ImageBitmap | undefined;
    try {
      frame = await createImageBitmap(video);
      if (stopped) {
        frame.close();
        return;
      }
      if (canvas.width !== frame.width || canvas.height !== frame.height) {
        canvas.width = frame.width;
        canvas.height = frame.height;
      }
      capturedAt = now;
      worker.postMessage({ frame, timestamp: now }, [frame]);
    } catch {
      frame?.close();
      fail(lostCamera);
    }
  }

  function receive({ data }: MessageEvent<Reply>) {
    if (stopped) return;
    if (data.type === "error") return fail(modelError);
    if (data.type === "pose") {
      const pose = assessPose(data.points, previous);
      previous = pose.state === "tracking" ? pose.side : undefined;
      try {
        drawPose(canvas, data.points, pose);
        // One frame is in flight, so its capture timestamp still belongs to this result.
        onFrame?.({
          points: data.points, pose, width: canvas.width, height: canvas.height, timestamp: capturedAt,
        }, canvas);
      } catch {
        return fail("Unable to process the pose. Restart the camera and try again.");
      }
      const now = performance.now();
      if (lastState !== pose.state || now - lastUpdate >= 150) {
        publish({ status: "live", pose });
        lastState = pose.state;
        lastUpdate = now;
      }
    }
    if (data.type === "ready") video.ownerDocument?.addEventListener("visibilitychange", watchFrames);
    watchFrames();
    animation = requestAnimationFrame(sendFrame);
  }

  async function start() {
    publish({ status: "requesting" });
    if (!navigator.mediaDevices?.getUserMedia) {
      return fail("Use a browser with webcam support over HTTPS or localhost.");
    }
    if (!window.Worker || !window.createImageBitmap || !window.OffscreenCanvas) {
      return fail("This browser lacks support for pose tracking. Try a recent version of Chrome.");
    }
    try {
      const acquired = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (stopped) {
        acquired.getTracks().forEach(track => track.stop());
        return;
      }
      stream = acquired;
      const track = stream.getVideoTracks()[0];
      if (!track || track.readyState === "ended") return fail(lostCamera);
      track.onended = () => fail(lostCamera);
      publish({ status: "loading" });
      watchdog(15000, lostCamera);
      video.srcObject = stream;
      await video.play();
    } catch (error) {
      return fail(cameraMessage(error));
    }
    if (stopped) return;
    try {
      watchdog(45000, modelError);
      worker = new Worker("/pose-worker.js");
      worker.onmessage = receive;
      worker.onerror = worker.onmessageerror = () => fail(modelError);
    } catch {
      fail(modelError);
    }
  }

  void start();
  return dispose;
}
