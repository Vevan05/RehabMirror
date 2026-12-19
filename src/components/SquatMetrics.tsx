import { RotateCcw } from "lucide-react";
import type { SquatPhase, SquatStats } from "../lib/exercises/squat";

const labels: Record<SquatPhase, string> = {
  waiting: "Waiting",
  standing: "Standing",
  descending: "Descending",
  lowered: "Lowered",
  ascending: "Ascending",
};

function clock(seconds: number) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return pad(Math.floor(seconds / 60)) + ":" + pad(seconds % 60);
}

type Props = {
  stats: SquatStats;
  live: boolean;
  reset: () => void;
};

export default function SquatMetrics({ stats, live, reset }: Props) {
  const movement = live ? labels[stats.phase] : stats.started ? "Stopped" : "Ready";
  return (
    <section className="metrics" aria-label="Squat set">
      <dl>
        <div className="rep-count" aria-live="polite" aria-atomic="true">
          <dt>Reps</dt><dd>{stats.reps}</dd>
        </div>
        <div>
          <dt>Time</dt><dd>{clock(stats.seconds)}</dd>
        </div>
        <div>
          <dt>Knee angle</dt><dd>{live && stats.angle !== null ? Math.round(stats.angle) + "°" : "—"}</dd>
        </div>
        <div>
          <dt>Movement</dt><dd>{movement}</dd>
        </div>
      </dl>
      <button onClick={reset} disabled={!stats.started} aria-label="Reset set" title="Reset reps and time">
        <RotateCcw size={17} /><span>Reset</span>
      </button>
    </section>
  );
}
