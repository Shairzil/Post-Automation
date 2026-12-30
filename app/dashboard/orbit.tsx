"use client";
// Control & Growth: command panel, mash er approval, alert/audit, booking, AI visibility, CRM import, agency
import { useCallback, useEffect, useState } from "react";
import type { P } from "./growth";

type Any = any;

async function api(path: string, opts: { method?: string; body?: unknown } = {}) {
  const res = await fetch(`/api/${path}`, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) window.location.href = "/";
  if (!res.ok) throw new Error(data.error || "Problem hoyeche");
  return data;
}
const when = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" }) : "-");
const thisMonth = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 7);
const today = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 10);

function useData(path: string, notify: P["notify"]) {
  const [data, setData] = useState<Any>(null);
  const load = useCallback(() => api(path).then(setData).catch((e) => notify(e.message, true)), [path, notify]);
  useEffect(() => { load(); }, [load]);
  return [data, load] as const;
}

// ---------------- Command ----------------
export function CommandPanel(p: P & { go: (t: string) => void }) {
  const [text, setText] = useState("");
  const [out, setOut] = useState<Any>(null);
  const send = () => text.trim() && p.run("cmd", async () => {
    const r = await api("command", { body: { text } });
    if (r.kind === "nav") p.go(r.tab); else setOut(r);
  });
  return (
    <>
      <div className="top"><h1>Command</h1></div>
      <div className="card">
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <input value={text} placeholder="ei mashe koto lead? / goto mash khoroch / inbox dekhao / draft: admission offer" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && send()} />
          <button className="btn primary" disabled={!!p.busy} onClick={send}>Pathao</button>
        </div>
      </div>
      {out?.kind === "answer" && (
        <div className="card">
          <b>{out.text}</b>
          {out.rows?.map((r: Any) => <div key={r.label} className="row between small"><span>{r.label}</span><span>{r.value}</span></div>)}
        </div>
      )}
      {out?.kind === "confirm" && (
        <div className="card">
          <p>Ei kaj ta korbo? <b>{out.action}</b> <span className="muted">{JSON.stringify(out.args)}</span></p>
          <div className="row">
            <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("cmdrun", async () => { const r = await api("command/run", { body: out }); setOut({ kind: "answer", text: r.text }); })}>Ha, koro</button>
            <button className="btn" onClick={() => setOut(null)}>Na</button>
          </div>
        </div>
      )}
    </>
  );
}

// ---------------- Mash er approval + budget + niyom ----------------
export function ReleasePanel(p: P) {
  const [list, loadList] = useData("releases", p.notify);
  const [budget, loadBudget] = useData("budget", p.notify);
  const [month, setMonth] = useState(thisMonth());
  const [cap, setCap] = useState("");
  const [open, setOpen] = useState<Any>(null);
  const owner = p.me.user.role === "OWNER";
  const c = p.me.company;
  const reload = async () => { await Promise.all([loadList(), loadBudget(), p.loadMe()]); };
  const set = (body: Any) => p.run("set", async () => { await api("orbit/settings", { method: "PATCH", body }); await reload(); }, "Save hoyeche");
  return (
    <>
      <div className="top"><h1>Mash er Approval & Budget</h1></div>
      {budget && (
        <div className="grid g3">
          <div className="card"><div className="muted small">Ei mashe ad khoroch</div><div className="stat">{Math.round(budget.spent)}</div></div>
          <div className="card"><div className="muted small">Khoroch + chalu ad (mash shesh porjonto)</div><div className="stat">{Math.round(budget.exposure)}</div></div>
          <div className="card"><div className="muted small">Ad limit ({budget.currency}, 0 = off)</div><div className="stat">{budget.cap}</div></div>
        </div>
      )}
      {owner && (
        <div className="card">
          <h2>Niyom</h2>
          {[
            ["requireRelease", "Mash er approval chara schedule post jabe na"],
            ["memberCanPublish", "Member o publish/approve korte parbe"],
            ["alertEmail", "Alert amar email e pathao (SMTP lagbe)"],
          ].map(([k, l]) => (
            <label key={k} className="check"><input type="checkbox" checked={!!c[k]} onChange={(e) => set({ [k]: e.target.checked })} /> {l}</label>
          ))}
          <div className="row" style={{ marginTop: 10 }}>
            <input style={{ maxWidth: 220 }} type="number" min={0} placeholder="Notun ad limit" value={cap} onChange={(e) => setCap(e.target.value)} />
            <button className="btn" disabled={cap === ""} onClick={() => set({ adSpendCap: cap })}>Limit save</button>
          </div>
        </div>
      )}
      <div className="card">
        <h2>Notun review toiri</h2>
        <p className="small muted">Oi mashe shamne schedule kora shob Draft/Approved post ek jaygay ashbe. Review toiri korle kichu post hoy na.</p>
        <div className="row">
          <input style={{ maxWidth: 180 }} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("build", async () => { const r = await api("releases", { body: { month, adBudgetCap: budget?.cap || 0 } }); setOpen(await api(`releases/${r.id}`)); await reload(); })}>Review toiri koro</button>
        </div>
      </div>
      {list?.map((r: Any) => (
        <div key={r.id} className="card row between">
          <span><b>{r.month}</b> <span className="tag">{r.status}</span> <span className="muted small">{JSON.parse(r.postIds).length} post, ad limit {r.adBudgetCap || "-"}{r.approvedBy ? `, approve: ${r.approvedBy} ${when(r.approvedAt)}` : ""}</span></span>
          <span className="row">
            <button className="btn" onClick={() => p.run("view", async () => setOpen(await api(`releases/${r.id}`)))}>Dekho</button>
            {owner && r.status === "APPROVED" && <button className="btn danger" onClick={() => confirm("Batil korle baki post Draft e jabe. Batil?") && p.run("rev", async () => { await api(`releases/${r.id}/revoke`, { body: {} }); setOpen(null); await reload(); }, "Batil hoyeche")}>Batil</button>}
          </span>
        </div>
      ))}
      {open && (
        <div className="card">
          <div className="row between">
            <h2>{open.month} - {open.posts.length} ta post</h2>
            <span className="row">
              {owner && open.status === "REVIEW" && <button className="btn primary" disabled={!!p.busy} onClick={() => confirm(`${open.posts.length} ta post approve? Shomoy hole nije page e jabe.`) && p.run("appr", async () => { await api(`releases/${open.id}/approve`, { body: {} }); setOpen(null); await reload(); }, "Puro mash approve hoyeche")}>Puro mash approve</button>}
              <button className="btn" onClick={() => setOpen(null)}>Bondho</button>
            </span>
          </div>
          {open.posts.map((u: Any) => (
            <div key={u.id} className="row" style={{ flexWrap: "nowrap", alignItems: "flex-start", gap: 12, borderTop: "1px solid var(--line)", padding: "10px 0" }}>
              {u.imageFile ? <img src={`/api/media/${u.imageFile}`} alt="" style={{ width: 90, borderRadius: 6 }} /> : u.videoFile ? <video src={`/api/media/${u.videoFile}`} controls style={{ width: 130 }} /> : null}
              <div><div className="small muted">{u.platform} · {when(u.scheduledAt)} · {u.status}</div><div className="pre">{u.caption}</div><div className="small muted">{u.hashtags}</div></div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---------------- Alert, jachai, stop list, audit ----------------
export function AlertsPanel(p: P) {
  const [d, load] = useData("alerts", p.notify);
  const [stops, loadStops] = useData("suppressions", p.notify);
  const [contact, setContact] = useState("");
  const act = (path: string, body: Any, method = "POST") => p.run(path, async () => { await api(path, { method, body }); await Promise.all([load(), loadStops(), p.loadMe()]); });
  return (
    <>
      <div className="top"><h1>Alerts & Audit</h1></div>
      {d?.unsure?.length > 0 && (
        <div className="card">
          <h2>Jachai korun: post gese kina</h2>
          {d.unsure.map((u: Any) => (
            <div key={u.id} className="row between"><span>{u.platform}: {u.topic || u.caption.slice(0, 60)}<div className="small muted">{u.error}</div></span>
              <span className="row"><button className="btn" onClick={() => act(`posts/${u.id}/verify`, { posted: true })}>Page e ache</button><button className="btn" onClick={() => act(`posts/${u.id}/verify`, { posted: false })}>Jay nai (Draft koro)</button></span></div>
          ))}
        </div>
      )}
      <div className="card">
        <h2>Alert ({d?.alerts?.length || 0})</h2>
        {d?.alerts?.map((a: Any) => (
          <div key={a.id} className="row between" style={{ padding: "6px 0" }}><span><b>{a.title}</b><div className="small muted">{a.body} · {when(a.createdAt)}</div></span><button className="btn" onClick={() => act(`alerts/${a.id}/done`, {})}>Dekhechi</button></div>
        ))}
      </div>
      <div className="card">
        <h2>Stop list (opt-out)</h2>
        <div className="row"><input style={{ maxWidth: 260 }} placeholder="Phone ba email" value={contact} onChange={(e) => setContact(e.target.value)} /><button className="btn" onClick={() => { act("suppressions", { contact }); setContact(""); }}>Jog koro</button></div>
        {stops?.map((s: Any) => (
          <div key={s.id} className="row between small" style={{ padding: "4px 0" }}><span>{s.contact} <span className="muted">({s.source}, {when(s.createdAt)})</span></span>
            {p.me.user.role === "OWNER" && <button className="btn" onClick={() => confirm("Abar message pathano jabe. Sorabo?") && act(`suppressions/${s.id}`, {}, "DELETE")}>Sorao</button>}</div>
        ))}
      </div>
      <div className="card">
        <h2>Audit (ke ki korlo)</h2>
        {d?.audit?.map((a: Any) => (
          <div key={a.id} className="small" style={{ padding: "3px 0" }}><span className="muted">{when(a.createdAt)}</span> {a.userName} · {a.action} {a.ok ? "" : <span style={{ color: "var(--red)" }}>✕ {a.detail}</span>}</div>
        ))}
      </div>
    </>
  );
}

// ---------------- Booking ----------------
export function BookingPanel(p: P) {
  const [d, load] = useData("booking", p.notify);
  const [f, setF] = useState({ from: today(), to: today(), times: "11:00, 15:00", minutes: 30, capacity: 1, skipFriday: true });
  const owner = p.me.user.role === "OWNER";
  const act = (path: string, body: Any, method = "POST") => p.run(path, async () => { await api(path, { method, body }); await load(); });
  const link = d && typeof window !== "undefined" ? `${window.location.origin}/book/${d.key}` : "";
  return (
    <>
      <div className="top"><h1>Appointment Booking</h1></div>
      {d && (
        <div className="card">
          {owner && <label className="check"><input type="checkbox" checked={d.on} onChange={(e) => act("orbit/settings", { bookingOn: e.target.checked }, "PATCH")} /> Public booking page chalu</label>}
          {owner && <label className="check"><input type="checkbox" checked={d.reminder} onChange={(e) => act("orbit/settings", { bookingReminder: e.target.checked }, "PATCH")} /> 3 ghonta age WhatsApp/SMS reminder</label>}
          {d.on && <p className="small">Link: <a href={link} target="_blank" rel="noreferrer">{link}</a></p>}
        </div>
      )}
      <div className="card">
        <h2>Somoy (slot) toiri</h2>
        <div className="grid g3">
          <div><label>Shuru date</label><input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></div>
          <div><label>Shesh date</label><input type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></div>
          <div><label>Time (comma diye)</label><input value={f.times} onChange={(e) => setF({ ...f, times: e.target.value })} /></div>
          <div><label>Koto minute</label><input type="number" value={f.minutes} onChange={(e) => setF({ ...f, minutes: Number(e.target.value) })} /></div>
          <div><label>Protita slot e koyjon</label><input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></div>
          <div><label className="check"><input type="checkbox" checked={f.skipFriday} onChange={(e) => setF({ ...f, skipFriday: e.target.checked })} /> Shukrobar bad</label></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!!p.busy} onClick={() => act("booking/slots", f)}>Slot toiri koro</button>
      </div>
      {d?.slots?.map((s: Any) => (
        <div key={s.id} className="card">
          <div className="row between"><b>{when(s.startAt)}</b><span className="row"><span className="muted small">{s.bookings.filter((b: Any) => b.status !== "CANCELLED").length}/{s.capacity}</span><button className="btn danger" onClick={() => act(`booking/slots/${s.id}`, {}, "DELETE")}>Delete</button></span></div>
          {s.bookings.map((b: Any) => (
            <div key={b.id} className="row between small" style={{ marginTop: 6 }}><span>{b.name} · {b.phone}</span>
              <select style={{ maxWidth: 150 }} value={b.status} onChange={(e) => act(`booking/${b.id}`, { status: e.target.value }, "PATCH")}>{["BOOKED", "ATTENDED", "NO_SHOW", "CANCELLED"].map((x) => <option key={x}>{x}</option>)}</select></div>
          ))}
        </div>
      ))}
    </>
  );
}

// ---------------- AEO / GEO ----------------
export function AeoPanel(p: P) {
  const [d, load] = useData("aeo", p.notify);
  const [q, setQ] = useState("");
  const [m, setM] = useState({ questionId: "", engine: "ChatGPT", answer: "" });
  const act = (path: string, body: Any, method = "POST") => p.run(path, async () => { await api(path, { method, body }); await load(); });
  return (
    <>
      <div className="top"><h1>AI Visibility (AEO / GEO)</h1>
        <button className="btn primary" disabled={!!p.busy} onClick={() => act("aeo/run", {})}>{p.busy === "aeo/run" ? "Proshno kora hocche..." : "Sample nao"}</button></div>
      <p className="small muted">&quot;api:&quot; sample mane model API er uttor - ChatGPT/Google e customer ja dekhe ta na. Ashol ta mapte uttor copy kore nicher box e din. Shesh 30 din.</p>
      <div className="grid g3">
        {d?.engines?.map((e: Any) => (
          <div key={e.engine} className="card"><b>{e.engine}</b>
            <div className="small">Uttor {e.valid}/{e.attempts}{e.errors ? ` (${e.errors} fail)` : ""}</div>
            <div className="small">Brand er nam: {e.mentions} ({e.mentionShare ?? "-"}%)</div>
            <div className="small">Website link: {e.citations} ({e.citationShare ?? "-"}%)</div></div>
        ))}
      </div>
      <div className="card">
        <h2>Customer ja jiggesh kore</h2>
        <div className="row" style={{ flexWrap: "nowrap" }}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Best IELTS coaching in Dhaka?" /><button className="btn" onClick={() => { act("aeo/questions", { question: q }); setQ(""); }}>Jog koro</button></div>
        {d?.questions?.map((x: Any) => (
          <div key={x.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
            <div className="row between"><span>{x.question}</span><span className="row">
              <button className="btn" disabled={!!p.busy} onClick={() => act(`aeo/questions/${x.id}/draft`, {})}>Website uttor draft</button>
              <button className="btn danger" onClick={() => act(`aeo/questions/${x.id}`, {}, "DELETE")}>✕</button></span></div>
            {x.draft && <div className="pre small muted">{x.draft}</div>}
          </div>
        ))}
      </div>
      <div className="card">
        <h2>Haate dekha uttor jog</h2>
        <div className="row">
          <select style={{ maxWidth: 320 }} value={m.questionId} onChange={(e) => setM({ ...m, questionId: e.target.value })}><option value="">Proshno select</option>{d?.questions?.map((x: Any) => <option key={x.id} value={x.id}>{x.question}</option>)}</select>
          <select style={{ maxWidth: 180 }} value={m.engine} onChange={(e) => setM({ ...m, engine: e.target.value })}>{["ChatGPT", "Gemini", "Perplexity", "Google AI Overview"].map((x) => <option key={x}>{x}</option>)}</select>
        </div>
        <textarea style={{ marginTop: 8 }} value={m.answer} onChange={(e) => setM({ ...m, answer: e.target.value })} placeholder="Uttor ta paste korun" />
        <button className="btn" onClick={() => { act("aeo/manual", m); setM({ ...m, answer: "" }); }}>Save</button>
      </div>
    </>
  );
}

// ---------------- CRM import ----------------
export function CrmImportPanel(p: P) {
  const [csv, setCsv] = useState("");
  const [r, setR] = useState<Any>(null);
  return (
    <>
      <div className="top"><h1>CRM Import</h1></div>
      <div className="card">
        <p className="small muted">Column: name, phone, email, status, note. Import korle kauke message ba call jay na.</p>
        <input type="file" accept=".csv,.tsv,.txt" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { setCsv(await f.text()); setR(null); } }} />
        <textarea style={{ marginTop: 8 }} value={csv} onChange={(e) => { setCsv(e.target.value); setR(null); }} placeholder={"name,phone,email,status\nRahim,01712345678,,interested"} />
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn" disabled={!!p.busy || !csv} onClick={() => p.run("prev", async () => setR(await api("crm-import/preview", { body: { csv } })))}>Preview</button>
          {r && p.me.user.role === "OWNER" && <button className="btn primary" disabled={!!p.busy || !r.counts.create} onClick={() => p.run("imp", async () => { const x = await api("crm-import/commit", { body: { csv } }); setR(null); setCsv(""); p.notify(`${x.created} ta lead import, ${x.skipped} ta bad`); })}>{r.counts.create} ta import koro</button>}
        </div>
      </div>
      {r && (
        <div className="card">
          <b>Notun {r.counts.create} · age ache {r.counts.duplicate} · gondogol {r.counts.conflict} · bhul {r.counts.invalid}</b>
          {r.conflict.map((x: Any) => <div key={x.line} className="small">Line {x.line}: {x.name} {x.phone} {x.email} - onno record er sathe mile na, nije dekhun</div>)}
          {r.invalid.map((x: Any) => <div key={x.line} className="small muted">Line {x.line}: {x.name} - phone/email thik na</div>)}
        </div>
      )}
      <div className="card small">
        CRM theke event ferot pathate: <code>POST /api/webhooks/crm/{p.me.company.publicKey}</code>, header <code>x-hx-signature</code> = body er HMAC-SHA256 (Settings er CRM secret). Body: <code>{'{"eventId":"1","event":"payment.settled","phone":"017...","amount":5000}'}</code>
      </div>
    </>
  );
}

// ---------------- Agency / Group ----------------
export function AgencyPanel(p: P) {
  const [a, loadA] = useData("access", p.notify);
  const [rep] = useData("group-report", p.notify);
  const [contracts, loadC] = useData("contracts", p.notify);
  const [g, setG] = useState({ email: "", level: "EDITOR", days: 90 });
  const [c, setC] = useState({ clientName: "", offer: "BUSINESS", billing: "MONTHLY", price: "", currency: "BDT" });
  const [brand, setBrand] = useState(p.me.company.whiteLabelName || "");
  const owner = p.me.user.role === "OWNER";
  const act = (path: string, body: Any, method = "POST", after = loadA) => p.run(path, async () => { await api(path, { method, body }); await after(); });
  return (
    <>
      <div className="top"><h1>Agency & Group</h1></div>
      <div className="card">
        <h2>Ei company te baire theke access</h2>
        <p className="small muted">VIEWER = shudhu dekha, EDITOR = draft/lead er kaj, MANAGER = publish o parbe. Taka, account connect ar access shudhu owner er.</p>
        {owner && (
          <div className="row">
            <input style={{ maxWidth: 240 }} placeholder="Tar account er email" value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} />
            <select style={{ maxWidth: 140 }} value={g.level} onChange={(e) => setG({ ...g, level: e.target.value })}>{["VIEWER", "EDITOR", "MANAGER"].map((x) => <option key={x}>{x}</option>)}</select>
            <input style={{ maxWidth: 110 }} type="number" value={g.days} onChange={(e) => setG({ ...g, days: Number(e.target.value) })} /><span className="small muted">din (0 = shob somoy)</span>
            <button className="btn primary" onClick={() => act("access", g)}>Access dao</button>
          </div>
        )}
        {a?.grants?.map((x: Any) => (
          <div key={x.id} className="row between small" style={{ marginTop: 6 }}><span>{x.user?.name} ({x.user?.email}) · {x.level}{x.expiresAt ? ` · ${when(x.expiresAt)} porjonto` : ""}</span>{owner && <button className="btn danger" onClick={() => act(`access/${x.id}`, {}, "DELETE")}>Batil</button>}</div>
        ))}
      </div>
      <div className="card">
        <h2>Group report {rep?.month}</h2>
        <table><thead><tr><th>Company</th><th>Lead</th><th>Bikri</th><th>Revenue</th><th>Ad khoroch</th><th>Post</th></tr></thead>
          <tbody>{rep?.rows?.map((r: Any, i: number) => <tr key={i}><td>{r.company}</td><td>{r.leads}</td><td>{r.sales}</td><td>{Math.round(r.revenue)} {r.currency}</td><td>{Math.round(r.adSpend)} {r.currency}</td><td>{r.posts}</td></tr>)}</tbody></table>
      </div>
      {owner && (
        <div className="card">
          <h2>Client chukti (hisab)</h2>
          <div className="row">
            <input style={{ maxWidth: 220 }} placeholder="Client nam" value={c.clientName} onChange={(e) => setC({ ...c, clientName: e.target.value })} />
            <select style={{ maxWidth: 180 }} value={c.offer} onChange={(e) => setC({ ...c, offer: e.target.value })}>{["BUSINESS", "ENTERPRISE", "AGENCY", "ENTREPRENEUR", "MANAGED", "WHITE_LABEL", "CUSTOM", "PERFORMANCE"].map((x) => <option key={x}>{x}</option>)}</select>
            <select style={{ maxWidth: 140 }} value={c.billing} onChange={(e) => setC({ ...c, billing: e.target.value })}>{["MONTHLY", "ANNUAL", "PERPETUAL", "MANAGED"].map((x) => <option key={x}>{x}</option>)}</select>
            <input style={{ maxWidth: 120 }} type="number" placeholder="Price" value={c.price} onChange={(e) => setC({ ...c, price: e.target.value })} />
            <button className="btn" onClick={() => act("contracts", c, "POST", loadC)}>Jog koro</button>
          </div>
          {contracts?.map((x: Any) => <div key={x.id} className="row between small" style={{ marginTop: 6 }}><span>{x.clientName} · {x.offer} · {x.billing} · {x.price} {x.currency}</span><button className="btn danger" onClick={() => act(`contracts/${x.id}`, {}, "DELETE", loadC)}>✕</button></div>)}
          <h2 style={{ marginTop: 16 }}>White label</h2>
          <div className="row"><input style={{ maxWidth: 220 }} placeholder="Sidebar e je nam dekhabe" value={brand} onChange={(e) => setBrand(e.target.value)} /><button className="btn" onClick={() => act("orbit/settings", { whiteLabelName: brand }, "PATCH", p.loadMe as Any)}>Save</button></div>
        </div>
      )}
    </>
  );
}
