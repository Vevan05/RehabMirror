import { RotateCcw } from "lucide-react";
import { useRef } from "react";
import type { SquatPhase } from "../lib/exercises/squat";
import { formatTime } from "../lib/sessions/result";
import type { SessionView } from "../lib/sessions/squatSession";

const labels: Record<SquatPhase, string> = {
  waiting: "Waiting",
  standing: "Standing",
  descending: "Descending",
  lowered: "Lowered",
  ascending: "Ascending",
};

type Props = {
  view: SessionView;
  pause: () => void;
  reset: () => void;
};

export default function SquatMetrics({ view, pause, reset }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const movement = view.status === "paused" ? "Paused" : labels[view.phase];
  return (
    <section className="metrics" aria-label="Squat set">
      <dl>
        <div className="rep-count" aria-live="polite" aria-atomic="true">
          <dt>Reps</dt><dd>{view.reps}</dd>
        </div>
        <div>
          <dt>Active time</dt><dd>{formatTime(view.activeMs)}</dd>
        </div>
        <div>
          <dt>Knee angle</dt><dd>{view.angle !== null ? Math.round(view.angle) + "°" : "—"}</dd>
        </div>
        <div>
          <dt>Movement</dt><dd>{movement}</dd>
        </div>
      </dl>
      {view.started && <button onClick={() => { pause(); dialog.current?.showModal(); }}
        aria-label="Reset set" title="Reset session">
        <RotateCcw size={17} /><span>Reset</span>
      </button>}
      <dialog ref={dialog} aria-labelledby="reset-title">
        <form method="dialog" className="p-6">
          <h2 id="reset-title">Reset this session?</h2>
          <p className="mt-3">Resetting clears your reps, time and tracking statistics. Your camera stays on. Cancel to keep this session paused.</p>
          <div className="flex gap-3 justify-end mt-5">
            <button>Cancel</button>
            <button className="discard" type="button" onClick={() => { dialog.current?.close(); reset(); }}>Reset session</button>
          </div>
        </form>
      </dialog>
    </section>
  );
}
