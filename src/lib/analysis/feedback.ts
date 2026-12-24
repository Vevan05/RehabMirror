import type { Measurements } from "./record";
import type { Rating } from "./score";
import { squatSettings } from "../exercises/squat";

export const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";

function attempts(n: number) {
  return n === 1 ? "1 attempt" : n + " attempts";
}

function identify(numbers: number[]) {
  if (numbers.length === 1) return "Rep " + numbers[0] + " was";
  if (numbers.length > 4) return numbers.length + " reps were";
  return "Reps " + numbers.slice(0, -1).join(", ") + " and " + numbers.at(-1) + " were";
}

export function feedback(data: Measurements, rating: Rating, interruptions: number) {
  const notes: string[] = [];
  let next = "";
  if (data.shallow) {
    notes.push(attempts(data.shallow) + " ended before the tracker detected a knee angle of " + squatSettings.lowered + "° or less.");
    next = "Compare your planned range with the tracker’s threshold. Stay within your prescribed range.";
  }
  if (data.lowHipTravel) {
    notes.push("The knee angle reached the threshold on " + attempts(data.lowHipTravel) + ", but the tracker didn’t see enough hip movement at the same time.");
    next ||= "Check the side view and keep your hip, knee and ankle in frame throughout the set.";
  }
  if (data.brief) {
    notes.push("The tracker couldn’t confirm the bottom position for " + squatSettings.bottomMs + " ms on " + attempts(data.brief) + ".");
    next ||= "If your plan allows, pause briefly at the bottom so the tracker can register the position.";
  }
  if (data.unfinished) notes.push("The set ended mid-movement. That last attempt was left out of the rating.");
  if (rating) {
    const { flags, typicalAngle, typicalMs } = rating;
    for (const flag of ["Faster", "Slower", "Shallower", "Deeper"]) {
      const numbers = flags.flatMap((f, i) => f.tempo === flag || f.depth === flag ? [i + 1] : []);
      if (!numbers.length) continue;
      const tempo = flag === "Faster" || flag === "Slower";
      notes.push(identify(numbers) + " " + flag.toLowerCase() + " than usual for this set. " +
        (tempo ? "Median time was " + seconds(typicalMs) : "Median bottom angle was " + typicalAngle + "°") + ".");
      next ||= tempo ? "Try counting the same beat going down and coming up on each rep."
        : "Use the same comfortable range on each rep, following your exercise plan.";
    }
    if (flags.every(f => !f.depth && !f.tempo)) notes.unshift("All completed reps stayed close to your usual depth and pace for this set.");
    else if (flags.every(f => !f.depth)) notes.unshift("Depth stayed consistent across all completed reps.");
    else if (flags.every(f => !f.tempo)) notes.unshift("Pace stayed consistent across all completed reps.");
  }
  if (interruptions) {
    notes.push("Tracking broke " + (interruptions === 1 ? "once" : interruptions + " times") + ". Interrupted movements were excluded.");
    next ||= "Keep the same leg visible from hip to ankle and return to standing if tracking drops.";
  }
  if (!next && data.unfinished) next = "Wait for the counter to register your return to standing before finishing.";
  if (!next && rating) next = "Keep the same rhythm and range if they match your plan.";
  if (!next && !data.repetitions.length) next = "Start upright in side view and check the tracker’s position cues as you move.";
  return { notes, next };
}
