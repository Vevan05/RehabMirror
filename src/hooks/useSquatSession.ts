import { useCallback, useEffect, useRef, useState } from "react";
import { drawAngle } from "../lib/pose/draw";
import { createSquatSession } from "../lib/sessions/squatSession";
import { createWorkout, type WorkoutPlan } from "../lib/sessions/workout";
import { useCamera } from "./useCamera";

function createSquatWorkout(origin: number, plan: WorkoutPlan | null) {
  return createWorkout(() => createSquatSession(origin), plan);
}

const initialView = createSquatWorkout(0, null).snapshot(0);
export type WorkoutView = typeof initialView;

export function useSquatSession() {
  const session = useRef<ReturnType<typeof createSquatWorkout> | null>(null);
  const [view, setView] = useState(initialView);
  const lastDisplay = useRef({ time: 0, view: initialView });

  const publish = useCallback((next: WorkoutView, now: number) => {
    lastDisplay.current = { time: now, view: next };
    setView(next);
  }, []);

  const closeSession = useCallback(() => {
    const now = performance.now();
    const current = session.current;
    if (!current) return;
    current.finish(now);
    const final = current.snapshot(now);
    publish(final.sets.length ? final : initialView, now);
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
    if (next.done || next.interval !== last.interval || next.seconds !== last.seconds ||
        next.phase !== last.phase || next.status !== last.status || next.cue !== last.cue ||
        next.reps !== last.reps || now - time >= 150) publish(next, now);
  }, closeSession);

  const { stop } = camera;
  useEffect(() => {
    if (view.done && camera.state.status === "live") stop();
  }, [view.done, camera.state.status, stop]);

  function start(plan: WorkoutPlan | null) {
    session.current = createSquatWorkout(performance.timeOrigin, plan);
    const now = performance.now();
    publish(session.current.snapshot(now), now);
    camera.start();
  }

  const act = useCallback((action: "arm" | "pause" | "skipRest" | "resetSet") => {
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
    ...camera, start, view, reset: () => act("resetSet"), skipRest: () => act("skipRest"),
    arm: () => act("arm"), pause: () => act("pause"),
    again: () => { stop(); publish(initialView, performance.now()); },
  };
}
