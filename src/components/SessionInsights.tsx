import { ChartNoAxesColumn, ChevronDown, Lightbulb } from "lucide-react";
import { feedback, seconds } from "../lib/analysis/feedback";
import { attemptLimits, duration, maxRecordedReps, type Rep } from "../lib/analysis/record";
import { rules, scoreSet, type Rating } from "../lib/analysis/score";
import type { SessionResult } from "../lib/sessions/result";
import styles from "./SessionInsights.module.css";

function Score({ rating }: { rating: NonNullable<Rating> }) {
  return (
    <>
      <div className={styles.overview}>
        <div className={styles.ring} style={{ background: "conic-gradient(var(--accent) " + rating.score + "%, #303d36 0)" }}>
          <div><strong>{rating.score}</strong> / 100</div>
        </div>
        <div>
          <div className={styles.eyebrow}>Session consistency</div>
          <strong className={styles.rating}>{rating.rating}</strong>
          <p>Based on your recorded movements in this set.</p>
        </div>
      </div>
      <dl className={styles.measures}>
        {rating.measures.map(({ label, hits, total }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <div aria-hidden="true"><div style={{ width: (100 * hits / total) + "%" }} /></div>
              {hits} of {total}
            </dd>
          </div>
        ))}
      </dl>
      <details className={styles.fold}>
        <summary>How the score works <ChevronDown size={16} /></summary>
        <p>Each row contributes one third of the score. We compare each rep with this set’s median
          bottom angle ({rating.typicalAngle}° ± {rules.depthDegrees}°) and duration ({seconds(rating.typicalMs)} ± {rules.tempoPercent}%).
          Completion measures the share of detected attempts that counted. A missed attempt must reach
          {" "}{attemptLimits.maxAngle}° or less, last at least {attemptLimits.minMs} ms and return to standing.</p>
        <p>Pauses, interrupted movements, an unfinished last rep and tracking confidence have no weight. This score describes consistency only.
          It cannot assess form or safety.</p>
      </details>
    </>
  );
}

function RepChart({ reps, rating }: { reps: Rep[]; rating: Rating }) {
  const longest = Math.max(...reps.map(duration));
  return (
    <details className={styles.fold}>
      <summary><ChartNoAxesColumn size={17} /> Rep breakdown <ChevronDown size={16} /></summary>
      <p>Bar length shows time in motion. Expand a rep for its phase times and tracking details.</p>
      <div className={styles.key} aria-hidden="true">
        <i />Down<i />Bottom<i />Up
      </div>
      <div className={styles.chart}>
        {reps.map((rep, i) => {
          const flag = rating?.flags[i];
          const label = flag && [flag.tempo, flag.depth].filter(Boolean).join(" · ");
          return (
            <details key={i} className={styles.rep}>
              <summary>
                <b>Rep {i + 1}</b>
                <span className={styles.track} aria-hidden="true">
                  {[rep.downMs, rep.bottomMs, rep.upMs].map((time, part) => (
                    <i key={part} style={{ width: (time * 100 / longest) + "%" }} />
                  ))}
                </span>
                <b>{seconds(duration(rep))}</b>
                <ChevronDown size={15} />
                <small data-change={!!label}>{rep.minAngle}° at bottom{flag && " · " + (label || "Consistent")}</small>
              </summary>
              <dl>
                <div><dt>Down</dt><dd>{seconds(rep.downMs)}</dd></div>
                <div><dt>Bottom</dt><dd>{seconds(rep.bottomMs)}</dd></div>
                <div><dt>Up</dt><dd>{seconds(rep.upMs)}</dd></div>
                <div><dt>Knee angle</dt><dd>{rep.minAngle}–{rep.maxAngle}°</dd></div>
                <div><dt>Hip drop</dt><dd>{rep.hipDropPct}%</dd></div>
                <div><dt>Visibility</dt><dd>{rep.visibilityPct}%</dd></div>
              </dl>
            </details>
          );
        })}
      </div>
      <p>Phase times include the tracker’s confirmation delays and exclude standing rests.
        Hip drop is relative to standing leg length in the camera view.</p>
    </details>
  );
}

function Comparison({ previous, current, rating, shared }: {
  previous: SessionResult; current: SessionResult; rating: Rating; shared: boolean;
}) {
  const prior = previous.measurements && scoreSet(previous.measurements);
  const delta = rating && prior ? rating.score - prior.score : null;
  return (
    <div className={styles.comparison}>
      <strong>Previous {shared ? "shared" : "saved"} set</strong>
      <p>{previous.reps} reps → {current.reps} reps
        {delta !== null && prior && <> · Consistency {prior.score} → {rating?.score} ({delta > 0 ? "+" : ""}{delta})</>}
      </p>
    </div>
  );
}

export default function SessionInsights({ result, previous, shared = false }: {
  result: SessionResult; previous?: SessionResult | null; shared?: boolean;
}) {
  const data = result.measurements;
  if (!data) return result.reps > maxRecordedReps
    ? <p>Sets over {maxRecordedReps} reps include totals only.</p> : null;
  const rating = scoreSet(data);
  const { notes, next } = feedback(data, rating, result.interruptions);
  return (
    <section className={styles.insights} aria-label="Session insights">
      {rating ? <Score rating={rating} /> :
        <p>A consistency rating needs at least {rules.minReps} completed reps.</p>}
      {previous && <Comparison previous={previous} current={result} rating={rating} shared={shared} />}
      {notes.length > 0 && <>
        <strong>What stood out</strong>
        <ul>{notes.map(note => <li key={note}>{note}</li>)}</ul>
      </>}
      {next && <div className={styles.tip}>
        <Lightbulb size={18} aria-hidden="true" />
        <div><strong>Next set</strong><p>{next}</p></div>
      </div>}
      {data.repetitions.length > 0 && <RepChart reps={data.repetitions} rating={rating} />}
    </section>
  );
}
