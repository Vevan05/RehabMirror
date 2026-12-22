import { useCallback, useEffect, useRef, useState } from "react";
import { openCamera, type CameraState, type FrameHandler } from "../lib/camera";

export function useCamera(onFrame?: FrameHandler, onClosed?: () => void) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const dispose = useRef<(() => void) | null>(null);
  const [state, setState] = useState<CameraState>({ status: "off" });

  const stop = useCallback(() => {
    if (dispose.current) onClosed?.();
    dispose.current?.();
    dispose.current = null;
    setState({ status: "off" });
  }, [onClosed]);

  function start() {
    if (!video.current || !canvas.current) return;
    dispose.current?.();
    dispose.current = openCamera(video.current, canvas.current, next => {
      if (next.status === "error") onClosed?.();
      setState(next);
    }, onFrame);
  }

  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      dispose.current?.();
    };
  }, [stop]);

  return { state, start, stop, video, canvas };
}
