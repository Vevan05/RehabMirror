import { duration, type Measurements } from "./record";

export const rules = { minReps: 3, depthDegrees: 10, tempoPercent: 20 };

function median(values: number[]) {
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return (values[middle] + values[values.length - 1 - middle]) / 2;
}

export function scoreSet(data: Measurements) {
  const reps = data.repetitions;
  const n = reps.length;
  if (n < rules.minReps) return null;
  const typicalAngle = median(reps.map(rep => rep.minAngle));
  const typicalMs = median(reps.map(duration));
  const flags = reps.map(rep => {
    const depth = rep.minAngle - typicalAngle;
    const time = duration(rep) - typicalMs;
    return {
      depth: Math.abs(depth) <= rules.depthDegrees ? "" : depth > 0 ? "Shallower" : "Deeper",
      tempo: Math.abs(time) * 100 <= typicalMs * rules.tempoPercent ? "" : time > 0 ? "Slower" : "Faster",
    };
  });
  const attempts = n + data.shallow + data.lowHipTravel + data.brief;
  const measures = [
    { label: "Depth consistency", hits: flags.filter(f => !f.depth).length, total: n },
    { label: "Pace consistency", hits: flags.filter(f => !f.tempo).length, total: n },
    { label: "Completed attempts", hits: n, total: attempts },
  ];
  const score = Math.round(100 * measures.reduce((sum, m) => sum + m.hits / m.total, 0) / measures.length);
  const rating = score >= 90 ? "Very consistent" : score >= 75 ? "Mostly consistent" : "Variable set";
  return { score, rating, measures, typicalAngle, typicalMs, flags };
}

export type Rating = ReturnType<typeof scoreSet>;
