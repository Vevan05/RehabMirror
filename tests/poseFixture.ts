import { assessPose, type PoseFrame, type Side } from "../src/lib/pose/tracking";

// Equal length thigh and shin. The ankle stays fixed as the knee moves forward.
export function frame(degrees: number, timestamp = 0, side: Side = "left", width = 1280): PoseFrame {
  const height = 720;
  const half = degrees * Math.PI / 360;
  const rise = 0.25 * Math.sin(half);
  const forward = 0.25 * Math.cos(half) * height / width;
  const points = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  points[0] = { x: 0.5, y: 0.12, visibility: 1 };
  const hip = side === "left" ? 23 : 24;
  points[hip] = { x: 0.5, y: 0.85 - 2 * rise, visibility: 1 };
  points[hip + 2] = { x: 0.5 + forward, y: 0.85 - rise, visibility: 1 };
  points[hip + 4] = { x: 0.5, y: 0.85, visibility: 1 };
  return { timestamp, width, height, points, pose: assessPose(points) };
}

