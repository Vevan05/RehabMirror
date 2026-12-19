"use client";

import {
  Activity, AlertCircle, Camera, CircleHelp, FlipHorizontal2, Focus, LoaderCircle,
  Maximize, Minimize, ScanLine, ShieldCheck, Sun, UserRound, Video, VideoOff, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useSquatSession } from "../hooks/useSquatSession";
import { squatSettings } from "../lib/exercises/squat";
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
      <button className="help flex items-center gap-2" onClick={() => dialog.current?.showModal()}>
        <CircleHelp size={18} /> Setup help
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
          <p>Stand still to start the timer. The counter looks for the hip to drop and the knee angle to reach {squatSettings.lowered}° or less, then counts on return to {squatSettings.upright}° or more. These are experimental detection settings. If tracking breaks, stand still again to resume.</p>
          <p className="mt-2">Time includes pauses. Reset clears reps and time. Stop keeps both visible until you reset or restart the camera.</p>
          <h3>What does confidence mean?</h3>
          <p>The score shows the lowest visibility estimate among the three joints on the selected leg. A green indicator means that joint is in frame with at least {threshold * 100}% visibility. This measures tracking quality only.</p>
          <h3>What happens to my video?</h3>
          <p>Your browser processes the video locally. RehabMirror does not record or upload it. Stop the camera when you’re finished.</p>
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
        <Activity size={20} className={active ? "text-teal-600" : "text-slate-400"} />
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

export default function ExerciseSetup() {
  const { state, start, stop, video, canvas, stats, reset } = useSquatSession();
  const [overlay, setOverlay] = useState(true);
  const [mirror, setMirror] = useState(true);
  const [expanded, setExpanded] = useState(false);
  const pose = state.status === "live" ? state.pose : undefined;
  const idle = state.status === "off" || state.status === "error";
  const pending = state.status === "requesting";
  const loading = state.status === "loading";
  const hint = pending ? "Allow camera access in your browser" : loading ? "Loading pose tracker…"
    : pose?.state === "missing" ? "Step into view, head to toe"
    : pose?.state === "partial" ? "Keep your hip, knee and ankle in view"
    : pose && stats.phase === "waiting" ? (stats.started ? "Stand upright to resume counting" : "Stand upright and hold still to begin") : null;

  useEffect(() => {
    if (!expanded) return;
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [expanded]);

  return (
    <div className={expanded ? "expanded" : undefined}>
      <header>
        <div className="wrap flex justify-between items-center">
          <div className="brand flex items-center gap-2.5">
            <span className="logo"><Activity size={25} strokeWidth={2.7} /></span>RehabMirror
          </div>
          <SetupGuide />
        </div>
      </header>
      <main className="wrap">
        <div className="heading flex items-center flex-wrap gap-x-4 gap-y-2">
          <h1>Bodyweight squat</h1>
          <span className="badge flex items-center gap-1.5"><ScanLine size={16} /> Side view</span>
        </div>
        <div className="workspace">
          <div className="viewer">
            <section aria-label="Camera preview" className="preview">
              <div className="stage">
                <video ref={video} className={mirror ? "reflect" : ""} muted playsInline aria-label="Your webcam" />
                <canvas ref={canvas} className={mirror ? "reflect" : ""} hidden={!overlay} aria-hidden="true" />
                {idle && <div className="guide" role="img" aria-label="Example side view of a squat with the hip, knee and ankle highlighted" />}
                <div className="stage-top flex items-center justify-between">
                  <span className="camera-state flex items-center gap-2" role="status">
                    <span className={idle || pending ? "dot" : "dot good"} />
                    {idle ? "Camera off" : pending ? "Requesting access" : "Camera on"}
                  </span>
                  <button aria-label={expanded ? "Exit expanded view" : "Expand view"} className="icon-button"
                    onClick={() => setExpanded(!expanded)}>
                    {expanded ? <Minimize size={19} /> : <Maximize size={19} />}
                  </button>
                </div>
                {idle && <span className="example">Example pose</span>}
                {hint && <div className="hint flex items-center gap-2" role="status">
                  {(pending || loading) && <LoaderCircle size={18} className="motion-safe:animate-spin shrink-0" />}
                  {hint}
                </div>}
              </div>
              {state.status === "error" && (
                <p role="alert" className="error flex gap-2"><AlertCircle size={19} className="shrink-0" />{state.message}</p>
              )}
              <SquatMetrics stats={stats} live={!!pose} reset={reset} />
              <div className="controls flex items-center justify-between">
                <button className="start flex gap-2.5 items-center justify-center" onClick={idle ? start : stop}>
                  {idle ? <Video size={20} /> : <VideoOff size={20} />}
                  {state.status === "error" ? "Try again" : idle ? "Start camera" : pending ? "Cancel" : "Stop camera"}
                </button>
                <div className="flex items-center gap-5">
                  <button role="switch" aria-checked={overlay} className="toggle flex items-center gap-3"
                    onClick={() => setOverlay(!overlay)}>
                    Pose overlay <span className="switch" />
                  </button>
                  <button aria-label="Mirror video" aria-pressed={mirror} title="Mirror video"
                    className="mirror" onClick={() => setMirror(!mirror)}>
                    <FlipHorizontal2 size={20} />
                  </button>
                </div>
              </div>
            </section>
            <p className="privacy flex items-center justify-center gap-2">
              <ShieldCheck size={17} className="shrink-0" /> Video stays on your device
            </p>
          </div>
          <aside>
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
            <TrackingPanel pose={pose} />
          </aside>
        </div>
      </main>
    </div>
  );
}
