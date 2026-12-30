"use client";
// Public booking page: /book/<company public key>
import { use, useCallback, useEffect, useState } from "react";

type Slot = { id: string; label: string; minutes: number };

export default function BookPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = use(params);
  const [data, setData] = useState<{ company: string; slots: Slot[] } | null>(null);
  const [f, setF] = useState({ slotId: "", name: "", phone: "", website: "" });
  const [msg, setMsg] = useState("");
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch(`/api/public/book/${key}`);
    const j = await r.json();
    if (r.ok) setData(j); else setMsg(j.error);
  }, [key]);
  useEffect(() => { load(); }, [load]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const r = await fetch(`/api/public/book/${key}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json();
    setBusy(false);
    if (r.ok) setDone(j.when || "OK"); else { setMsg(j.error); load(); }
  }
  return (
    <div className="shell" style={{ display: "block", maxWidth: 480, margin: "0 auto", padding: 20 }}>
      <h1>{data?.company || "Appointment"}</h1>
      {done ? <div className="card">Appointment confirm: <b>{done}</b></div> : (
        <form className="card" onSubmit={submit}>
          <label>Somoy</label>
          <select required value={f.slotId} onChange={(e) => setF({ ...f, slotId: e.target.value })}>
            <option value="">{data && !data.slots.length ? "Ekhon kono somoy khali nai" : "Somoy select korun"}</option>
            {data?.slots.map((s) => <option key={s.id} value={s.id}>{s.label} ({s.minutes} min)</option>)}
          </select>
          <label>Nam</label><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <label>Phone</label><input required inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
          <input tabIndex={-1} autoComplete="off" style={{ display: "none" }} value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          {msg && <p style={{ color: "var(--red)" }}>{msg}</p>}
          <button className="btn primary" style={{ marginTop: 12 }} disabled={busy}>Book koro</button>
        </form>
      )}
    </div>
  );
}
