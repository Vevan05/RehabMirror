import { Download } from "lucide-react";
import type { HistoryEntry } from "../lib/sessions/storage";

export function resultFile(entry: HistoryEntry) {
  const sets = "sets" in entry ? entry.sets : [entry];
  return {
    version: 1,
    type: "sets" in entry ? "workout" : "session",
    sets: sets.map(({ exerciseId, startedAt, endedAt, activeMs, reps, averageRepMs,
      interruptions, averageConfidence, measurements }) => ({
      exerciseId, startedAt, endedAt, activeMs, reps, averageRepMs, interruptions, averageConfidence, measurements,
    })),
  };
}

export default function DownloadResults({ entry }: { entry: HistoryEntry }) {
  function download() {
    const data = resultFile(entry);
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `RehabMirror-${data.type}-${entry.startedAt.slice(0, 19).replaceAll(":", "-")}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <button className="account-link inline-flex items-center gap-2 min-h-11 mb-2" onClick={download}>
      <Download size={16} /> Download results
    </button>
  );
}
