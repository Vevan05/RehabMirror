import { Copy, UserPlus } from "lucide-react";
import { useState } from "react";
import type { ReviewLink } from "../../lib/assignments";

type Update = (body: object, message: string, remove?: boolean) => Promise<boolean>;

export default function Connections({ reviewing, links, id, selected, select, update, busy }: {
  reviewing: boolean; links: ReviewLink[]; id: string; selected: string;
  select: (id: string) => void; update: Update; busy: boolean;
}) {
  const [copy, setCopy] = useState("");
  const [disconnect, setDisconnect] = useState("");

  async function copyId() {
    try {
      await navigator.clipboard.writeText(id);
      setCopy("Copied");
    } catch {
      setCopy("Select and copy the ID above");
    }
  }

  if (reviewing) return (
    <aside aria-label="Reviewer tools">
      <section className="panel">
        <h2>Your reviewer ID</h2>
        <p>Share this ID directly with a participant. They enter it under My assignments to connect with you.</p>
        <code>{id}</code>
        <button className="account-link flex items-center gap-2" onClick={copyId}>
          <Copy size={16} /> {copy || "Copy reviewer ID"}
        </button>
      </section>
      <section className="panel">
        <h2>Assign a squat set</h2>
        {!links.length ? <p>Waiting for a participant to connect. Refresh after they enter your ID.</p> :
          <form className="account-form" onSubmit={async event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const linkId = String(data.get("link"));
            if (await update({ action: "assign", linkId, target: Number(data.get("target")) }, "Squat set assigned.")) {
              select(linkId);
            }
          }}>
            <label>Participant
              <select key={selected} name="link" defaultValue={selected} required>
                <option value="" disabled>Select a participant</option>
                {links.map(link => <option key={link.id} value={link.id}>{link.participant} · {link.id.slice(0, 6)}</option>)}
              </select>
            </label>
            <label>Target reps<input name="target" type="number" required min={1} max={100} defaultValue={10} /></label>
            <button className="start" disabled={busy}>Assign set</button>
          </form>}
      </section>
    </aside>
  );

  return (
    <aside aria-label="Connections">
      {links.length > 0 && <section className="panel">
        <h2>My reviewers</h2>
        {links.map(link => <div className="connection" key={link.id}>
          <strong>{link.reviewer}</strong>
          {disconnect === link.id ? <>
            <p>Disconnecting removes these assignments and ends access to your results. Your sessions stay in History.</p>
            <div className="flex gap-4">
              <button className="account-link" onClick={() => setDisconnect("")}>Cancel</button>
              <button className="account-link text-red-700" disabled={busy}
                onClick={() => update({ linkId: link.id }, "Reviewer disconnected.", true)}>Confirm disconnect</button>
            </div>
          </> : <button className="account-link" onClick={() => setDisconnect(link.id)}>Disconnect</button>}
        </div>)}
      </section>}
      <section className="panel">
        <h2>Connect a reviewer</h2>
        <p>Ask your reviewer for their ID. They can assign sets and see results you submit to them. Your other sessions stay private.</p>
        <form className="account-form" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          if (await update({ action: "connect", reviewerId: String(data.get("reviewerId")).trim(),
            participant: data.get("participant"), reviewer: data.get("reviewer") }, "Reviewer connected.")) form.reset();
        }}>
          <label>Your display name<input name="participant" required maxLength={50} placeholder="Name your reviewer will see" /></label>
          <label>Reviewer name<input name="reviewer" required maxLength={50} placeholder="Name shown on your sets" /></label>
          <label>Reviewer ID<input name="reviewerId" required maxLength={50} placeholder="Paste the ID here" /></label>
          <p>Both names are shared. Check the ID with your reviewer before connecting.</p>
          <button className="start flex justify-center items-center gap-2" disabled={busy}>
            <UserPlus size={18} /> Connect reviewer
          </button>
        </form>
      </section>
    </aside>
  );
}
