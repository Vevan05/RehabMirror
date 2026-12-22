import { threshold, visibility, type PoseFrame } from "./tracking";

// Use the nose or either ear so a side profile can satisfy the head check.
export function framingCue({ points, pose }: PoseFrame) {
  if (pose.state === "missing") return "Step into view so the camera can see you.";
  const headVisible = [0, 7, 8].some(i => visibility(points[i]) >= threshold && points[i].y > 0.04);
  const cropped = pose.indices.some(i => {
    const point = points[i];
    return point && (point.x < 0.03 || point.x > 0.97 || point.y > 0.97);
  });
  if (!headVisible || cropped) return "Step back until your head and feet fit in the frame.";
  if (pose.state === "partial") return "Keep your hip, knee and ankle visible on the same side.";
  return null;
}
