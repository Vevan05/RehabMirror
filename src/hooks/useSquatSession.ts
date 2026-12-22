import { useCallback, useEffect, useRef, useState } from "react";
import { drawAngle } from "../lib/pose/draw";
import { createSquatSession, type SessionView } from "../lib/sessions/squatSession";
import { useCamera } from "./useCamera";

const initialView = createSquatSession(0).snapshot(0);

export function useSquatSession() {
  const session = useRef<ReturnType<typeof createSquatSession> | null>(null);
  const [view, setView] = useState(initialView);
  const lastDisplay = useRef({ time: 0, view: initialView });

  const publish = useCallback((next: SessionView, now: number) => {
    lastDisplay.current = { time: now, view: next };
    setView(next);
  }, []);

  const closeSession = useCallback(() => {
    const now = performance.now();
    const current = session.current;
    if (!current) return;
    current.finish(now);
    const final = current.snapshot(now);
    publish(final.result ? final : initialView, now);
    session.current = null;
  }, [publish]);

  const camera = useCamera((frame, canvas) => {
    const current = session.current;
    if (!current) return;
    current.observe(frame);
    const now = performance.now();
    const next = current.snapshot(now);
    if (next.angle !== null && frame.pose.state === "tracking") {
      drawAngle(canvas, frame.points[frame.pose.indices[1]], next.angle);
    }
    const { time, view: last } = lastDisplay.current;
    if (next.phase !== last.phase || next.status !== last.status || next.cue !== last.cue ||
        next.reps !== last.reps || now - time >= 150) publish(next, now);
  }, closeSession);

  function reset() {
    session.current = createSquatSession(performance.timeOrigin);
    publish(initialView, performance.now());
  }

  function startCamera() {
    reset();
    camera.start();
  }

  const act = useCallback((action: "arm" | "pause") => {
    const current = session.current;
    if (!current) return;
    const now = performance.now();
    current[action](now);
    publish(current.snapshot(now), now);
  }, [publish]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.hidden) act("pause");
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [act]);

  return {
    ...camera, start: startCamera, view, reset,
    arm: () => act("arm"), pause: () => act("pause"),
  };
}
