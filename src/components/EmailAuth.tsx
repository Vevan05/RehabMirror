"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Mail } from "lucide-react";
import { accountMessage, requestAccount, type Participant } from "../hooks/useAccount";

export type AuthMode = "login" | "signup";

export default function EmailAuth({ mode, onVerified }: {
  mode: AuthMode;
  onVerified: (user: Participant) => void;
}) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signup = mode === "signup";

  // A link normally opens in a new tab. Update the original tab in place
  // so a participant can save their in-memory summary after verification.
  useEffect(() => {
    if (!sent) return;
    let cancelled = false;
    async function checkLink() {
      try {
        const { user } = await requestAccount<{ user: Participant | null }>("account");
        if (!cancelled && user?.email.toLowerCase() === email.trim().toLowerCase()) onVerified(user);
      } catch {
        if (!cancelled) setError("Could not check sign-in. Return to this tab to retry.");
      }
    }
    window.addEventListener("focus", checkLink);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", checkLink);
    };
  }, [sent, email, onVerified]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const code = sent ? new FormData(event.currentTarget).get("code") : undefined;
    setBusy(true);
    setError("");
    try {
      const result = await requestAccount<{ user?: Participant }>("account", "POST", { email, code, mode });
      if (result.user) onVerified(result.user);
      else setSent(true);
    } catch (error) {
      setError(accountMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} method="post" className="account-form">
      {sent ? (
        <>
          <p role="status">Check <strong>{email}</strong>. Open the latest link in this browser, then return to this tab. If the email contains a code, enter it below.</p>
          <label>Email code
            <input key="code" name="code" inputMode="numeric" autoComplete="one-time-code"
              pattern="[0-9]{6,10}" required disabled={busy} />
          </label>
        </>
      ) : (
        <>
          <p>{signup ? "Create an account to save your sets and review your progress."
            : "Use the email address you signed up with to access your saved sessions."} We’ll email you a sign-in link or a one-time code.</p>
          <label>Email address
            <span className="email-input">
              <Mail size={18} />
              <input key="email" name="email" type="email" autoComplete="email" placeholder="you@example.com"
                required maxLength={254} disabled={busy} value={email} onChange={e => setEmail(e.target.value)} />
            </span>
          </label>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="start flex items-center justify-center gap-2" disabled={busy}>
        {busy ? "Please wait…" : sent ? "Verify and sign in" : signup ? "Send sign-up email" : "Send sign-in email"}
        <ArrowRight size={18} />
      </button>
      {sent && <button type="button" className="account-link" disabled={busy}
        onClick={() => { setSent(false); setError(""); }}>Change email or resend</button>}
    </form>
  );
}
