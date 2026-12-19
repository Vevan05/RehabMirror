import { useRef, useState } from "react";
import { createSquatCounter, emptyStats } from "../lib/exercises/squat";
import { drawAngle } from "../lib/pose/draw";
import { useCamera } from "./useCamera";

export function useSquatSession() {
  const counter = useRef<ReturnType<typeof createSquatCounter> | null>(null);
  const [stats, setStats] = useState(emptyStats);
  const lastDisplay = useRef({ time: 0, stats: emptyStats });

  const camera = useCamera((frame, canvas) => {
    const result = counter.current?.update(frame);
    if (!result) return;
    if (result.angle !== null) {
      drawAngle(canvas, frame.points[frame.pose.indices[1]], result.angle);
    }

    const last = lastDisplay.current;
    const changed = result.phase !== last.stats.phase || result.seconds !== last.stats.seconds ||
      (result.angle === null) !== (last.stats.angle === null);
    if (changed || frame.timestamp - last.time >= 150) {
      lastDisplay.current = { time: frame.timestamp, stats: result };
      setStats(result);
    }
  });

  function reset() {
    counter.current = createSquatCounter(performance.now());
    lastDisplay.current = { time: 0, stats: emptyStats };
    setStats(emptyStats);
  }

  function start() {
    reset();
    camera.start();
  }

  return { ...camera, start, reset, stats };
}
