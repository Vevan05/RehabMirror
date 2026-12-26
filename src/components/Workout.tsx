import { ChevronRight, Timer } from "lucide-react";
import type { WorkoutView } from "../hooks/useSquatSession";
import { formatTime } from "../lib/sessions/result";
import { maxRestSeconds, maxSets, maxTarget, validPlan, type WorkoutPlan } from "../lib/sessions/workout";
import styles from "./Workout.module.css";

export function WorkoutSetup({ plan, change, planned, toggle }: {
  plan: WorkoutPlan; change: (plan: WorkoutPlan) => void;
  planned: boolean; toggle: (planned: boolean) => void;
}) {
  function field(key: keyof WorkoutPlan, label: string, min: number, max: number) {
    const n = plan[key];
    return (
      <label>{label}
        <input type="number" min={min} max={max} step={1} inputMode="numeric"
          value={Number.isNaN(n) ? "" : n}
          aria-invalid={!Number.isInteger(n) || n < min || n > max}
          onChange={e => change({ ...plan, [key]: e.target.valueAsNumber })} />
      </label>
    );
  }
  return (
    <section className={styles.setup} aria-label="Workout mode">
      <div className={styles.modes}>
        <button aria-pressed={!planned} onClick={() => toggle(false)}>Free set</button>
        <button aria-pressed={planned} onClick={() => toggle(true)}>Plan workout</button>
      </div>
      {planned ? <>
        <div className={styles.fields}>
          {field("sets", "Sets", 1, maxSets)}
          {field("reps", "Reps per set", 1, maxTarget)}
          {field("restSeconds", "Rest (sec)", 0, maxRestSeconds)}
        </div>
        {!validPlan(plan) ? <p role="alert">Use whole numbers for sets (1–{maxSets}), reps (1–{maxTarget}) and rest (0–{maxRestSeconds} seconds).</p> :
          <p>{plan.reps * plan.sets} total {plan.reps * plan.sets === 1 ? "rep" : "reps"} · Each set starts with a 3-second countdown.</p>}
      </> : <p>Go at your own pace and finish whenever you like.</p>}
    </section>
  );
}

export function WorkoutTimer({ view, skip }: { view: WorkoutView; skip: () => void }) {
  if (!view.interval || !view.plan) return null;
  const resting = view.interval === "rest";
  return (
    <div className={styles.interval}>
      <span role="status">{view.intervalPaused ? "Paused" : resting ? `Set ${view.sets.length} complete · Rest` : "Get ready"}</span>
      <strong role="timer">{resting ? formatTime(view.seconds * 1000) : view.seconds}</strong>
      <span>Set {view.sets.length + 1} of {view.plan.sets} · {view.plan.reps} {view.plan.reps === 1 ? "rep" : "reps"}</span>
      {resting && !view.intervalPaused &&
        <button onClick={skip}>Skip rest <ChevronRight size={16} /></button>}
    </div>
  );
}

export function WorkoutProgress({ view }: { view: WorkoutView }) {
  if (!view.plan || view.interval) return null;
  const remaining = view.plan.reps - view.reps;
  return (
    <div className={styles.progress}>
      <div><Timer size={16} /> Set {view.sets.length + 1} of {view.plan.sets}</div>
      <progress aria-label="Set progress" value={view.reps} max={view.plan.reps} />
      <span aria-live="polite">{remaining} of {view.plan.reps} left</span>
    </div>
  );
}
