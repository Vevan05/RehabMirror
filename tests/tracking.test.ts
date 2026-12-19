import { describe, expect, it, vi } from "vitest";
import { assessPose, threshold, visibility } from "../src/lib/pose/tracking";
import { drawAngle, drawPose } from "../src/lib/pose/draw";

function landmarks(left: number, right: number) {
  return Array.from({ length: 33 }, (_, i) => ({
    x: 0.5, y: 0.25, visibility: i % 2 ? left : right,
  }));
}

describe("side-view tracking", () => {
  it("selects a complete leg and reports the least visible joint", () => {
    const points = landmarks(0.98, 0.85);
    points[25].visibility = 0.45;
    points[28].visibility = 0.8;
    expect(assessPose(points)).toMatchObject({
      side: "right", indices: [24, 26, 28], confidence: 0.8, state: "tracking",
    });
  });

  it("never joins a left knee to a right ankle", () => {
    const points = landmarks(1, 1);
    points[27].y = 1.01;
    points[26].visibility = 0.4;
    expect(assessPose(points)).toMatchObject({ confidence: 0.4, state: "partial" });
  });

  it("retains a reliable side across small changes and switches on loss", () => {
    expect(assessPose(landmarks(0.92, 0.9), "right").side).toBe("right");
    expect(assessPose(landmarks(0.68, 0.64), "right").side).toBe("left");
    expect(assessPose(landmarks(0.95, 0.75), "right").side).toBe("left");
    expect(assessPose(landmarks(threshold, 0.1)).state).toBe("tracking");
  });

  it("handles absent, invalid and out-of-frame landmarks", () => {
    expect(assessPose([])).toMatchObject({ confidence: 0, state: "missing" });
    expect(visibility({ x: NaN, y: 0, visibility: 1 })).toBe(0);
    expect(visibility({ x: 0.5, y: 0.5, visibility: NaN })).toBe(0);
    expect(visibility({ x: -0.1, y: 0.5, visibility: 1 })).toBe(0);
  });

  it("draws in source pixels, skips invisible nodes and clears on loss", () => {
    const ctx = {
      beginPath: vi.fn(), stroke: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      fill: vi.fn(), arc: vi.fn(), clearRect: vi.fn(),
    };
    const canvas = { width: 640, height: 480, getContext: () => ctx } as unknown as HTMLCanvasElement;
    const points = landmarks(0.9, 0);
    points[27].visibility = 0.3;
    drawPose(canvas, points, assessPose(points));
    expect(ctx.arc.mock.calls.filter(call => call[2] === 7)).toHaveLength(2);
    expect(ctx.arc).toHaveBeenCalledWith(320, 120, 7, 0, 2 * Math.PI);
    ctx.arc.mockClear();
    drawPose(canvas, [], assessPose([]));
    expect(ctx.clearRect).toHaveBeenCalledTimes(2);
    expect(ctx.arc).not.toHaveBeenCalled();
  });
});

describe("angle label", () => {
  it.each([false, true])("keeps degrees readable with mirror set to %s", mirror => {
    const ctx = {
      save: vi.fn(), translate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(),
      roundRect: vi.fn(), fill: vi.fn(), fillText: vi.fn(), restore: vi.fn(),
    };
    const canvas = {
      width: 640, height: 480, getContext: () => ctx, classList: { contains: () => mirror },
    } as unknown as HTMLCanvasElement;
    drawAngle(canvas, { x: 0.95, y: 0.5, visibility: 1 }, 94.8);
    expect(ctx.translate).toHaveBeenCalledWith(560, 240);
    if (mirror) expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
    else expect(ctx.scale).not.toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalledWith("95°", 0, 0);
    expect(ctx.restore).toHaveBeenCalledOnce();
  });
});
