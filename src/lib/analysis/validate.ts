import { attemptLimits, duration, maxRecordedReps, type Measurements, type Rep } from "./record";

function integer(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

// Rebuild both layers on reads and writes. No arbitrary JSON, model output,
// coordinates, supplied grades or prose should cross the application boundary.
export function readMeasurements(value: unknown, count: number, activeMs: number): Measurements | null {
  if (!value || typeof value !== "object" || count > maxRecordedReps) return null;
  const { version, repetitions, shallow, lowHipTravel, brief, unfinished } = value as Partial<Measurements>;
  if (version !== 1 || !Array.isArray(repetitions) || repetitions.length !== count ||
      !integer(shallow, activeMs) || !integer(lowHipTravel, activeMs) ||
      !integer(brief, activeMs) || !integer(unfinished, 1)) return null;
  // These bounds belong to the version 1 detector, even if future settings change.
  const clean: Rep[] = [];
  let elapsed = (shallow + lowHipTravel + brief + unfinished) * attemptLimits.minMs;
  for (const item of repetitions) {
    if (!item || typeof item !== "object") return null;
    const { minAngle, maxAngle, downMs, bottomMs, upMs, hipDropPct, visibilityPct } = item;
    if (!integer(minAngle, 105) || !integer(maxAngle, 180) || maxAngle < 160 ||
        !integer(hipDropPct, 1000000) || hipDropPct < 15 ||
        !integer(visibilityPct, 100) || visibilityPct < 65 ||
        !integer(downMs, activeMs) || !integer(bottomMs, activeMs) || !integer(upMs, activeMs) ||
        downMs < 100 || upMs < 150) return null;
    const rep = { minAngle, maxAngle, downMs, bottomMs, upMs, hipDropPct, visibilityPct };
    elapsed += duration(rep);
    clean.push(rep);
  }
  // Each resume can round one phase boundary independently of active time.
  if (elapsed > activeMs + count + shallow + lowHipTravel + brief + unfinished) return null;
  return { version, repetitions: clean, shallow, lowHipTravel, brief, unfinished };
}
