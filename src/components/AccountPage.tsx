"use client";

import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import TrackerPreview from "./TrackerPreview";
import Brand from "./Brand";
import EmailAuth, { type AuthMode } from "./EmailAuth";
import { useAccount } from "../hooks/useAccount";

export default function AccountPage({ mode }: { mode: AuthMode }) {
  const { account, message } = useAccount();
  const signup = mode === "signup";
  return (
    <div className="welcome account-page">
      <header>
        <div className="wrap flex justify-between items-center">
          <Brand />
          <Link className="account-link flex items-center gap-2" href="/tracker">
            {account?.user ? "Open tracker" : "Try as guest"} <ArrowRight size={16} />
          </Link>
        </div>
      </header>
      <main className="wrap">
        <div className="account-visual"><TrackerPreview variant="account" /></div>
        <div>
          <section className="auth-card panel">
            {account?.user || account?.configured === false ? (
              <>
                <h1>{account.user ? "You’re signed in" : "Guest mode"}</h1>
                <p>{account.user ? account.user.email :
                  "Account access is unavailable on this installation. You can still track a set without saving it."}</p>
                <Link className="start" href="/tracker">Open tracker <ArrowRight size={18} /></Link>
              </>
            ) : (
              <>
                <nav aria-label="Account">
                  <Link href="/login" aria-current={!signup ? "page" : undefined}>Sign in</Link>
                  <Link href="/signup" aria-current={signup ? "page" : undefined}>Sign up</Link>
                </nav>
                <h1>{signup ? "Create your account" : "Welcome back"}</h1>
                {message && <p role="status">{message}</p>}
                <EmailAuth key={mode} mode={mode} onVerified={() => window.location.replace("/tracker")} />
              </>
            )}
          </section>
          <p className="device-note"><ShieldCheck size={17} /> Your video stays on your device. <Link href="/privacy">Privacy</Link></p>
        </div>
      </main>
    </div>
  );
}
