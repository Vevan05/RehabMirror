export type Landmark = { x: number; y: number; visibility: number };
export const joints = ["Hip", "Knee", "Ankle"] as const;
const legs = { left: [23, 25, 27], right: [24, 26, 28] } as const;
export type Side = keyof typeof legs;
export const threshold = 0.65;

export function visibility(point?: Landmark) {
  if (!point || !(point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1)) return 0;
  return Number.isFinite(point.visibility) ? Math.min(1, Math.max(0, point.visibility)) : 0;
}

export function assessPose(points: Landmark[], previous?: Side) {
  const score = (side: Side) => Math.min(...legs[side].map(i => visibility(points[i])));
  const left = score("left");
  const right = score("right");
  // Keep a reliable leg through small fluctuations when both sides are visible.
  const best = left >= right ? "left" : "right";
  const side: Side = previous && score(previous) >= threshold && score(best) - score(previous) < 0.1
    ? previous : best;
  const confidence = score(side);
  return {
    side,
    confidence,
    indices: legs[side],
    scores: legs[side].map(i => visibility(points[i])),
    state: points.length === 0 ? "missing" : confidence >= threshold ? "tracking" : "partial",
  } as const;
}

export type Assessment = ReturnType<typeof assessPose>;

export type PoseFrame = {
  points: Landmark[];
  pose: Assessment;
  width: number;
  height: number;
  timestamp: number;
};
