import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { SessionResult } from "../lib/sessions/result";
import SessionInsights from "./SessionInsights";

// This illustrative set never enters the user's history or the camera pipeline.
const sample: SessionResult = {
  exerciseId: "bodyweight-squat", startedAt: "2026-01-01T12:00:00Z", endedAt: "2026-01-01T12:00:32Z",
  reps: 8, activeMs: 32000, averageRepMs: 4000, averageConfidence: 0.98, interruptions: 0,
  measurements: {
    version: 1, shallow: 0, brief: 0, unfinished: 0, lowHipTravel: 0,
    repetitions: [
      [92, 1450, 400, 1350], [95, 1390, 420, 1290], [91, 1520, 460, 1320], [94, 1350, 380, 1270],
      [96, 1410, 440, 1350], [98, 1490, 360, 1250], [101, 970, 260, 870], [103, 820, 250, 830],
    ].map(([minAngle, downMs, bottomMs, upMs]) => ({
      minAngle, downMs, bottomMs, upMs, maxAngle: 172, hipDropPct: 27, visibilityPct: 98,
    })),
  },
};

export default function SampleSet() {
  return (
    <section id="sample" className="wrap sample-set" aria-labelledby="sample-title">
      <div>
        <p className="technical">Sample session · 8 squats</p>
        <h2 id="sample-title">Where did your<br />pace change?</h2>
        <p className="lead">The last two reps were faster. Open the rep breakdown to see where you picked up speed.</p>
        <Link href="/tracker" className="text-action">Start a set <ArrowUpRight size={18} /></Link>
      </div>
      <div className="panel"><SessionInsights result={sample} /></div>
    </section>
  );
}
