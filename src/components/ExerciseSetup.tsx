"use client";

import {
  Activity, AlertCircle, Camera, CircleHelp, CircleCheck, Focus, LoaderCircle,
  Maximize, Minimize, ScanLine, ShieldCheck, Sun, UserRound, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SquatGuide } from "./TrackerPreview";
import Brand from "./Brand";
import Link from "next/link";
import type { AssignedSet } from "../lib/assignments";
import { type AccountControls, useAccount } from "../hooks/useAccount";
import { ParticipantAccount, SaveSession } from "./ParticipantAccount";
import { useUnsavedResults } from "../hooks/useUnsavedResults";
import { useSquatSession } from "../hooks/useSquatSession";
import { preset, validPlan } from "../lib/sessions/workout";
import { WorkoutSetup, WorkoutTimer, WorkoutProgress } from "./Workout";
import WorkoutSummary from "./WorkoutSummary";
import { squatSettings } from "../lib/exercises/squat";
import SessionControls from "./SessionControls";
import SessionSummary, { SessionDetails } from "./SessionSummary";
import type { SessionView } from "../lib/sessions/squatSession";
import SquatMetrics from "./SquatMetrics";
import { joints, threshold, type Assessment } from "../lib/pose/tracking";

const steps = [
  { icon: Camera, title: "Set your camera at hip height", text: "Keep it level on a stable surface." },
  { icon: UserRound, title: "Turn to the side", text: "Face left or right, with one side toward the camera." },
  { icon: Focus, title: "Fit your whole body in view", text: "Step back until your head and feet are in the frame." },
];

function SetupGuide() {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="help setup-help flex items-center gap-2" aria-label="Setup help" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={18} /><span>Setup help</span>
      </button>
      <dialog ref={dialog} aria-labelledby="guide-title" onClick={event => {
        if (event.target === dialog.current) dialog.current.close();
      }}>
        <div className="p-6">
          <div className="flex items-center justify-between">
            <h2 id="guide-title">Camera and tracking help</h2>
            <button className="p-2" aria-label="Close help" onClick={() => dialog.current?.close()}><X size={20} /></button>
          </div>
          <h3>Camera blocked?</h3>
          <p>Open the site settings beside the address bar, allow camera access and retry. Close other apps using your camera.</p>
          <h3 className="flex items-center gap-2"><Sun size={18} /> Improve visibility</h3>
          <p>Use even lighting and a clear background. Make sure your hip, knee and ankle stay visible on the same side throughout the squat.</p>
          <h3>How does a rep count?</h3>
          <p>Select Start session, step back and stand sideways. Time starts once you are upright in frame. The counter looks for the hip to drop and the knee angle to reach {squatSettings.lowered}° or less, then counts on return to {squatSettings.upright}° or more. These are experimental detection settings. If tracking breaks, stand still again to resume.</p>
          <p className="mt-2">Pause freezes the count and timer while the camera stays on. Finishing turns off the camera and shows your results. Reset discards only the current set after confirmation.</p>
          <h3>How do planned workouts work?</h3>
          <p>Choose Plan workout before starting the camera. Each set begins with a three-second countdown and ends at your target. The camera stays on during rest. Skip rest to move to the next countdown or finish early to review your sets.</p>
          <h3>What does confidence mean?</h3>
          <p>The score shows the lowest visibility estimate among the three joints on the selected leg. A green indicator means that joint is in frame with at least {threshold * 100}% visibility. This measures tracking quality only.</p>
          <h3>What happens to my video?</h3>
          <p>Your browser processes the video locally. RehabMirror does not record or upload it. Saving a session sends only timestamps, summary measurements and numeric rep details to your account. Stop the camera when you’re finished.</p>
        </div>
      </dialog>
    </>
  );
}

function TrackingPanel({ pose }: { pose?: Assessment }) {
  const active = pose?.state === "tracking";
  const status = !pose ? "Waiting for camera" : active ? "Tracking " + pose.side + " leg"
    : pose.state === "missing" ? "No pose detected" : "Partial visibility";
  return (
    <section className="panel tracking">
      <div className="flex items-center justify-between gap-2">
        <h2>Pose tracking</h2>
        <Activity size={20} className={active ? "text-emerald-300" : "text-slate-400"} />
      </div>
      <p className="flex items-center gap-2 mt-3" role="status">
        <span className={active ? "dot good" : pose ? "dot weak" : "dot"} />{status}
      </p>
      <div className="mt-5 flex justify-between items-center">
        <span>Confidence</span>
        <strong>{pose ? Math.floor(pose.confidence * 100) + "%" : "—"}</strong>
      </div>
      <div className="meter"><div style={{ width: (pose?.confidence ?? 0) * 100 + "%" }} /></div>
      <ul className="flex justify-between gap-2">
        {joints.map((joint, i) => {
          const visible = pose && pose.scores[i] >= threshold;
          return (
            <li key={joint} className="flex items-center gap-2">
              <span className={visible ? "dot good" : pose ? "dot weak" : "dot"} />{joint}
              <span className="sr-only">{visible ? "visible" : pose ? "low visibility" : "waiting"}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function sessionHint(view: SessionView, planned: boolean) {
  if (view.status === "paused") return "Session paused · Camera still on";
  if (view.cue) return view.cue;
  if (view.status === "setup") return planned ? "In view · Start when ready" : "In view · Select Start session when ready";
  if (view.status === "readying") return "Stand upright and hold still to start";
  if (view.phase === "waiting") return "Stand upright to resume counting";
  return null;
}

function RepNotice({ reps }: { reps: number }) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timeout = setTimeout(() => setVisible(false), 1200);
    return () => clearTimeout(timeout);
  }, []);
  return visible ? <span className="rep-notice" aria-hidden="true">
    <CircleCheck size={20} /> Rep {reps} complete
  </span> : null;
}

export default function ExerciseSetup() {
  const account = useAccount();
  return <Tracker account={account} />;
}

export function Tracker({ account, assignment }: { account: AccountControls; assignment?: AssignedSet }) {
  const { state, start, stop, video, canvas, view, reset, arm, pause, again, skipRest } = useSquatSession();
  const [planned, setPlanned] = useState(false);
  const [plan, setPlan] = useState(preset);
  const selected = planned && !assignment ? plan : null;
  const invalidPlan = !!selected && !validPlan(selected);
  const [overlay, setOverlay] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const pose = state.status === "live" ? state.pose : undefined;
  const idle = state.status === "off" || state.status === "error";
  const pending = state.status === "requesting";
  const loading = state.status === "loading";
  const hint = pending ? "Allow camera access in your browser" : loading ? "Loading pose tracker…"
    : pose && !view.interval ? sessionHint(view, !!view.plan) : null;
  const inSession = view.status !== "setup" || !!view.interval || view.sets.length > 0;
  const step = view.done ? 2 : inSession ? 1 : 0;
  const showExpanded = expanded && !view.done;
  const error = state.status === "error" ? state.message : undefined;
  const [saved, setSaved] = useState(false);
  const canLeave = useUnsavedResults(!saved && (view.started || view.sets.length > 0));
  const restart = () => {
    if (!canLeave()) return;
    setSaved(false);
    setExpanded(false);
    again();
  };

  useEffect(() => {
    if (!expanded) return;
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) setExpanded(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [expanded]);

  return (
    <div className={showExpanded ? "expanded" : undefined}>
      <header>
        <div className="wrap flex justify-between items-center">
          <Brand homeLink={idle && !view.done} />
          <ol className="progress" aria-label="Session steps">
            {["Setup", "Session", "Summary"].map((name, index) => (
              <li key={name} aria-current={step === index ? "step" : undefined}>
                <span>{index + 1}</span>{name}
              </li>
            ))}
          </ol>
          <div className="header-actions">
            {(!inSession || view.done) && <ParticipantAccount controls={account} />}
            <SetupGuide />
          </div>
        </div>
      </header>
      {view.done && view.plan ? (
        <WorkoutSummary saved={saved} plan={view.plan} sets={view.sets} error={error} again={restart}>
          <SaveSession onSaved={() => setSaved(true)} sets={view.sets} controls={account} />
        </WorkoutSummary>
      ) : view.result ? (
        <SessionSummary saved={saved} canLeave={canLeave} result={view.result} error={error} again={assignment ? undefined : restart}>
          <SaveSession onSaved={() => setSaved(true)} key={view.result.startedAt} result={view.result} controls={account} assignment={assignment} />
        </SessionSummary>
      ) : (
        <main className="wrap">
          <div className="heading flex items-center flex-wrap gap-x-4 gap-y-2">
            <h1>Bodyweight squat</h1>
            <span className="badge flex items-center gap-1.5"><ScanLine size={16} /> Side view</span>
            {idle && account.account?.user && (
              <Link className="account-link ml-auto" href="/dashboard">Dashboard →</Link>
            )}
          </div>
          {idle && !assignment && !showExpanded && (
            <WorkoutSetup plan={plan} change={setPlan} planned={planned} toggle={setPlanned} />
          )}
          {assignment && <div className="assigned-banner">
            <strong>Assigned by {assignment.reviewer}</strong>
            <span>Target {assignment.target} reps · {view.reps} completed</span>
          </div>}
          <div className="workspace">
            <div className="viewer">
              <section aria-label="Camera preview" className="preview">
                <div className="stage">
                  <video ref={video} className={mirror ? "reflect" : ""} muted playsInline aria-label="Your webcam" />
                  <canvas ref={canvas} className={mirror ? "reflect" : ""} hidden={!overlay} aria-hidden="true" />
                  {idle && <div className="guide">
                    <SquatGuide />
                  </div>}
                  <WorkoutTimer view={view} skip={skipRest} />
                  <div className="stage-top flex items-center justify-between">
                    <span className="camera-state flex items-center gap-2" role="status">
                      <span className={idle || pending ? "dot" : "dot good"} />
                      {idle ? "Camera off" : pending ? "Requesting access"
                        : view.status === "active" ? "In session" : view.status === "paused" ? "Paused" : "Camera on"}
                    </span>
                    <button aria-label={expanded ? "Exit expanded view" : "Expand view"} className="icon-button"
                      disabled={idle && invalidPlan} onClick={() => setExpanded(!expanded)}>
                      {expanded ? <Minimize size={19} /> : <Maximize size={19} />}
                    </button>
                  </div>
                  {idle && <span className="example">Example pose</span>}
                  {view.reps > 0 && <RepNotice key={view.reps} reps={view.reps} />}
                  {hint && <div className="hint flex items-center gap-2" role="status">
                    {(pending || loading) && <LoaderCircle size={18} className="motion-safe:animate-spin shrink-0" />}
                    {hint}
                  </div>}
                </div>
                {state.status === "error" && (
                  <p role="alert" className="error flex gap-2"><AlertCircle size={19} className="shrink-0" />{state.message}</p>
                )}
                <WorkoutProgress view={view} />
                {view.status !== "setup" && <SquatMetrics view={view} pause={pause} reset={reset} />}
                <SessionControls camera={state.status} view={view} start={() => start(selected)} stop={stop} arm={arm} pause={pause}
                  invalidPlan={invalidPlan}
                  mirror={mirror} overlay={overlay} toggleMirror={() => setMirror(!mirror)}
                  toggleOverlay={() => setOverlay(!overlay)} />
              </section>
              <p className="privacy flex items-center justify-center gap-2">
                <ShieldCheck size={17} className="shrink-0" /> Video stays on your device {idle && <Link href="/privacy">Privacy</Link>}
              </p>
            </div>
            <aside>
              {view.started ? (
                <section className="panel live-details">
                  <h2>Session details</h2>
                  <SessionDetails data={view} />
                  <p>{view.status === "paused" ? "Resume when ready. Stand upright again to restart timing."
                    : view.plan ? "Each set ends at your target. Finish workout at any time to review your results."
                    : "Finish the session to turn off your camera and review the set."}</p>
                </section>
              ) : (
                <section className="panel instructions">
                  <h2>Camera setup</h2>
                  <ol>
                    {steps.map(({ icon: Icon, title, text }) => (
                      <li key={title} className="flex items-start gap-3.5">
                        <span className="step-icon shrink-0"><Icon size={21} /></span>
                        <div><h3>{title}</h3><p>{text}</p></div>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <TrackingPanel pose={pose} />
            </aside>
          </div>
        </main>
      )}
    </div>
  );
}
