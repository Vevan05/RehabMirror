"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accountMessage, requestAccount, useAccount, AccountError } from "../hooks/useAccount";
import type { AssignedSet } from "../lib/assignments";
import { Tracker } from "./ExerciseSetup";
import { ParticipantAccount } from "./ParticipantAccount";
import Brand from "./Brand";

export default function AssignedTracker({ id }: { id: string }) {
  const controls = useAccount();
  const [task, setTask] = useState<AssignedSet | null>(null);
  const [error, setError] = useState("");
  const user = controls.account?.user;
  const { expire } = controls;

  useEffect(() => {
    if (!user || task) return;
    let cancelled = false;
    requestAccount<AssignedSet>("assignments?id=" + encodeURIComponent(id), "GET", undefined, user.id)
      .then(result => { if (!cancelled) setTask(result); })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) expire();
        else setError(accountMessage(error));
      });
    return () => { cancelled = true; };
  }, [user, id, task, expire]);

  // Keep a finished set mounted during reauthentication. SaveSession checks its owner.
  if (task) return <Tracker account={controls} assignment={task} />;
  return (
    <>
      <header><div className="wrap flex items-center justify-between">
        <Brand /><ParticipantAccount controls={controls} />
      </div></header>
      <main className="summary wrap">
        <section className="panel">
          <h1>Assigned squat set</h1>
          {error ? <p className="error" role="alert">{error}</p> : <p className="mt-4" role="status">
            {!controls.account || user ? "Loading assignment…" : "Sign in with the account that received this set."}
          </p>}
          <Link className="account-link inline-block mt-5" href="/dashboard">Back to dashboard</Link>
        </section>
      </main>
    </>
  );
}
