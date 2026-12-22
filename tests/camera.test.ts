import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openCamera, type CameraState, type FrameHandler } from "../src/lib/camera";

function session() {
  const track = { readyState: "live", stop: vi.fn(), onended: () => {} };
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  const frame = { width: 1280, height: 720, close: vi.fn() };
  const bitmap = vi.fn().mockResolvedValue(frame);
  const animate = vi.fn();
  const video = { play: vi.fn(), readyState: 4, currentTime: 1 } as unknown as HTMLVideoElement;
  const canvas = { getContext: () => ({ clearRect: vi.fn() }) } as unknown as HTMLCanvasElement;
  const worker = {
    terminate: vi.fn(), postMessage: vi.fn(),
    onmessage: vi.fn(), onerror: vi.fn(),
  };
  const createWorker = vi.fn(function () { return worker; });
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("Worker", createWorker);
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("requestAnimationFrame", animate);
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("createImageBitmap", bitmap);
  vi.stubGlobal("window", globalThis);
  const publish = vi.fn<(state: CameraState) => void>();
  const onFrame = vi.fn<FrameHandler>();
  const start = () => openCamera(video, canvas, publish, onFrame);
  return { onFrame, track, getUserMedia, video, canvas, createWorker, worker, start, publish, animate, frame, bitmap };
}

describe("camera lifecycle", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    ["NotAllowedError", "blocked"],
    ["NotFoundError", "No camera"],
    ["NotReadableError", "in use"],
  ])("explains %s without starting inference", async (name, expected) => {
    const s = session();
    s.getUserMedia.mockRejectedValue(new DOMException("error", name));
    s.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.publish).toHaveBeenLastCalledWith({ status: "error", message: expect.stringContaining(expected) });
    expect(s.createWorker).not.toHaveBeenCalled();
  });

  it("stops a late permission grant and never attaches the stream", async () => {
    const s = session();
    const stop = s.start();
    stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.video.play).not.toHaveBeenCalled();
    expect(s.publish).toHaveBeenCalledTimes(1);
  });

  it("requests video only, transfers one frame at a time and ignores repeated frames", async () => {
    const s = session();
    const stop = s.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(s.getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false }));
    s.worker.onmessage({ data: { type: "ready" } });
    await s.animate.mock.calls[0][0](100);
    expect(s.worker.postMessage).toHaveBeenCalledWith({ frame: s.frame, timestamp: 100 }, [s.frame]);
    expect(s.canvas.width).toBe(1280);
    expect(s.animate).toHaveBeenCalledOnce();
    s.worker.onmessage({ data: { type: "pose", points: [] } });
    expect(s.publish).toHaveBeenLastCalledWith({ status: "live", pose: expect.objectContaining({ state: "missing" }) });
    await s.animate.mock.calls[1][0](120);
    expect(s.bitmap).toHaveBeenCalledOnce();
    stop();
    stop();
    expect(s.video.srcObject).toBeNull();
    expect(s.worker.terminate).toHaveBeenCalledOnce();
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("delivers every capture to the exercise even when the React status is throttled", async () => {
    const s = session();
    const stop = s.start();
    await vi.advanceTimersByTimeAsync(0);
    s.worker.onmessage({ data: { type: "ready" } });
    for (let i = 0; i < 3; i++) {
      s.video.currentTime += 0.04;
      await s.animate.mock.calls[i][0](100 + i * 40);
      s.worker.onmessage({ data: { type: "pose", points: [] } });
    }
    expect(s.onFrame.mock.calls.map(([frame]) => frame.timestamp)).toEqual([100, 140, 180]);
    expect(s.onFrame.mock.calls[0][0]).toMatchObject({
      width: 1280, height: 720, pose: { state: "missing" },
    });
    expect(s.publish.mock.calls.filter(([state]) => state.status === "live")).toHaveLength(1);
    stop();
    s.worker.onmessage({ data: { type: "pose", points: [] } });
    expect(s.onFrame).toHaveBeenCalledTimes(3);
  });

  it("ignores suspended frames in a hidden tab and detects a real stall on return", async () => {
    const s = session();
    const page = Object.assign(new EventTarget(), { hidden: false });
    Object.defineProperty(s.video, "ownerDocument", { value: page });
    s.start();
    await vi.advanceTimersByTimeAsync(0);
    s.worker.onmessage({ data: { type: "ready" } });
    page.hidden = true;
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(20000);
    expect(s.track.stop).not.toHaveBeenCalled();
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(8001);
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: "error" }));
  });

  it("closes a bitmap that arrives after stop", async () => {
    const s = session();
    const stop = s.start();
    await vi.advanceTimersByTimeAsync(0);
    s.worker.onmessage({ data: { type: "ready" } });
    const pending = s.animate.mock.calls[0][0](100);
    stop();
    await pending;
    expect(s.frame.close).toHaveBeenCalledOnce();
    expect(s.worker.postMessage).not.toHaveBeenCalled();
  });

  it("releases an untransferred frame if the worker rejects it", async () => {
    const s = session();
    s.start();
    await vi.advanceTimersByTimeAsync(0);
    s.worker.onmessage({ data: { type: "ready" } });
    s.worker.postMessage.mockImplementation(() => { throw new DOMException("Transfer failed"); });
    await s.animate.mock.calls[0][0](100);
    expect(s.frame.close).toHaveBeenCalledOnce();
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.worker.terminate).toHaveBeenCalledOnce();
  });

  it.each(["disconnect", "model error", "timeout"])("cleans up on %s", async cause => {
    const s = session();
    s.start();
    await vi.advanceTimersByTimeAsync(0);
    if (cause === "disconnect") s.track.onended();
    if (cause === "model error") s.worker.onmessage({ data: { type: "error" } });
    if (cause === "timeout") await vi.advanceTimersByTimeAsync(45001);
    expect(s.publish).toHaveBeenLastCalledWith(expect.objectContaining({ status: "error" }));
    expect(s.worker.terminate).toHaveBeenCalledOnce();
    expect(s.track.stop).toHaveBeenCalledOnce();
    expect(s.video.srcObject).toBeNull();
  });
});
