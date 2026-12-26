"use client";

import Link from "next/link";
import { ArrowDown, ArrowUpRight, Camera, ChartNoAxesColumn, ScanLine, ShieldCheck } from "lucide-react";
import Brand from "../components/Brand";
import TrackerPreview from "../components/TrackerPreview";
import SampleSet from "../components/SampleSet";
import { useAccount } from "../hooks/useAccount";

const steps = [
  { icon: Camera, title: "Set up your camera", detail: "Place your webcam at hip height. Turn sideways and step back until you’re in view from head to toe." },
  { icon: ScanLine, title: "Move at your pace", detail: "Focus on your exercise while the tracker counts each rep. Pause whenever you need a break." },
  { icon: ChartNoAxesColumn, title: "Review your set", detail: "Compare your first rep with your last. Sign in to save your results and follow your progress over time." },
];

export default function Home() {
  const { account } = useAccount();
  const showAuth = !account || (account.configured && !account.user);
  return (
    <div className="welcome">
      <header>
        <div className="wrap home-nav">
          <Brand />
          <nav aria-label="Main">
            <a href="#how">How it works</a>
            <a href="#sample">Sample session</a>
            <Link href="/tracker">Tracker</Link>
          </nav>
          <div className="home-login">
            {showAuth && <Link href="/login">Sign in</Link>}
            {account?.user && <Link href="/dashboard">Dashboard</Link>}
            <Link className="start" href={showAuth ? "/signup" : "/tracker"}>
              {showAuth ? "Sign up" : "Open tracker"} <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
      </header>
      <main>
        <div className="intro">
          <div className="wrap hero">
            <div className="pitch">
              <p className="technical"><ScanLine size={18} /> Webcam exercise tracker</p>
              <h1>See how<br />you move<span>.</span></h1>
              <p className="lead">Count reps with your webcam and see how your pace and range of motion change as you exercise. Start with bodyweight squats.</p>
              <div className="hero-actions">
                <Link className="start" href="/tracker">
                  {showAuth ? "Try as guest" : "Start a set"} <ArrowUpRight size={20} />
                </Link>
                <a className="text-action" href="#how">How it works <ArrowDown size={17} /></a>
              </div>
              <p className="device-note"><ShieldCheck size={16} /> Your video stays on your device.</p>
            </div>
            <TrackerPreview variant="landing" />
          </div>
        </div>
        <section id="how" className="wrap steps" aria-label="How it works">
          <ol>{steps.map(({ icon: Icon, title, detail }, i) => (
            <li key={title}>
              <div className="step-line"><Icon size={24} strokeWidth={1.6} /><span>0{i + 1}</span></div>
              <h2>{title}</h2><p>{detail}</p>
            </li>
          ))}</ol>
        </section>
        <SampleSet />
      </main>
      <footer className="wrap home-footer">
        <Brand homeLink={false} />
        <Link href="/privacy">Privacy</Link>
        <a href="#sample">Sample session</a>
        <Link href="/tracker">Start tracking <ArrowUpRight size={16} /></Link>
      </footer>
    </div>
  );
}
