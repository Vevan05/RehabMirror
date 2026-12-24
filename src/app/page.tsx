"use client";

import Link from "next/link";
import { ArrowRight, Camera, ChartNoAxesColumn, PersonStanding, ShieldCheck } from "lucide-react";
import Brand from "../components/Brand";
import TrackerPreview from "../components/TrackerPreview";
import { useAccount } from "../hooks/useAccount";

const steps = [
  { icon: Camera, title: "Set up your camera", detail: "Turn sideways and step back until your whole body is in view." },
  { icon: PersonStanding, title: "Complete your set", detail: "Watch your knee angle change and see each rep count as you stand back up." },
  { icon: ChartNoAxesColumn, title: "Review your results", detail: "Compare rep timing and depth, see what changed and save your results to history." },
];

export default function Home() {
  const { account } = useAccount();
  const showAuth = !account || (account.configured && !account.user);
  return (
    <div className="welcome">
      <header>
        <div className="wrap flex justify-between items-center">
          <Brand />
          <nav aria-label="Main">
            <a href="#how">How it works</a>
            {showAuth && <Link href="/login">Sign in</Link>}
            {account?.user && <Link href="/dashboard">Dashboard</Link>}
            <Link className="start" href={showAuth ? "/signup" : "/tracker"}>
              {showAuth ? "Sign up" : "Open tracker"}
            </Link>
          </nav>
        </div>
      </header>
      <main>
        <div className="intro">
          <div className="wrap hero">
            <div className="pitch">
              <p className="eyebrow">Webcam squat tracker</p>
              <h1>Make every<br /><span>squat count.</span></h1>
              <p className="lead">Track your reps, knee angle and active time as you move. All you need is a webcam and a little room to squat.</p>
              <div className="hero-actions">
                <Link className="start" href={showAuth ? "/signup" : "/tracker"}>
                  {showAuth ? "Create account" : "Open tracker"} <ArrowRight size={19} />
                </Link>
                {showAuth && <Link className="secondary" href="/tracker">Try as guest</Link>}
              </div>
              <p className="device-note"><ShieldCheck size={17} /> Your video stays on your device.</p>
            </div>
            <TrackerPreview />
          </div>
        </div>
        <section id="how" className="wrap steps" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
          <ol>{steps.map(({ icon: Icon, title, detail }, i) => (
            <li key={title}>
              <div className="step-icon"><Icon size={23} /></div>
              <div><h3>{i + 1}. {title}</h3><p>{detail}</p></div>
            </li>
          ))}</ol>
        </section>
      </main>
    </div>
  );
}
