import { threshold, visibility, type Assessment, type Landmark } from "./tracking";

const connections = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
  [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];
const nodes = new Set(connections.flat());

export function drawPose(canvas: HTMLCanvasElement, points: Landmark[], pose: Assessment) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const unit = Math.min(width, height) / 480;
  const key = new Set<number>(pose.indices);
  const visible = (i: number) => visibility(points[i]) >= threshold;
  ctx.lineCap = "round";
  ctx.shadowColor = "#041735";
  ctx.shadowBlur = 3 * unit;
  for (const [a, b] of connections) {
    if (!visible(a) || !visible(b)) continue;
    const highlight = key.has(a) && key.has(b);
    ctx.strokeStyle = highlight ? "#53f6df" : "#ffffffdb";
    ctx.lineWidth = (highlight ? 4 : 2) * unit;
    ctx.beginPath();
    ctx.moveTo(points[a].x * width, points[a].y * height);
    ctx.lineTo(points[b].x * width, points[b].y * height);
    ctx.stroke();
  }
  for (const i of nodes) {
    if (!visible(i)) continue;
    ctx.fillStyle = key.has(i) ? "#53f6df" : "white";
    ctx.beginPath();
    ctx.arc(points[i].x * width, points[i].y * height, (key.has(i) ? 7 : 3) * unit, 0, Math.PI * 2);
    ctx.fill();
    if (key.has(i)) {
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2 * unit;
      ctx.stroke();
    }
  }
}

// Draw after the skeleton so the label and joint always belong to the same frame.
export function drawAngle(canvas: HTMLCanvasElement, knee: Landmark, degrees: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { width, height } = canvas;
  const unit = Math.min(width, height) / 480;
  const x = knee.x * width + (knee.x > 0.8 ? -48 : 48) * unit;
  const y = Math.max(18 * unit, Math.min(height - 18 * unit, knee.y * height));
  ctx.save();
  ctx.translate(x, y);
  // Reverse only the text transform when CSS mirrors the canvas.
  if (canvas.classList.contains("reflect")) ctx.scale(-1, 1);
  ctx.fillStyle = "#091a32ed";
  ctx.beginPath();
  ctx.roundRect(-30 * unit, -15 * unit, 60 * unit, 30 * unit, 8 * unit);
  ctx.fill();
  ctx.font = `bold ${18 * unit}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#63ffe1";
  ctx.fillText(Math.round(degrees) + "°", 0, 0);
  ctx.restore();
}
