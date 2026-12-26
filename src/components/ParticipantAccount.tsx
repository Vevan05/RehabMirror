import DownloadResults from "./DownloadResults";
import SessionInsights from "./SessionInsights";
import type { AssignedSet } from "../lib/assignments";
import { useEffect, useRef, useState } from "react";
import { Bookmark, ChevronDown, CircleCheck, History, UserRound, X } from "lucide-react";
import {
  AccountError, accountMessage, requestAccount, type AccountControls, type Participant,
} from "../hooks/useAccount";
import EmailAuth, { type AuthMode } from "./EmailAuth";
import { compareSets } from "../lib/analysis/workout";
import { WorkoutBreakdown } from "./WorkoutSummary";
import type { HistoryEntry } from "../lib/sessions/storage";
import { formatTime, type SessionResult } from "../lib/sessions/result";
import { SessionDetails } from "./SessionSummary";

function InlineAuth({ controls }: { controls: AccountControls }) {
  const [mode, setMode] = useState<AuthMode>("login");
  return (
    <>
      {controls.message && <p role="status">{controls.message}</p>}
      <EmailAuth key={mode} mode={mode} onVerified={user => {
        controls.change(user);
        controls.hide();
      }} />
      <button className="account-link mt-4" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
        {mode === "login" ? "New here? Sign up" : "Already registered? Sign in"}
      </button>
    </>
  );
}

type HistoryPage = { sessions: HistoryEntry[]; previous?: HistoryEntry | null; more: boolean };

export function HistoryItem({ entry, previous }: { entry: HistoryEntry; previous?: HistoryEntry | null }) {
  const priorSet = previous && "sets" in previous ? previous.sets.at(-1) : previous;
  return (
    <details className="saved-session">
      <summary>
        <div>
          <strong>{"sets" in entry ? "Squat workout" : "Bodyweight squat"}</strong>
          {"sets" in entry && <small> · {entry.sets.length} {entry.sets.length === 1 ? "set" : "sets"}</small>}
          <time dateTime={entry.startedAt}>{new Date(entry.startedAt).toLocaleString(undefined, {
            dateStyle: "medium", timeStyle: "short",
          })}</time>
        </div>
        <span>{entry.reps} {entry.reps === 1 ? "rep" : "reps"} · {formatTime(entry.activeMs)}</span>
        <ChevronDown size={16} />
      </summary>
      {"sets" in entry ? <WorkoutBreakdown review={compareSets(entry.sets)} /> : (
        <>
          <SessionInsights result={entry} previous={priorSet} />
          <SessionDetails data={entry} />
        </>
      )}
      <DownloadResults entry={entry} />
    </details>
  );
}

function HistoryList({ user, controls }: { user: Participant; controls: AccountControls }) {
  const [page, setPage] = useState(0);
  const [attempt, retry] = useState(0);
  const [history, setHistory] = useState<HistoryPage | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { expire } = controls;

  useEffect(() => {
    let cancelled = false;
    requestAccount<HistoryPage>("sessions?page=" + page, "GET", undefined, user.id)
      .then(data => { if (!cancelled) setHistory(data); })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) expire();
        else setError(accountMessage(error));
      });
    return () => { cancelled = true; };
  }, [user.id, page, attempt, expire]);

  function load(index: number) {
    setHistory(null);
    setError("");
    setPage(index);
    retry(n => n + 1);
  }

  async function signOut() {
    setBusy(true);
    try {
      await requestAccount("account", "DELETE");
      controls.change(null);
      controls.hide();
    } catch (error) {
      setError(accountMessage(error));
      setBusy(false);
    }
  }

  return (
    <>
      <div className="account-user">
        <span>{user.email}</span>
        <button className="account-link" onClick={signOut} disabled={busy}>Sign out</button>
      </div>
      {error && <p role="alert" className="error">{error} <button onClick={() => load(page)}>Retry</button></p>}
      {!history && !error && <p role="status">Loading history…</p>}
      {history?.sessions.length === 0 && <p>No saved sessions yet. Choose Save session after a set to add it here.</p>}
      {history?.sessions.map((entry, index) => (
        <HistoryItem key={entry.id} entry={entry} previous={history.sessions[index + 1] ?? history.previous} />
      ))}
      <div className="flex justify-between mt-4">
        {page > 0 && <button className="account-link" onClick={() => load(page - 1)}>Newer entries</button>}
        {history?.more && <button className="account-link ml-auto" onClick={() => load(page + 1)}>Older entries</button>}
      </div>
    </>
  );
}

export function ParticipantAccount({ controls }: { controls: AccountControls }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { open, account } = controls;
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);

  if (!account) return null;
  const label = !account.configured ? "Guest mode" : account.user ? "History" : "Sign in";
  return (
    <>
      <button className="help flex items-center gap-2" onClick={controls.show}>
        {account.user ? <History size={18} /> : <UserRound size={18} />}{label}
      </button>
      <dialog className="account-dialog" ref={dialog} onCancel={controls.hide} aria-labelledby="account-title">
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 id="account-title">{account.user ? "Session history" : account.configured ? "Your account" : label}</h2>
            <button className="p-2" aria-label="Close account" onClick={controls.hide}><X size={20} /></button>
          </div>
          {open && (!account.configured
            ? <p>Session saving is unavailable on this installation. You can still track squats and review your latest summary until you restart or reload.</p>
            : account.user ? <HistoryList user={account.user} controls={controls} /> : <InlineAuth controls={controls} />)}
        </div>
      </dialog>
    </>
  );
}

type SaveProps = { controls: AccountControls; onSaved?: () => void } & (
  | { result: SessionResult; assignment?: AssignedSet; sets?: never }
  | { sets: readonly SessionResult[]; result?: never; assignment?: never }
);

export function SaveSession({ result, controls, assignment, sets, onSaved }: SaveProps) {
  const [saving, setSaving] = useState(false);
  const [savedBy, setSavedBy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const user = controls.account?.user;
  if (!controls.account?.configured) return null;
  if (!user) return <button className="save-button" onClick={controls.show}>Sign in to save this {sets ? "workout" : "session"}</button>;
  if (assignment && user.id !== assignment.owner) {
    return <p role="alert" className="error">Sign back in with the original participant account to submit this set.</p>;
  }
  if (savedBy === user.id) return (
    <button className="save-button saved" onClick={controls.show}><CircleCheck size={18} /> Saved · View history</button>
  );

  async function save(id: string) {
    setSaving(true);
    setError("");
    try {
      const body = sets ? { sets } : assignment ? { ...result, assignmentId: assignment.id } : result;
      await requestAccount("sessions", "POST", body, id);
      setSavedBy(id);
      onSaved?.();
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) {
        controls.expire();
        controls.show();
      } else setError(accountMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <p className="save-account">Save to {user.email}{sets ? " · Saved as one private workout with set details" : result.measurements && " · Includes rep details"}</p>
      {assignment && <p className="save-account">Target {assignment.target} reps. Submitting shares this summary{result.measurements && " and rep details"} with <strong>{assignment.reviewer}</strong> and closes the assignment.</p>}
      <button className="save-button" onClick={() => save(user.id)} disabled={saving}>
        <Bookmark size={17} /> {saving ? "Saving…" : assignment ? "Save and share result" : sets ? "Save workout" : "Save session"}
      </button>
      {error && <p role="alert" className="error mb-3">{error}</p>}
    </>
  );
}
