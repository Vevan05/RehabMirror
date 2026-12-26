import SessionInsights from "./SessionInsights";
import Link from "next/link";
import { Activity, AlarmClock, Check, RefreshCcw, ScanLine, Timer } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatTime, type SessionResult } from "../lib/sessions/result";

type Measures = Pick<SessionResult, "averageRepMs" | "interruptions" | "averageConfidence">;

export function SessionDetails({ data }: { data: Measures }) {
  return (
    <dl className="details">
      <div>
        <dt><Timer size={18} /> Average time per rep</dt>
        <dd>{data.averageRepMs === null ? "—" : (data.averageRepMs / 1000).toFixed(1) + " s"}</dd>
      </div>
      <div>
        <dt><ScanLine size={18} /> Tracking interruptions</dt>
        <dd>{data.interruptions}</dd>
      </div>
      <div>
        <dt><Activity size={18} /> Average confidence</dt>
        <dd>{data.averageConfidence === null ? "—" : Math.round(data.averageConfidence * 100) + "%"}</dd>
      </div>
    </dl>
  );
}

export default function SessionSummary({ result, error, again, children, saved, canLeave }: {
  saved?: boolean;
  canLeave?: () => boolean;
  result: SessionResult;
  error?: string;
  again?: () => void;
  children?: React.ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <main className="summary wrap">
      <section className="panel" aria-labelledby="summary-title">
        <div className="summary-head">
          <span className="summary-check"><Check size={23} strokeWidth={3} /></span>
          <div>
            <h1 ref={heading} tabIndex={-1} id="summary-title">Session summary</h1>
            <p>Bodyweight squat · Side view</p>
          </div>
        </div>
        {error && <p className="error" role="alert">Session ended early. {error}</p>}
        <dl className="totals">
          <div><dt>Completed reps</dt><dd>{result.reps}</dd></div>
          <div><dt><AlarmClock size={17} /> Active time</dt><dd>{formatTime(result.activeMs)}</dd></div>
        </dl>
        <SessionInsights result={result} />
        <SessionDetails data={result} />
        <p className="summary-note">
          {result.reps === 0 ? "No complete reps were detected. " : ""}
          Average time includes standing rests and excludes pauses. Confidence measures joint visibility.
        </p>
        {children}
        {again ? <button className="start flex items-center justify-center gap-2 w-full" onClick={again}>
          <RefreshCcw size={18} /> Exercise again
        </button> : <Link className="start flex items-center justify-center w-full" href="/dashboard"
          onNavigate={event => { if (canLeave && !canLeave()) event.preventDefault(); }}>
          Back to dashboard
        </Link>}
        <p className="privacy text-center">Camera off · {saved ? "Saved to history." : "Leaving this summary clears unsaved results."}</p>
      </section>
    </main>
  );
}
