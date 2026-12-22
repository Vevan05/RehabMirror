import { Activity, ScanLine, Timer, TriangleRight } from "lucide-react";

export default function TrackerPreview() {
  return (
    <figure className="tracker-preview" aria-label="Example squat session">
      <figcaption>
        <span><ScanLine size={18} /> Tracker preview</span>
        <span>Side view</span>
      </figcaption>
      <div className="sample-pose" role="img" aria-label="Side view of a squat with hip, knee and ankle tracking" />
      <dl>
        <div><dt><Activity /> Reps</dt><dd>08</dd></div>
        <div><dt><Timer /> Active time</dt><dd>00:42</dd></div>
        <div><dt><TriangleRight /> Knee angle</dt><dd>81°</dd></div>
      </dl>
    </figure>
  );
}
