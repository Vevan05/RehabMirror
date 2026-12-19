import type { PoseFrame } from "./tracking";

// Use the source frame's pixel scale on both axes, independent of the CSS preview.
export function measureLeg({ points, pose, width, height }: PoseFrame) {
  if (pose.state !== "tracking" || !(width > 0 && height > 0)) return null;
  const [hip, knee, ankle] = pose.indices.map(i => points[i]);
  const hx = (hip.x - knee.x) * width;
  const hy = (hip.y - knee.y) * height;
  const ax = (ankle.x - knee.x) * width;
  const ay = (ankle.y - knee.y) * height;
  const thigh = Math.hypot(hx, hy);
  const shin = Math.hypot(ax, ay);
  if (thigh < 1 || shin < 1) return null;
  const cosine = (hx * ax + hy * ay) / (thigh * shin);
  if (!Number.isFinite(cosine)) return null;
  return {
    angle: Math.acos(Math.max(-1, Math.min(1, cosine))) * 180 / Math.PI,
    hipY: hip.y,
    legLength: (thigh + shin) / height,
  };
}
