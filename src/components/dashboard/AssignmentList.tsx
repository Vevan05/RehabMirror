import { useState } from "react";
import type { SavedSession } from "../../lib/sessions/storage";
import SessionInsights from "../SessionInsights";
import Link from "next/link";
import { ArrowRight, ChevronDown, ClipboardList, CircleCheck } from "lucide-react";
import type { ReviewLink } from "../../lib/assignments";
import { formatTime } from "../../lib/sessions/result";
import { SessionDetails } from "../SessionSummary";

function date(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function AssignmentList({ links, reviewing }: { links: ReviewLink[]; reviewing: boolean }) {
  const items = links.flatMap(link => link.assignments.map(task => ({ link, task })))
    .sort((a, b) => Number(!!a.task.result) - Number(!!b.task.result) ||
      Date.parse(b.task.createdAt) - Date.parse(a.task.createdAt));
  const [filter, setFilter] = useState("All");
  const filtered = items.filter(({ task }) => filter === "All" || (filter === "Submitted") === !!task.result);
  // Compare submissions by session time within the same connection only.
  const previous = new Map<string, SavedSession>();
  for (const link of links) {
    const sets = link.assignments.flatMap(task => task.result ? [task.result] : [])
      .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
    for (let i = 1; i < sets.length; i++) previous.set(sets[i].id, sets[i - 1]);
  }
  return (
    <section className="assignment-feed" aria-label="Squat assignments">
      <div className="dash-row">
        <h2>Assignments</h2>
        {items.length > 0 && <select value={filter} aria-label="Filter by status" onChange={e => setFilter(e.target.value)}>
          <option value="All">All statuses</option>
          <option value="Pending">Pending sets</option>
          <option value="Submitted">Submitted sets</option>
        </select>}
      </div>
      {items.length > 0 && !filtered.length && <p className="panel">No {filter.toLowerCase()} sets.</p>}
      {!items.length && <div className="panel empty-sets">
        <ClipboardList size={32} />
        <h3>No assignments yet</h3>
        <p>{reviewing ? "Assign a squat set to a connected participant to see their results here."
          : "Sets from your reviewer will appear here. You can also track a private set anytime."}</p>
        {!reviewing && <Link className="account-link" href="/tracker">Open private tracker →</Link>}
      </div>}
      {filtered.map(({ link, task }) => (
        <article key={task.id} className="panel task">
          <div className="task-line">
            <span className={task.result ? "submitted" : "waiting"}>
              {task.result ? <><CircleCheck size={15} /> Submitted</> : "Pending"}
            </span>
            <time dateTime={task.createdAt}>Assigned {date(task.createdAt)}</time>
          </div>
          <div className="task-line">
            <div>
              <h3>Bodyweight squat</h3>
              <p>{reviewing ? "For " + link.participant : "From " + link.reviewer} · Target {task.target} reps</p>
            </div>
            {!reviewing && !task.result && (
              <Link className="start" href={"/tracker/" + task.id}>Open set <ArrowRight size={16} /></Link>
            )}
          </div>
          {task.result && <details>
            <summary>
              <strong>{task.result.reps} / {task.target} reps</strong>
              <span>{formatTime(task.result.activeMs)} active</span>
              <ChevronDown size={17} />
            </summary>
            <p>Session on <time dateTime={task.result.startedAt}>{date(task.result.startedAt)}</time></p>
            <SessionInsights result={task.result} previous={previous.get(task.result.id)} shared />
            <SessionDetails data={task.result} />
          </details>}
        </article>
      ))}
    </section>
  );
}
