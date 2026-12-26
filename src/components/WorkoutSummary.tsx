import { AlarmClock, ChevronDown, Flag, RefreshCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { compareSets, reviewWorkout } from "../lib/analysis/workout";
import { formatTime, type SessionResult } from "../lib/sessions/result";
import type { WorkoutPlan } from "../lib/sessions/workout";
import SessionInsights from "./SessionInsights";
import { SessionDetails } from "./SessionSummary";
import styles from "./Workout.module.css";

export default function WorkoutSummary({ plan, sets, error, again, children, saved }: {
  saved?: boolean;
  plan: WorkoutPlan; sets: readonly SessionResult[]; error?: string; again: () => void; children?: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const review = reviewWorkout(sets, plan);
  const { activeMs, reps, completed } = review;
  return (
    <main className="summary wrap">
      <section className="panel" aria-labelledby="workout-title">
        <div className="summary-head">
          <span className="summary-check"><Flag size={22} /></span>
          <div>
            <h1 ref={heading} tabIndex={-1} id="workout-title">Workout summary</h1>
            <p>{completed === plan.sets ? "Goal reached" : "Ended early"} · {completed} of {plan.sets} sets at {plan.reps} {plan.reps === 1 ? "rep" : "reps"}</p>
          </div>
        </div>
        {error && <p role="alert" className="error">{error}</p>}
        <dl className="totals">
          <div><dt>Completed reps</dt><dd>{reps}</dd></div>
          <div><dt><AlarmClock size={17} /> Active time</dt><dd>{formatTime(activeMs)}</dd></div>
        </dl>
        <WorkoutBreakdown review={review} />
        <div className="mt-6">{children}</div>
        <button className="start flex items-center justify-center gap-2 w-full" onClick={again}>
          <RefreshCcw size={18} /> Exercise again
        </button>
        <p className="privacy text-center">Camera off · {saved ? "Saved to history." : "Leaving this summary clears unsaved results."}</p>
      </section>
    </main>
  );
}

export function WorkoutBreakdown({ review }: { review: ReturnType<typeof compareSets> }) {
  const { rows, notes } = review;
  return (
    <>
      {notes.length > 0 && <p className={styles.insight}>{notes.join(" ")}</p>}
      <table className={styles.table}>
        <caption>Set comparison</caption>
        <thead><tr><th>Set</th><th>Reps</th><th>Time/rep</th><th>Score</th><th>Misses</th></tr></thead>
        <tbody>{rows.map(({ set, score, misses }, index) => (
          <tr key={set.startedAt}>
            <th scope="row">{index + 1}</th><td>{set.reps}</td>
            <td>{set.averageRepMs === null ? "—" : (set.averageRepMs / 1000).toFixed(1) + " s"}</td>
            <td>{score ?? "—"}</td><td>{misses ?? "—"}</td>
          </tr>
        ))}</tbody>
      </table>
      <p className="summary-note">Consistency is scored out of 100 from three reps onward. Times exclude countdowns, rest intervals and pauses.</p>
      {rows.map(({ set }, index) => (
        <details className={styles.detail} key={set.startedAt}>
          <summary>Set {index + 1} details <span>{formatTime(set.activeMs)}</span><ChevronDown size={16} /></summary>
          <SessionInsights result={set} />
          <SessionDetails data={set} />
        </details>
      ))}
    </>
  );
}
