import { useEffect, useState } from "react";
import { ArrowUpRight, ChartNoAxesCombined } from "lucide-react";
import Link from "next/link";
import { AccountError, requestAccount } from "../../hooks/useAccount";
import { formatTime } from "../../lib/sessions/result";
import type { HistoryEntry } from "../../lib/sessions/storage";
import type { ReviewLink } from "../../lib/assignments";

type Entry = { result: HistoryEntry; participant?: string };

function AssignmentProgress({ total, completed }: { total: number; completed: Entry[] }) {
  const submitted = completed.length;
  const pending = total - submitted;
  const ratio = total ? submitted * 100 / total : 0;
  return (
    <section className="panel completion">
      <h2>Assignment progress</h2>
      <div className="completion-body">
        <div className="completion-ring" style={{
          background: total ? `conic-gradient(var(--accent) ${ratio}%, var(--orange) 0)` : "var(--border)",
        }}>
          <div><strong>{total ? Math.round(ratio) + "%" : "—"}</strong>Complete</div>
        </div>
        <dl className="dashboard-stats">
          <div><dt>Sets submitted</dt><dd>{submitted}</dd></div>
          <div><dt>Pending sets</dt><dd>{pending}</dd></div>
          <div><dt>Total reps</dt><dd>{completed.reduce((sum, entry) => sum + entry.result.reps, 0)}</dd></div>
        </dl>
      </div>
    </section>
  );
}

function describe({ participant, result }: Entry) {
  const date = new Date(result.startedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const workout = "sets" in result ? `Workout · ${result.sets.length} ${result.sets.length === 1 ? "set" : "sets"}` : null;
  return [participant, date, workout, result.reps + " reps", formatTime(result.activeMs) + " active"].filter(Boolean).join(" · ");
}

export function ActivityChart({ entries, reviewing }: { entries: Entry[]; reviewing: boolean }) {
  const [time, setTime] = useState(false);
  const [chosen, setChosen] = useState("");
  const shown = entries.slice(0, 8).reverse();
  const selected = shown.find(({ result }) => result.id === chosen) ?? shown.at(-1);
  const value = (set: HistoryEntry) => time ? set.activeMs : set.reps;
  const max = Math.max(1, ...shown.map(({ result }) => value(result)));
  return (
    <section className="panel activity-panel" aria-label="Recent activity">
      <div className="dash-row">
        <h2>{reviewing ? "Recent submissions" : "Your recent sessions"}</h2>
        {selected && <div className="metric-switch" role="group" aria-label="Chart metric">
          <button aria-pressed={!time} onClick={() => setTime(false)}>Reps</button>
          <button aria-pressed={time} onClick={() => setTime(true)}>Time</button>
        </div>}
      </div>
      {selected ? <>
        <p className="activity-selection" aria-live="polite">{describe(selected)}</p>
        <div className="session-bars" role="group" aria-label={reviewing ? "Last eight sets, oldest first" : "Last eight sessions, oldest first"}>
          {shown.map(entry => {
            const { result } = entry;
            return (
              <button type="button" key={result.id} aria-label={describe(entry)} title={describe(entry)}
                aria-pressed={result.id === selected.result.id} onClick={() => setChosen(result.id)}>
                <span>{time ? formatTime(result.activeMs) : result.reps}</span>
                <i style={{ height: (value(result) * 76 / max) + "%" }} />
                <time dateTime={result.startedAt}>{new Date(result.startedAt).toLocaleDateString(undefined, {
                  day: "numeric", month: "short",
                })}</time>
              </button>
            );
          })}
        </div>
      </> : <div className="chart-empty">
        <ChartNoAxesCombined size={28} />
        <p>{reviewing ? "Submitted sets will appear here as participants share them." :
          "Save a set to compare reps and active time across sessions."}</p>
        {!reviewing && <Link href="/tracker" className="account-link">Track a private set <ArrowUpRight size={16} /></Link>}
      </div>}
    </section>
  );
}

// Private history is scoped to the signed-in account. The reviewer chart
// receives only results returned through the active, filtered review links.
function PersonalChart({ id, revision, expire }: { id: string; revision: number; expire: () => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    requestAccount<{ sessions: HistoryEntry[] }>("sessions?page=0", "GET", undefined, id)
      .then(({ sessions }) => {
        if (cancelled) return;
        setEntries(sessions.slice(0, 8).map(result => ({ result })));
        setFailed(false);
      })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) expire();
        else setFailed(true);
      });
    return () => { cancelled = true; };
  }, [id, revision, expire]);

  if (failed || !entries) return <section className="panel activity-panel">
    <h2>Your recent sessions</h2>
    <p role="status">{failed ? "Couldn’t load your history. Select Refresh to retry." : "Loading sessions…"}</p>
  </section>;
  return <ActivityChart entries={entries} reviewing={false} />;
}

export default function ActivityOverview({ links, reviewing, id, revision, expire }: {
  links: ReviewLink[]; reviewing: boolean; id: string; revision: number; expire: () => void;
}) {
  const completed = links.flatMap(link => link.assignments.flatMap(task => task.result
    ? [{ result: task.result, participant: link.participant }] : []))
    .sort((a, b) => Date.parse(b.result.startedAt) - Date.parse(a.result.startedAt));
  return (
    <div className="overview-grid">
      {reviewing ? <ActivityChart entries={completed} reviewing /> :
        <PersonalChart id={id} revision={revision} expire={expire} />}
      <AssignmentProgress total={links.reduce((n, link) => n + link.assignments.length, 0)} completed={completed} />
    </div>
  );
}
