import Image from "next/image";
import { useState } from "react";
import { ScanLine } from "lucide-react";

export function SquatGuide() {
  return (
    <Image src="/squat.svg" alt="Side-view squat with the hip, knee and ankle marked"
      width={500} height={400} unoptimized />
  );
}

const illustrations = {
  landing: {
    src: "/artwork/runner", alt: "Silhouette of a runner in full stride", width: 1280, height: 1032,
    credit: "Clker-Free-Vector-Images", href: "https://pixabay.com/vectors/runner-athlete-sprint-race-black-311737/",
  },
  account: {
    src: "/artwork/squat", alt: "Woman demonstrating a squat stretch", width: 1139, height: 1280,
    credit: "kropekk_pl", href: "https://pixabay.com/vectors/sport-sporty-squat-squats-285773/",
  },
};

export default function TrackerPreview({ variant }: { variant: keyof typeof illustrations }) {
  const [guide, setGuide] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const interactive = variant === "landing";
  const showGuide = guide || (!interactive && unavailable);
  const art = illustrations[variant];
  return (
    <figure className="tracker-preview" aria-label={interactive ? "Runner illustration and squat tracking guide" : "Squat illustration"}>
      <div className={showGuide ? "preview-art joint-guide" : "preview-art"}>
        {showGuide ? <SquatGuide /> : unavailable ? (
          <span className="runner-fallback" role="img" aria-label={art.alt}>🏃</span>
        ) : (
          <Image src={art.src} alt={art.alt} width={art.width} height={art.height}
            unoptimized loading={interactive ? "eager" : "lazy"} fetchPriority={interactive ? "high" : "auto"}
            onError={() => setUnavailable(true)} />
        )}
      </div>
      <figcaption>
        {showGuide ? <span>Squat guide</span> : unavailable ? <span>Exercise tracker</span> :
          <a href={art.href} target="_blank" rel="noopener noreferrer" aria-label={`Art by ${art.credit} on Pixabay`}>
            {interactive ? "Art via Pixabay" : `Art by ${art.credit}`}
          </a>}
        {interactive && (
          <button type="button" aria-pressed={guide} aria-label="Tracking guide"
            onClick={() => setGuide(!guide)}>
            <ScanLine size={17} /> {guide ? "Show illustration" : "Show tracking guide"}
          </button>
        )}
      </figcaption>
    </figure>
  );
}
