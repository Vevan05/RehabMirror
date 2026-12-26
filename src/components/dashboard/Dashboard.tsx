"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, LayoutGrid, Users } from "lucide-react";
import Brand from "../Brand";
import { ParticipantAccount } from "../ParticipantAccount";
import { AccountError, accountMessage, requestAccount, useAccount, type AccountControls } from "../../hooks/useAccount";
import type { ReviewLink } from "../../lib/assignments";
import Connections from "./Connections";
import ActivityOverview from "./ActivityOverview";
import AssignmentList from "./AssignmentList";

function Workspace({ id, expire }: { id: string; expire: AccountControls["expire"] }) {
  const [links, setLinks] = useState<ReviewLink[] | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [selected, select] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    requestAccount<{ links: ReviewLink[] }>("assignments", "GET", undefined, id)
      .then(data => {
        if (cancelled) return;
        setLinks(data.links);
        setError("");
        setBusy(false);
        select(old => data.links.some(link => link.id === old) ? old : "");
      })
      .catch(error => {
        if (cancelled) return;
        if (error instanceof AccountError && error.status === 401) expire();
        else {
          setError(accountMessage(error));
          setLinks(null);
          setBusy(false);
        }
      });
    return () => { cancelled = true; };
  }, [id, expire, revision]);

  useEffect(() => {
    if (busy) return;
    const onFocus = () => refresh(n => n + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [busy]);

  function reload() {
    setError("");
    setNotice("");
    setBusy(true);
    refresh(n => n + 1);
  }

  async function update(body: object, message: string, remove = false) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestAccount("assignments", remove ? "DELETE" : "POST", body, id);
      setNotice(message);
      refresh(n => n + 1);
      return true;
    } catch (error) {
      if (error instanceof AccountError && error.status === 401) expire();
      else setError(accountMessage(error));
      setBusy(false);
      return false;
    }
  }

  const connections = links?.filter(link => link.role === (reviewing ? "reviewer" : "participant")) ?? [];
  const shown = reviewing && selected ? connections.filter(link => link.id === selected) : connections;

  return (
    <>
      <div className="dash-tools">
        <h1>Dashboard</h1>
        <div role="group" aria-label="Dashboard view">
          {["My assignments", "Reviewer"].map((title, i) => (
            <button key={title} aria-pressed={reviewing === !!i} disabled={busy} onClick={() => {
              setReviewing(i === 1); setNotice(""); if (links) setError("");
            }}>{i ? <Users size={16} /> : <LayoutGrid size={16} />}{title}</button>
          ))}
        </div>
        {reviewing && connections.length > 0 && <select aria-label="Filter by participant" value={selected}
          onChange={e => select(e.target.value)}>
          <option value="">All participants</option>
          {connections.map(link => <option key={link.id} value={link.id}>{link.participant} · {link.id.slice(0, 6)}</option>)}
        </select>}
        <button className="account-link flex gap-2 items-center" disabled={busy} onClick={reload}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status" className="dash-notice">{notice}</p>}
      {links ? <>
        <ActivityOverview links={shown} reviewing={reviewing} id={id} revision={revision} expire={expire} />
        <div className="workspace">
          <AssignmentList key={reviewing ? selected || "reviewer" : "participant"} links={shown} reviewing={reviewing} />
          <Connections key={String(reviewing)} reviewing={reviewing} links={connections} id={id}
            selected={selected} select={select} update={update} busy={busy} />
        </div>
      </> : !error && <p role="status">Loading assignments…</p>}
    </>
  );
}

export default function Dashboard() {
  const controls = useAccount();
  const user = controls.account?.user;
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <Brand />
          <div className="header-actions">
            <ParticipantAccount controls={controls} />
            <Link className="start dash-tracker" href="/tracker">Tracker <ArrowUpRight size={17} /></Link>
          </div>
        </div>
      </header>
      <main className="dashboard wrap">
        {user ? <Workspace key={user.id} id={user.id} expire={controls.expire} /> :
          <section className="panel dashboard-login">
            <h1>Dashboard</h1>
            {!controls.account ? <p>Checking account…</p> : controls.account.configured ? <>
              <p>{controls.message || "Sign in to connect with a reviewer or assign squat sets."}</p>
              <button className="account-link mt-3" onClick={controls.show}>Sign in to the dashboard</button>
            </> : <p>Assignments require participant accounts. You can still use the tracker as a guest.</p>}
          </section>}
      </main>
    </>
  );
}
