import { Flag, FlipHorizontal2, Pause, Play, Video, VideoOff, X } from "lucide-react";
import type { CameraState } from "../lib/camera";
import type { WorkoutView } from "../hooks/useSquatSession";

type Props = {
  invalidPlan?: boolean;
  camera: CameraState["status"];
  view: WorkoutView;
  start: () => void;
  stop: () => void;
  arm: () => void;
  pause: () => void;
  mirror: boolean;
  overlay: boolean;
  toggleMirror: () => void;
  toggleOverlay: () => void;
};

export default function SessionControls({
  camera, view, invalidPlan, start, stop, arm, pause, mirror, overlay, toggleMirror, toggleOverlay,
}: Props) {
  const idle = camera === "off" || camera === "error";
  const active = view.status === "active" || (view.interval !== null && !view.intervalPaused);
  const finishing = view.started || view.sets.length > 0;
  const begin = view.plan ? (view.sets.length ? "Start next set" : "Start workout") : "Start session";
  const preparing = view.status === "readying";
  return (
    <div className="controls flex items-center justify-between">
      <div className="session-actions">
        {camera !== "live" ? (
          <button className="start" disabled={idle && invalidPlan} onClick={idle ? start : stop}>
            {idle ? <Video size={20} /> : <VideoOff size={20} />}
            {camera === "error" ? "Try again" : idle ? "Start camera" : "Cancel"}
          </button>
        ) : (
          <>
            <button className="start" onClick={active || preparing ? pause : arm}>
              {active ? <Pause size={18} /> : preparing ? <X size={18} /> : <Play size={18} />}
              {active ? "Pause" : preparing ? "Cancel" : view.started || view.intervalPaused ? "Resume" : begin}
            </button>
            <button className="secondary" onClick={stop}>
              {finishing ? <Flag size={17} /> : <VideoOff size={17} />}
              {finishing ? (view.plan ? "Finish workout" : "Finish session") : "Stop camera"}
            </button>
          </>
        )}
      </div>
      <div className="display-actions flex items-center gap-4">
        <button role="switch" aria-checked={overlay} className="toggle flex items-center gap-3"
          onClick={toggleOverlay}>
          Pose overlay <span className="switch" />
        </button>
        <button aria-label="Mirror video" aria-pressed={mirror} title="Mirror video"
          className="mirror" onClick={toggleMirror}>
          <FlipHorizontal2 size={20} />
        </button>
      </div>
    </div>
  );
}
