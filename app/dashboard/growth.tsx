"use client";
// Profit & Numbers, Leads & Sales CRM, Landing Pages + Tracking, Customers & Referral, Messaging settings
import { useCallback, useEffect, useMemo, useState } from "react";

type Any = any;
export type P = {
  me: Any;
  loadMe: () => Promise<unknown>;
  run: (key: string, fn: () => Promise<unknown>, ok?: string) => Promise<void>;
  busy: string;
  notify: (m: string, e?: boolean) => void;
};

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

const n0 = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString("en-US") : "-");
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-");
const toLocalInput = (d?: string | null) => {
  if (!d) return "";
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const waHref = (phone: string, text = "") => (phone ? `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ""}` : "");
const telHref = (phone: string) => (phone ? `tel:+${phone}` : "");
const COLORS: Record<string, string> = { red: "var(--red)", amber: "var(--amber)", green: "var(--lime)" };

// ======================================================================
// 1. PROFIT & NUMBERS
// ======================================================================
export function Profit(p: P) {
  const c = p.me.company;
  const [kind, setKind] = useState("month");
  const [d, setD] = useState<Any>(null);
  const [f, setF] = useState({
    currency: c.currency || "BDT", profitPerSale: c.profitPerSale, avgSaleValue: c.avgSaleValue, maxCac: c.maxCac,
    monthlyBudget: c.monthlyBudget, otherMonthlyCost: c.otherMonthlyCost,
  });
  const load = useCallback(() => api(`profit?period=${kind}`).then(setD), [kind]);
  useEffect(() => { load().catch((e) => p.notify(e.message, true)); }, [load]); // eslint-disable-line

  const cur = f.currency;
  const maxDaily = d ? Math.max(1, ...d.daily.map((x: Any) => x.spend)) : 1;

  return (
    <>
      <div className="top">
        <h1>Profit & Numbers</h1>
        <div className="row">
          <select value={kind} onChange={(e) => setKind(e.target.value)} style={{ width: 160 }}>
            <option value="month">Ei mash</option><option value="last30">Last 30 din</option><option value="lastMonth">Gato mash</option>
          </select>
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("psync", async () => { await api("adstats/sync", { body: {} }).catch(() => {}); await load(); }, "Update hoyeche")}>
            {p.busy === "psync" ? "Ana hocche..." : "Ad khoroch sync"}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Dhap 0: Apnar hisab (taka khorocher age)</h2>
        <p className="small muted">Eigulo chara app bolte parbe na lav hocche naki loss. Max CAC = ekjon customer ante shorbochcho koto khoroch korben - "protita bikri te lav" er cheye kom rakhun (khali rakhle lav er 50% dhora hobe).</p>
        <div className="grid g3">
          <div><label>Protita bikri te lav (khoroch bade)</label><input type="number" value={f.profitPerSale} onChange={(e) => setF({ ...f, profitPerSale: +e.target.value })} /></div>
          <div><label>Gore bikrir dam (ROAS er jonno)</label><input type="number" value={f.avgSaleValue} onChange={(e) => setF({ ...f, avgSaleValue: +e.target.value })} /></div>
          <div><label>Max CAC (ekjon customer ante max khoroch)</label><input type="number" value={f.maxCac} placeholder={f.profitPerSale ? String(f.profitPerSale / 2) : ""} onChange={(e) => setF({ ...f, maxCac: +e.target.value })} /></div>
          <div><label>Mashik marketing budget</label><input type="number" value={f.monthlyBudget} onChange={(e) => setF({ ...f, monthlyBudget: +e.target.value })} /></div>
          <div><label>Ad chara onno mashik khoroch (designer, tools)</label><input type="number" value={f.otherMonthlyCost} onChange={(e) => setF({ ...f, otherMonthlyCost: +e.target.value })} /></div>
          <div><label>Currency</label><input value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} /></div>
        </div>
        {f.profitPerSale > 0 && f.maxCac > f.profitPerSale && <p className="small" style={{ color: "var(--red)" }}>Max CAC lav er cheye beshi - protita bikri te loss hobe!</p>}
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("psave", async () => { await api("company", { method: "PATCH", body: f }); await p.loadMe(); await load(); }, "Saved")}>Save</button>
      </div>

      {d && (
        <>
          {d.warnings.map((w: Any, i: number) => (
            <div key={i} className="card" style={{ borderColor: COLORS[w.level], padding: "10px 16px" }}>
              <b style={{ color: COLORS[w.level] }}>{w.level === "red" ? "⚠ " : w.level === "green" ? "✓ " : "• "}</b>{w.text}
            </div>
          ))}

          <div className="grid g4">
            <Stat label={`Mot khoroch (${d.period.label})`} value={`${n0(d.totalCost)}`} sub={`Ad ${n0(d.adSpend)} + onno ${n0(d.otherCost)}`} />
            <Stat label="Lead" value={d.leads} sub={`CPL ${d.leads ? n0(d.cpl) : "-"}`} />
            <Stat label="Bikri" value={d.sales} sub={`Conversion ${d.conv.toFixed(1)}%`} />
            <Stat label="Net lav / loss" value={`${d.net < 0 ? "−" : ""}${n0(Math.abs(d.net))}`} color={d.net < 0 ? "var(--red)" : d.settings.profitPerSale ? "var(--lime)" : undefined} sub={`Lav ${n0(d.grossProfit)} − khoroch ${n0(d.totalCost)}`} />
            <Stat label="CAC (ekjon customer)" value={d.sales ? n0(d.cac) : "-"} color={d.maxCacUsed && d.cac > d.maxCacUsed ? "var(--red)" : undefined} sub={`Max ${d.maxCacUsed ? n0(d.maxCacUsed) : "-"}`} />
            <Stat label="ROAS" value={d.adSpend ? `${d.roas.toFixed(2)}x` : "-"} sub={`Bikri ${n0(d.revenue)} ${cur}`} />
            <Stat label="Break-even bikri" value={d.breakEvenSales || "-"} sub={`hoyeche ${d.sales}`} />
            <Stat label="Max CPL (lav e thakte)" value={d.maxCplAllowed ? n0(d.maxCplAllowed) : "-"} sub="Max CAC × conversion %" />
          </div>

          {d.settings.monthlyBudget > 0 && d.period.label === "Ei mash" && (
            <div className="card">
              <h2>Budget</h2>
              <Bar value={d.adSpend} max={d.settings.monthlyBudget} color={d.projected > d.settings.monthlyBudget ? "var(--amber)" : "var(--lime)"} />
              <p className="small muted">Khoroch {n0(d.adSpend)} / {n0(d.settings.monthlyBudget)} {cur} · ei hare mash shesh e ≈ {n0(d.projected)}</p>
            </div>
          )}

          <div className="grid g2">
            <div className="card">
              <h2>Kon jayga theke lead ar bikri</h2>
              <table>
                <thead><tr><th>Source / campaign</th><th>Lead</th><th>Bikri</th><th>Conv.</th><th>Bikri {cur}</th></tr></thead>
                <tbody>{d.bySource.map((s: Any) => (
                  <tr key={s.source}><td className="small">{s.source}</td><td>{s.leads}</td><td>{s.sales}</td><td>{s.conv.toFixed(0)}%</td><td>{n0(s.revenue)}</td></tr>
                ))}</tbody>
              </table>
              {!d.bySource.length && <p className="muted small">Ei shomoy e lead nai.</p>}
            </div>
            <div className="card">
              <h2>Din-bhittik ad khoroch</h2>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 140 }}>
                {d.daily.map((x: Any) => (
                  <div key={x.date} title={`${x.date}: ${n0(x.spend)} khoroch, ${x.leads} result`}
                    style={{ flex: 1, background: "var(--lime-dark)", height: `${Math.max(2, (x.spend / maxDaily) * 100)}%`, borderRadius: 2 }} />
                ))}
              </div>
              {!d.daily.length && <p className="muted small">Data nai - Ads Manager e Ad Account ID diye sync korun.</p>}
            </div>
          </div>

          <div className="card">
            <h2>Shiddhanter niyom</h2>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
              <li>CAC &gt; Max CAC → ad ba offer bodlan, noyto bondho korun.</li>
              <li>CAC kom ar lead er maan valo → dhire dhire budget barano (ekbare 20% er beshi na).</li>
              <li>Lead beshi kintu bikri kom → shomossha ad e na, lead er maan ba sales team / follow-up e.</li>
              <li>Lead-i ashche na → offer, creative ba targeting e shomossha.</li>
              <li>Protita ad er shiddhanto Ads Manager e "Shiddhanto" column e dekhben.</li>
            </ul>
          </div>
        </>
      )}
    </>
  );
}

function Stat({ label, value, sub, color }: { label: string; value: Any; sub?: string; color?: string }) {
  return (
    <div className="card">
      <div className="muted small">{label}</div>
      <div className="stat" style={{ color }}>{value}</div>
      {sub && <div className="small muted">{sub}</div>}
    </div>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <div style={{ background: "var(--panel2)", borderRadius: 99, height: 10, overflow: "hidden" }}>
      <div style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`, background: color, height: "100%" }} />
    </div>
  );
}

// ======================================================================
// 2. LEADS & SALES CRM
// ======================================================================
const STATUSES = ["NEW", "CONTACTED", "INTERESTED", "CONVERTED", "LOST"];
const STATUS_BN: Record<string, string> = { NEW: "Notun", CONTACTED: "Jogajog hoyeche", INTERESTED: "Agrohi", CONVERTED: "Bikri hoyeche", LOST: "Hariyeche" };
const OUTCOMES = ["Kotha hoyeche - agrohi", "Kotha hoyeche - agrohi na", "Dhore nai (no answer)", "Busy / pore call", "Visit/meeting fixed", "Bhul number"];

/** Status bodlanor shomoy bikri hole dam, haralo karon jiggesh kore */
async function askStatus(lead: Any, status: string, me: Any) {
  const body: Any = { status };
  if (status === "CONVERTED") {
    const v = prompt("Bikri koto takay hoyeche?", String(lead.saleValue || me.company.avgSaleValue || ""));
    if (v === null) return null;
    body.saleValue = Number(v) || 0;
  }
  if (status === "LOST") {
    const r = prompt("Keno haralo? (dam beshi / onno jaygay gelo / agroho nai / jogajog hoy nai...)", lead.lostReason || "");
    if (r === null) return null;
    body.lostReason = r;
  }
  return body;
}

export function SalesCrm(p: P) {
  const c = p.me.company;
  const [list, setList] = useState<Any[]>([]);
  const [board, setBoard] = useState<Any>({ callNow: [], today: [], counts: {} });
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string>("");
  const [f, setF] = useState({ name: "", contact: "", message: "", source: "MANUAL" });

  const load = useCallback(async () => {
    const [l, b] = await Promise.all([api("leads"), api("crm/board")]);
    setList(l); setBoard(b);
  }, []);
  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 60_000); // notun lead er jonno proti minute
    return () => clearInterval(t);
  }, [load]);

  const shown = useMemo(() => list.filter((l) =>
    (!filter || l.status === filter) &&
    (!q || `${l.name} ${l.phone} ${l.contact} ${l.source} ${l.campaign}`.toLowerCase().includes(q.toLowerCase()))
  ), [list, filter, q]);

  const setStatus = (l: Any, status: string) => p.run("st" + l.id, async () => {
    const body = await askStatus(l, status, p.me);
    if (!body) return;
    await api(`leads/${l.id}`, { method: "PATCH", body });
    await load();
  }, status === "CONVERTED" ? "Bikri hoyeche! 🎉" : undefined);

  return (
    <>
      <div className="top">
        <h1>Leads & Sales CRM</h1>
        <div className="row">
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("lsync", async () => { const r = await api("leads/sync", { body: {} }); await load(); p.notify(`${r.added} ta notun lead (Lead Ads form)`); })}>
            {p.busy === "lsync" ? "Ana hocche..." : "Lead form sync"}
          </button>
          <a className="btn" href="/api/leads/export">CSV download</a>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        <button className={`btn ${!filter ? "primary" : ""}`} onClick={() => setFilter("")}>Shob ({list.length})</button>
        {STATUSES.map((s) => (
          <button key={s} className={`btn ${filter === s ? "primary" : ""}`} onClick={() => setFilter(filter === s ? "" : s)}>
            {STATUS_BN[s]} ({board.counts[s] || 0})
          </button>
        ))}
      </div>

      <div className="grid g2">
        <div className="card" style={{ borderColor: board.callNow.some((l: Any) => l.waitingMin > 5) ? "var(--red)" : undefined }}>
          <h2>📞 Ekhoni call din ({board.callNow.length})</h2>
          <p className="small muted">5 minuter niyom: lead ashar 5 minuter moddhe call/message dile bikrir shombhabona onek beshi.</p>
          {board.callNow.slice(0, 12).map((l: Any) => (
            <LeadRow key={l.id} l={l} right={<span className="small" style={{ color: l.waitingMin > 5 ? "var(--red)" : "var(--lime)" }}>{l.waitingMin < 60 ? `${l.waitingMin} min` : `${Math.round(l.waitingMin / 60)} ghonta`}</span>} onOpen={() => setOpen(l.id)} />
          ))}
          {!board.callNow.length && <p className="muted small">Shob notun lead e jogajog hoyeche ✓</p>}
        </div>
        <div className="card">
          <h2>📅 Ajker follow-up ({board.today.length})</h2>
          <p className="small muted">Beshirbhag bikri hoy 3-7 number jogajog e. 1 bar call diye chere deben na.</p>
          {board.today.slice(0, 12).map((l: Any) => (
            <LeadRow key={l.id} l={l} right={<span className="small" style={{ color: l.overdue ? "var(--red)" : "var(--muted)" }}>{l.overdue ? "dheri " : ""}{fmt(l.nextFollowUpAt)}</span>} onOpen={() => setOpen(l.id)} />
          ))}
          {!board.today.length && <p className="muted small">Aj kono follow-up baki nai.</p>}
        </div>
      </div>

      <FollowUpSettings {...p} />

      <div className="card">
        <h2>Manual lead add (phone/walk-in theke)</h2>
        <div className="row">
          <input style={{ width: 180 }} placeholder="Nam" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input style={{ width: 180 }} placeholder="Phone/email" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />
          <select style={{ width: 150 }} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
            {["MANUAL", "Phone call", "Walk-in", "WhatsApp", "Referral", "Event"].map((s) => <option key={s}>{s}</option>)}
          </select>
          <input style={{ flex: 1, minWidth: 200 }} placeholder="Ki chay" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("lead", async () => { await api("leads", { body: f }); setF({ name: "", contact: "", message: "", source: "MANUAL" }); await load(); }, "Lead add + score hoyeche")}>Add</button>
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h2>Shob lead</h2>
          <input style={{ width: 240 }} placeholder="Khujun: nam, phone, source..." value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Score</th><th>Nam / kotha theke</th><th>Phone</th><th>Status</th><th>Porer follow-up</th><th></th></tr></thead>
            <tbody>{shown.map((l) => (
              <tr key={l.id}>
                <td><b>{l.score}</b> <span className={`tag ${l.temperature}`}>{l.temperature}</span></td>
                <td>
                  <a href="#" onClick={(e) => { e.preventDefault(); setOpen(l.id); }}>{l.name}</a>
                  <div className="small muted">{l.source}{l.utmCampaign ? ` · ${l.utmCampaign}` : l.campaign ? ` · ${l.campaign}` : ""}{l.refBy ? ` · ref ${l.refBy}` : ""}</div>
                  <div className="small muted">{fmt(l.createdAt)}</div>
                </td>
                <td className="small">
                  {l.phone ? <>
                    <a href={telHref(l.phone)}>+{l.phone}</a><br />
                    <a href={waHref(l.phone)} target="_blank" rel="noreferrer">WhatsApp</a>
                  </> : (l.contact || "-")}
                </td>
                <td>
                  <select value={l.status} style={{ width: 150 }} onChange={(e) => setStatus(l, e.target.value)}>
                    {STATUSES.map((s) => <option key={s} value={s}>{STATUS_BN[s]}</option>)}
                  </select>
                  {l.status === "CONVERTED" && l.saleValue > 0 && <div className="small muted">{n0(l.saleValue)} {c.currency}</div>}
                  {l.status === "LOST" && l.lostReason && <div className="small muted">{l.lostReason}</div>}
                </td>
                <td className="small">{l.nextFollowUpAt ? fmt(l.nextFollowUpAt) : <span className="muted">-</span>}</td>
                <td><button className="btn" onClick={() => setOpen(l.id)}>Khulun</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {!shown.length && <p className="muted">Lead nai.</p>}
      </div>

      {open && <LeadDetail {...p} id={open} onClose={() => setOpen("")} onChange={load} />}
    </>
  );
}

function LeadRow({ l, right, onOpen }: { l: Any; right: React.ReactNode; onOpen: () => void }) {
  return (
    <div className="row between" style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
      <div style={{ minWidth: 0 }}>
        <a href="#" onClick={(e) => { e.preventDefault(); onOpen(); }}><b>{l.name}</b></a> <span className={`tag ${l.temperature}`}>{l.score}</span>
        <div className="small muted" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 320 }}>{l.source} · {l.message || l.nextAction}</div>
      </div>
      <div className="row">
        {right}
        {l.phone && <a className="btn" href={telHref(l.phone)}>Call</a>}
        {l.phone && <a className="btn" href={waHref(l.phone)} target="_blank" rel="noreferrer">WA</a>}
      </div>
    </div>
  );
}

function LeadDetail(p: P & { id: string; onClose: () => void; onChange: () => Promise<unknown> }) {
  const [d, setD] = useState<Any>(null);
  const [call, setCall] = useState({ outcome: OUTCOMES[0], note: "", next: "" });
  const [msg, setMsg] = useState({ text: "", channel: "auto" });
  const load = useCallback(() => api(`leads/${p.id}`).then(setD), [p.id]);
  useEffect(() => { load().catch((e) => p.notify(e.message, true)); }, [load]); // eslint-disable-line
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && p.onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [p]);
  if (!d) return null;
  const l = d.lead;
  let fields: Record<string, string> = {};
  try { fields = JSON.parse(l.fields || "{}"); } catch {}
  const ch = p.me.company.channels || {};
  const refresh = async () => { await load(); await p.onChange(); };

  return (
    <div onClick={p.onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.6)", zIndex: 50, display: "flex", justifyContent: "flex-end" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(560px, 100%)", height: "100%", overflowY: "auto", background: "var(--bg)", borderLeft: "1px solid var(--line)", padding: 20 }}>
        <div className="row between">
          <h1>{l.name}</h1>
          <button className="btn" onClick={p.onClose}>✕</button>
        </div>
        <p className="small muted">{l.source}{l.campaign ? ` · ${l.campaign}` : ""} · {fmt(l.createdAt)}</p>
        <div className="row" style={{ marginBottom: 12 }}>
          <span className={`tag ${l.temperature}`}>{l.score} {l.temperature}</span>
          <span className={`tag ${l.status}`}>{STATUS_BN[l.status]}</span>
          {l.referralCode && <span className="tag">Referral code: {l.referralCode}</span>}
        </div>

        <div className="card">
          {l.phone && <p style={{ margin: "0 0 8px" }}><a className="btn primary" href={telHref(l.phone)}>📞 +{l.phone}</a> <a className="btn" href={waHref(l.phone)} target="_blank" rel="noreferrer">WhatsApp</a></p>}
          {l.email && <p className="small" style={{ margin: "4px 0" }}>Email: <a href={`mailto:${l.email}`}>{l.email}</a></p>}
          {!l.phone && !l.email && <p className="small">Contact: {l.contact || "-"}</p>}
          {l.message && <p className="small" style={{ margin: "6px 0" }}>"{l.message}"</p>}
          {Object.keys(fields).length > 0 && (
            <table><tbody>{Object.entries(fields).map(([k, v]) => <tr key={k}><td className="small muted">{k.replace(/_/g, " ")}</td><td className="small">{v}</td></tr>)}</tbody></table>
          )}
          <p className="small muted" style={{ marginBottom: 0 }}>AI: {l.reason} → <b>{l.nextAction}</b></p>
          {(l.utmSource || l.landing) && <p className="small muted">Tracking: {[l.utmSource, l.utmMedium, l.utmCampaign, l.utmContent, l.landing && `page ${l.landing}`].filter(Boolean).join(" · ")}</p>}
          {d.referrer && <p className="small">Refer koreche: <b>{d.referrer.name}</b></p>}
        </div>

        {l.phone && (
          <div className="row" style={{ marginBottom: 14 }}>
            {p.me.company.features?.calling && (
              <button className="btn" disabled={!!p.busy} onClick={() => confirm(`AI +${l.phone} e call korbe (taka lagbe). Korbo?`) && p.run("aic", async () => { await api(`leads/${l.id}/ai-call`, { body: {} }); await refresh(); }, "AI call shuru - shesh hole timeline e fol ashbe")}>🤖 AI call</button>
            )}
            <button className="btn" disabled={!!p.busy} onClick={() => {
              const amt = prompt("Koto takar payment link?", String(p.me.company.avgSaleValue || ""));
              if (!amt) return;
              const purpose = prompt("Kiser jonno?", p.me.company.offer?.slice(0, 60) || "Payment");
              if (!purpose) return;
              p.run("plink", async () => {
                const r = await api("payments", { body: { amount: Number(amt), purpose, leadId: l.id } });
                await navigator.clipboard.writeText(r.link).catch(() => {});
                if ((ch.whatsapp || ch.sms) && confirm(`Link copy hoyeche. +${l.phone} e WhatsApp/SMS e pathabo?`)) await api(`payments/${r.id}/send`, { body: {} });
                await refresh();
              }, "Payment link ready");
            }}>💳 Payment link</button>
          </div>
        )}

        <div className="card">
          <h2>Status</h2>
          <div className="row">
            {STATUSES.map((s) => (
              <button key={s} className={`btn ${l.status === s ? "primary" : ""}`} disabled={!!p.busy} onClick={() => p.run("ds" + s, async () => {
                const body = await askStatus(l, s, p.me);
                if (!body) return;
                await api(`leads/${l.id}`, { method: "PATCH", body });
                await refresh();
              }, s === "CONVERTED" ? "Bikri hoyeche! 🎉" : "Updated")}>{STATUS_BN[s]}</button>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Call log korun</h2>
          <select value={call.outcome} onChange={(e) => setCall({ ...call, outcome: e.target.value })}>
            {OUTCOMES.map((o) => <option key={o}>{o}</option>)}
          </select>
          <label>Ki kotha holo (apotti, budget, kobe...)</label>
          <textarea style={{ minHeight: 70 }} value={call.note} onChange={(e) => setCall({ ...call, note: e.target.value })} />
          <label>Porer follow-up (khali rakhle "dhore nai/busy" te kal auto set)</label>
          <input type="datetime-local" value={call.next} onChange={(e) => setCall({ ...call, next: e.target.value })} />
          <button className="btn primary" style={{ marginTop: 10 }} disabled={!!p.busy} onClick={() => p.run("call", async () => {
            await api(`leads/${l.id}/call`, { body: { outcome: call.outcome, note: call.note, nextFollowUpAt: call.next ? new Date(call.next).toISOString() : undefined } });
            setCall({ outcome: OUTCOMES[0], note: "", next: "" });
            await refresh();
          }, "Call log hoyeche")}>Save</button>
          {l.nextFollowUpAt && (
            <p className="small muted">Porer follow-up: {fmt(l.nextFollowUpAt)} <a href="#" onClick={(e) => { e.preventDefault(); p.run("nf", async () => { await api(`leads/${l.id}`, { method: "PATCH", body: { nextFollowUpAt: null } }); await refresh(); }); }}>muche din</a></p>
          )}
          <label>Follow-up date bodlan</label>
          <input type="datetime-local" defaultValue={toLocalInput(l.nextFollowUpAt)} onBlur={(e) => e.target.value && p.run("nf2", async () => { await api(`leads/${l.id}`, { method: "PATCH", body: { nextFollowUpAt: new Date(e.target.value).toISOString() } }); await refresh(); }, "Follow-up set")} />
        </div>

        <div className="card">
          <h2>Message pathan (app theke)</h2>
          {!ch.whatsapp && !ch.sms ? (
            <p className="small muted">WhatsApp/SMS set kora nai (Settings → Messaging). Upore "WhatsApp" button diye nijer phone theke pathate parben.</p>
          ) : !l.phone ? <p className="small muted">Phone number nai.</p> : (
            <>
              <textarea style={{ minHeight: 70 }} value={msg.text} onChange={(e) => setMsg({ ...msg, text: e.target.value })} placeholder={`Assalamu alaikum ${l.name.split(" ")[0]}, ...`} />
              <div className="row" style={{ marginTop: 8 }}>
                <select style={{ width: 160 }} value={msg.channel} onChange={(e) => setMsg({ ...msg, channel: e.target.value })}>
                  <option value="auto">Auto</option>{ch.whatsapp && <option value="WHATSAPP">WhatsApp</option>}{ch.sms && <option value="SMS">SMS</option>}
                </select>
                <button className="btn primary" disabled={!msg.text || !!p.busy} onClick={() => confirm(`+${l.phone} e message pathabo?`) && p.run("msg", async () => {
                  const r = await api(`leads/${l.id}/message`, { body: msg });
                  setMsg({ ...msg, text: "" });
                  await refresh();
                  p.notify(`${r.via} e gese`);
                })}>Pathao</button>
              </div>
            </>
          )}
        </div>

        <div className="card">
          <h2>Timeline</h2>
          {d.activities.map((a: Any) => (
            <div key={a.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
              <div className="small"><span className="tag">{a.type}</span> <b>{a.outcome}</b> <span className="muted">· {a.by} · {fmt(a.createdAt)}</span></div>
              {a.note && <div className="small pre" style={{ marginTop: 4 }}>{a.note}</div>}
            </div>
          ))}
          {!d.activities.length && <p className="muted small">Ekhono kichu hoy nai.</p>}
        </div>
      </div>
    </div>
  );
}

function FollowUpSettings(p: P) {
  const c = p.me.company;
  const [show, setShow] = useState(false);
  const [plan, setPlan] = useState<{ day: number; text: string }[]>(c.followUpPlanParsed || []);
  const ch = c.channels || {};
  return (
    <div className="card">
      <div className="row between">
        <div>
          <h2 style={{ marginBottom: 4 }}>🤖 Auto follow-up (WhatsApp / SMS)</h2>
          <div className="small muted">
            Lead ashar por nije message jay (jemon 0, 2, 5 din por). Bikri ba "Hariyeche" hole thame. Channel: {ch.whatsapp ? "WhatsApp ✓" : "WhatsApp ✗"} · {ch.sms ? "SMS ✓" : "SMS ✗"}
          </div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setShow(!show)}>{show ? "Lukao" : "Message edit"}</button>
          <div className={`switch ${c.followUpOn ? "on" : ""}`} onClick={() => p.run("fu", async () => {
            if (!c.followUpOn && !ch.whatsapp && !ch.sms) throw new Error("Age Settings → Messaging e WhatsApp ba SMS set korun");
            if (!c.followUpOn && !confirm("Auto follow-up ON korle notun lead der phone e nije message jabe. ON korben?")) return;
            await api("company", { method: "PATCH", body: { followUpOn: !c.followUpOn } }); await p.loadMe();
          })}><span className="track" /><b>{c.followUpOn ? "ON" : "OFF"}</b></div>
        </div>
      </div>
      {show && (
        <div style={{ marginTop: 12 }}>
          <p className="small muted">{"{name}"} = lead er nam, {"{company}"} = company, {"{offer}"} = main offer. Shudhu notun lead e kaj korbe (45 din er beshi purono na).</p>
          {plan.map((s, i) => (
            <div key={i} className="row" style={{ alignItems: "flex-start", marginBottom: 8 }}>
              <div style={{ width: 90 }}><label>Koto din por</label><input type="number" min={0} value={s.day} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, day: +e.target.value } : x)))} /></div>
              <div style={{ flex: 1 }}><label>Message #{i + 1}</label><textarea style={{ minHeight: 60 }} value={s.text} onChange={(e) => setPlan(plan.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} /></div>
              <button className="btn danger" style={{ marginTop: 26 }} onClick={() => setPlan(plan.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <div className="row">
            <button className="btn" onClick={() => setPlan([...plan, { day: (plan.at(-1)?.day || 0) + 3, text: "" }])}>+ Step</button>
            <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("fus", async () => { await api("company", { method: "PATCH", body: { followUpPlan: plan } }); await p.loadMe(); }, "Saved")}>Save</button>
            <button className="btn" disabled={!!p.busy || !c.followUpOn} onClick={() => p.run("fur", async () => { const r = await api("crm/followups/run", { body: {} }); p.notify(`${r.sent} ta message gese`); })}>Ekhoni chalao</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ======================================================================
// 3. LANDING PAGES + TRACKING
// ======================================================================
export function Landing(p: P) {
  const c = p.me.company;
  const [list, setList] = useState<Any[]>([]);
  const [ai, setAi] = useState({ offer: "", audience: "" });
  const [edit, setEdit] = useState<Any>(null);
  const [tr, setTr] = useState({ pixelId: c.pixelId || "", capiToken: c.capiToken || "" });
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const load = useCallback(() => api("landing").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const owner = p.me.user.role === "OWNER";

  return (
    <>
      <div className="top"><h1>Landing Pages & Tracking</h1></div>

      <div className="card">
        <h2>Tracking: Meta Pixel + Conversions API</h2>
        <p className="small muted">
          Pixel landing page e PageView ar Lead pathay. Conversions API server theke pathay: notun lead → "Lead", CRM e "Bikri hoyeche" korle → "Purchase" (dam shoho).
          Ete Meta bujhe kon manush ashole kine, ar ad sei rokom manush khoje. Events Manager → Data source (Pixel) → Settings → "Generate access token".
        </p>
        <div className="grid g2">
          <div><label>Pixel (Dataset) ID</label><input value={tr.pixelId} onChange={(e) => setTr({ ...tr, pixelId: e.target.value.replace(/\D/g, "") })} placeholder="1234567890" /></div>
          <div><label>Conversions API access token</label><input type="password" value={tr.capiToken} onChange={(e) => setTr({ ...tr, capiToken: e.target.value })} placeholder="EAA..." /></div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={!owner || !!p.busy} onClick={() => p.run("tr", async () => { await api("company", { method: "PATCH", body: tr }); await p.loadMe(); }, "Saved")}>Save</button>
          <button className="btn" disabled={!tr.pixelId || !!p.busy} onClick={() => p.run("trt", async () => { const r = await api("tracking/test", { body: {} }); p.notify(`Pixel thik ache: ${r.name}${r.lastFired ? ` · shesh event ${fmt(r.lastFired)}` : ""}`); })}>Test</button>
        </div>
      </div>

      <div className="card">
        <h2>AI diye notun landing page (ek offer, ek form)</h2>
        <div className="grid g2">
          <div><label>Offer (form puron korle ki pabe)</label><input value={ai.offer} onChange={(e) => setAi({ ...ai, offer: e.target.value })} placeholder="Free UK study counselling + scholarship check" /></div>
          <div><label>Kar jonno (optional)</label><input value={ai.audience} onChange={(e) => setAi({ ...ai, audience: e.target.value })} placeholder="HSC/Honours pash, UK te Masters korte chay" /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!ai.offer || !!p.busy} onClick={() => p.run("lai", async () => {
          const pg = await api("landing/ai", { body: ai });
          setAi({ offer: "", audience: "" });
          await load();
          setEdit(pg);
        }, "Page ready (DRAFT) - dekhe LIVE korun")}>{p.busy === "lai" ? "AI likhche..." : "Page banao"}</button>
        <p className="small muted">Page e shudhu Settings er FAQ/brand er tottho use hoy - publish er age porhe nin.</p>
      </div>

      <div className="card">
        <h2>Apnar page gulo</h2>
        <table>
          <thead><tr><th>Page</th><th>Status</th><th>Visit</th><th>Lead</th><th>Conv.</th><th>Bikri</th><th></th></tr></thead>
          <tbody>{list.map((pg) => {
            const url = `${origin}/l/${pg.slug}`;
            return (
              <tr key={pg.id}>
                <td className="small"><b>{pg.title}</b><div><a href={url} target="_blank" rel="noreferrer">{url}</a></div></td>
                <td><span className={`tag ${pg.status === "LIVE" ? "PUBLISHED" : "DRAFT"}`}>{pg.status}</span></td>
                <td>{pg.views}</td><td>{pg.leads}</td><td>{pg.views ? ((pg.leads / pg.views) * 100).toFixed(1) : "0"}%</td><td>{pg.sales}</td>
                <td className="row">
                  <button className="btn" onClick={() => setEdit(pg)}>Edit</button>
                  <button className="btn" disabled={!!p.busy} onClick={() => p.run("lst" + pg.id, async () => { await api(`landing/${pg.id}`, { method: "PATCH", body: { status: pg.status === "LIVE" ? "DRAFT" : "LIVE" } }); await load(); })}>{pg.status === "LIVE" ? "Bondho" : "LIVE koro"}</button>
                  <button className="btn" onClick={() => { navigator.clipboard.writeText(url); p.notify("Link copy hoyeche"); }}>Copy</button>
                  <button className="btn danger" onClick={() => confirm("Page ta muche felbo?") && p.run("ldel" + pg.id, async () => { await api(`landing/${pg.id}`, { method: "DELETE" }); await load(); })}>✕</button>
                </td>
              </tr>
            );
          })}</tbody>
        </table>
        {!list.length && <p className="muted small">Ekhono page nai.</p>}
        <p className="small muted">Page LIVE korle tobei khulbe. App ta public URL e (VPS/domain) thakte hobe, localhost e baire theke khulbe na.</p>
      </div>

      {edit && <LandingEditor {...p} page={edit} onClose={() => setEdit(null)} onSaved={load} />}

      <UtmBuilder pages={list.filter((x) => x.status === "LIVE")} origin={origin} notify={p.notify} />
    </>
  );
}

function LandingEditor(p: P & { page: Any; onClose: () => void; onSaved: () => Promise<unknown> }) {
  const parse = (s: string, d: Any) => { try { return JSON.parse(s); } catch { return d; } };
  const c0 = parse(p.page.content, {});
  const [t, setT] = useState(p.page.title);
  const [c, setC] = useState({
    headline: c0.headline || "", sub: c0.sub || "", offer: c0.offer || "", urgency: c0.urgency || "", cta: c0.cta || "", thanks: c0.thanks || "",
    bullets: (c0.bullets || []).join("\n"), proof: (c0.proof || []).join("\n"),
    faq: (c0.faq || []).map((f: Any) => `${f.q} | ${f.a}`).join("\n"),
  });
  const [qs, setQs] = useState((parse(p.page.questions, []) as string[]).join("\n"));
  const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
  const field = (k: keyof typeof c, label: string, area = false) => (
    <div><label>{label}</label>{area
      ? <textarea style={{ minHeight: 80 }} value={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.value })} />
      : <input value={c[k]} onChange={(e) => setC({ ...c, [k]: e.target.value })} />}</div>
  );
  return (
    <div className="card" style={{ borderColor: "var(--lime-dark)" }}>
      <div className="row between"><h2>Edit: {p.page.title}</h2><button className="btn" onClick={p.onClose}>✕</button></div>
      <label>Page nam (nijer jonno)</label><input value={t} onChange={(e) => setT(e.target.value)} />
      <div className="grid g2">
        {field("headline", "Headline")}
        {field("cta", "Button lekha")}
        {field("sub", "Sub-headline")}
        {field("offer", "Form er upore offer")}
        {field("urgency", "Urgency (shotti hole)")}
        {field("thanks", "Submit er por message")}
        {field("bullets", "Benefit (protiti line e ekta)", true)}
        {field("proof", "Trust point (protiti line e ekta)", true)}
      </div>
      {field("faq", "FAQ: protiti line e \"Proshno | Uttor\"", true)}
      <label>Form er extra proshno (protiti line e ekta; 1-2 ta valo - beshi hole form kom puron hoy)</label>
      <textarea style={{ minHeight: 60 }} value={qs} onChange={(e) => setQs(e.target.value)} />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("led", async () => {
          await api(`landing/${p.page.id}`, {
            method: "PATCH",
            body: {
              title: t,
              content: {
                headline: c.headline, sub: c.sub, offer: c.offer, urgency: c.urgency, cta: c.cta, thanks: c.thanks,
                bullets: lines(c.bullets), proof: lines(c.proof),
                faq: lines(c.faq).map((l) => { const [q, ...a] = l.split("|"); return { q: q.trim(), a: a.join("|").trim() }; }).filter((f) => f.q && f.a),
              },
              questions: lines(qs),
            },
          });
          await p.onSaved();
          p.onClose();
        }, "Saved")}>Save</button>
        <a className="btn" href={`/l/${p.page.slug}`} target="_blank" rel="noreferrer">Dekhun (LIVE hole)</a>
      </div>
    </div>
  );
}

function UtmBuilder({ pages, origin, notify }: { pages: Any[]; origin: string; notify: (m: string) => void }) {
  const [u, setU] = useState({ base: "", source: "facebook", medium: "paid", campaign: "", content: "" });
  const base = u.base || (pages[0] ? `${origin}/l/${pages[0].slug}` : "");
  let link = "";
  try {
    const url = new URL(base);
    for (const [k, v] of [["utm_source", u.source], ["utm_medium", u.medium], ["utm_campaign", u.campaign], ["utm_content", u.content]]) if (v) url.searchParams.set(k, v.trim());
    link = url.toString();
  } catch {}
  return (
    <div className="card">
      <h2>UTM link banan (kon ad/post theke lead elo bujhte)</h2>
      <p className="small muted">Protita ad/post e alada link din. <b>utm_content e ad er nam hubohu likhun</b> - tahole Ads Manager e oi ad er bikri ar CAC dekhabe.</p>
      <div className="grid g3">
        <div style={{ gridColumn: "span 3" }}><label>Page / website link</label>
          <select value={u.base} onChange={(e) => setU({ ...u, base: e.target.value })}>
            {pages.map((pg) => <option key={pg.id} value={`${origin}/l/${pg.slug}`}>{pg.title}</option>)}
            <option value={u.base && !pages.some((pg) => `${origin}/l/${pg.slug}` === u.base) ? u.base : "https://"}>Onno link...</option>
          </select>
          {(!pages.length || !pages.some((pg) => `${origin}/l/${pg.slug}` === base)) && (
            <input style={{ marginTop: 6 }} value={u.base} onChange={(e) => setU({ ...u, base: e.target.value })} placeholder="https://yourwebsite.com/offer" />
          )}
        </div>
        <div><label>Source</label>
          <select value={u.source} onChange={(e) => setU({ ...u, source: e.target.value })}>{["facebook", "instagram", "linkedin", "google", "youtube", "whatsapp", "sms", "email"].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label>Medium</label>
          <select value={u.medium} onChange={(e) => setU({ ...u, medium: e.target.value })}>{["paid", "organic", "story", "bio", "reel", "message", "referral"].map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label>Campaign</label><input value={u.campaign} onChange={(e) => setU({ ...u, campaign: e.target.value })} placeholder="uk-jan-intake" /></div>
        <div style={{ gridColumn: "span 3" }}><label>Content (ad er nam)</label><input value={u.content} onChange={(e) => setU({ ...u, content: e.target.value })} placeholder="Ad 1 - scholarship hook" /></div>
      </div>
      {link && (
        <div className="row" style={{ marginTop: 10 }}>
          <input readOnly value={link} style={{ flex: 1 }} />
          <button className="btn primary" onClick={() => { navigator.clipboard.writeText(link); notify("Copy hoyeche"); }}>Copy</button>
        </div>
      )}
    </div>
  );
}

// ======================================================================
// 4. CUSTOMERS & REFERRAL
// ======================================================================
export function Customers(p: P) {
  const c = p.me.company;
  const [list, setList] = useState<Any[]>([]);
  const [pages, setPages] = useState<Any[]>([]);
  const [sel, setSel] = useState<string[]>([]);
  const [b, setB] = useState({ kind: "review", extra: "", text: "", channel: "auto", landingId: "" });
  const [reviewUrl, setReviewUrl] = useState(c.reviewUrl || "");
  const load = useCallback(async () => {
    setList(await api("customers"));
    const lp = (await api("landing")).filter((x: Any) => x.status === "LIVE");
    setPages(lp);
    setB((x) => ({ ...x, landingId: x.landingId || lp[0]?.id || "" }));
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const lp = pages.find((x) => x.id === b.landingId);
  const ch = c.channels || {};
  const withPhone = list.filter((x) => x.phone);
  const targets = sel.length ? withPhone.filter((x) => sel.includes(x.id)) : withPhone;
  const tot = list.reduce((a, x) => ({ rev: a.rev + (x.saleValue || 0), ref: a.ref + x.referred, refSold: a.refSold + x.referredSold }), { rev: 0, ref: 0, refSold: 0 });
  const preview = targets[0]
    ? b.text.replace(/\{name\}/g, targets[0].name.split(" ")[0]).replace(/\{review_link\}/g, reviewUrl || "{review_link}")
      .replace(/\{ref_link\}/g, lp && targets[0].referralCode ? `${origin}/l/${lp.slug}?ref=${targets[0].referralCode}` : "{ref_link}")
      .replace(/\{company\}/g, c.name).replace(/\{code\}/g, targets[0].referralCode || "")
    : "";

  return (
    <>
      <div className="top"><h1>Customers & Referral</h1></div>
      <p className="small muted">Notun customer anar cheye puronoke abar bikri kora onek shosta. CRM e "Bikri hoyeche" korle customer ekhane ashe ar ekta referral code pay.</p>
      <div className="grid g4">
        <Stat label="Customer" value={list.length} />
        <Stat label={`Mot bikri (${c.currency})`} value={n0(tot.rev)} />
        <Stat label="Referral e asha lead" value={tot.ref} />
        <Stat label="Referral theke bikri" value={tot.refSold} />
      </div>

      <div className="card">
        <h2>Review link</h2>
        <div className="row">
          <input style={{ flex: 1 }} value={reviewUrl} onChange={(e) => setReviewUrl(e.target.value)} placeholder="Google Business review link ba Facebook page review link" />
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("rv", async () => { await api("company", { method: "PATCH", body: { reviewUrl } }); await p.loadMe(); }, "Saved")}>Save</button>
        </div>
      </div>

      <div className="card">
        <h2>Message pathan (review / referral / offer)</h2>
        {!ch.whatsapp && !ch.sms && <p className="small" style={{ color: "var(--amber)" }}>Age Settings → Messaging e WhatsApp ba SMS set korun.</p>}
        <div className="grid g3">
          <div><label>Ki dhoroner</label>
            <select value={b.kind} onChange={(e) => setB({ ...b, kind: e.target.value })}>
              <option value="review">Review chawa</option><option value="referral">Referral (bondhu anle benefit)</option><option value="offer">Notun offer / upsell</option><option value="custom">Nijer moto</option>
            </select></div>
          <div><label>{b.kind === "referral" ? "Referral benefit" : b.kind === "offer" ? "Offer ta ki" : "Extra tottho"}</label><input value={b.extra} onChange={(e) => setB({ ...b, extra: e.target.value })} placeholder={b.kind === "referral" ? "Doujon e 10% discount" : ""} /></div>
          <div><label>&nbsp;</label><button className="btn" disabled={!!p.busy} onClick={() => p.run("bai", async () => { const r = await api("customers/ai", { body: { kind: b.kind, extra: b.extra } }); setB((x) => ({ ...x, text: r.text })); })}>{p.busy === "bai" ? "Likhche..." : "AI diye likho"}</button></div>
        </div>
        <label>Message ({"{name}"}, {"{review_link}"}, {"{ref_link}"}, {"{code}"})</label>
        <textarea value={b.text} onChange={(e) => setB({ ...b, text: e.target.value })} />
        <div className="grid g3">
          <div><label>Referral link er page</label>
            <select value={b.landingId} onChange={(e) => setB({ ...b, landingId: e.target.value })}>
              <option value="">-- nai --</option>{pages.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
            </select></div>
          <div><label>Channel</label>
            <select value={b.channel} onChange={(e) => setB({ ...b, channel: e.target.value })}>
              <option value="auto">Auto (WhatsApp, na hole SMS)</option><option value="WHATSAPP">WhatsApp</option><option value="SMS">SMS</option>
            </select></div>
          <div><label>Kake</label><div className="small" style={{ paddingTop: 8 }}>{sel.length ? `${targets.length} jon select kora` : `Shob customer (${withPhone.length} jon, phone ache)`}</div></div>
        </div>
        {preview && <div className="card small pre" style={{ marginTop: 10, background: "var(--panel2)" }}>{preview}</div>}
        {b.kind === "review" && !reviewUrl && b.text.includes("{review_link}") && <p className="small" style={{ color: "var(--amber)" }}>Review link deya nai.</p>}
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!b.text || !targets.length || !!p.busy} onClick={() =>
          confirm(`${targets.length} jon customer ke ei message pathabo?`) && p.run("bc", async () => {
            const r = await api("customers/broadcast", { body: { text: b.text, ids: sel.length ? sel : undefined, channel: b.channel, landingId: b.landingId } });
            await load();
            p.notify(`${r.ok} ta gese, ${r.fail} ta fail${r.errors.length ? ` · ${r.errors[0]}` : ""}`, r.fail > 0 && r.ok === 0);
          })}>{p.busy === "bc" ? "Pathano hocche..." : `Pathao (${targets.length})`}</button>
      </div>

      <div className="card">
        <h2>Customer list</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr>
              <th><input type="checkbox" checked={!!withPhone.length && sel.length === withPhone.length} onChange={(e) => setSel(e.target.checked ? withPhone.map((x) => x.id) : [])} /></th>
              <th>Nam</th><th>Phone</th><th>Bikri</th><th>Referral code</th><th>Refer korse</th><th>Link</th>
            </tr></thead>
            <tbody>{list.map((x) => (
              <tr key={x.id}>
                <td>{x.phone && <input type="checkbox" checked={sel.includes(x.id)} onChange={(e) => setSel(e.target.checked ? [...sel, x.id] : sel.filter((s) => s !== x.id))} />}</td>
                <td>{x.name}<div className="small muted">{fmt(x.soldAt)}</div></td>
                <td className="small">{x.phone ? <a href={waHref(x.phone)} target="_blank" rel="noreferrer">+{x.phone}</a> : x.contact || "-"}</td>
                <td>{x.saleValue ? n0(x.saleValue) : "-"}</td>
                <td><code>{x.referralCode}</code></td>
                <td>{x.referred} lead · {x.referredSold} bikri</td>
                <td>{lp && x.referralCode && <button className="btn" onClick={() => { navigator.clipboard.writeText(`${origin}/l/${lp.slug}?ref=${x.referralCode}`); p.notify("Referral link copy"); }}>Copy link</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {!list.length && <p className="muted small">Ekhono customer nai. Leads & Sales CRM e kono lead ke "Bikri hoyeche" korun.</p>}
      </div>
    </>
  );
}

// ======================================================================
// 5. SETTINGS: Messaging (SMS / WhatsApp)
// ======================================================================
export function MessagingSettings(p: P) {
  const c = p.me.company;
  const [f, setF] = useState({ smsApiUrl: c.smsApiUrl || "", waPhoneId: c.waPhoneId || "", waToken: c.waToken || "", waTemplate: c.waTemplate || "", waLang: c.waLang || "en" });
  const [phone, setPhone] = useState("");
  const owner = p.me.user.role === "OWNER";
  return (
    <div className="card">
      <h2>Messaging: SMS / WhatsApp (follow-up, review, offer er jonno)</h2>
      <p className="small muted">
        <b>SMS:</b> apnar BD SMS gateway (jemon BulkSMSBD, SSL Wireless, Alpha SMS) er send URL din, number er jaygay <code>{"{to}"}</code> ar message er jaygay <code>{"{msg}"}</code>.
        Jemon: <code>https://bulksmsbd.net/api/smsapi?api_key=KEY&amp;type=text&amp;number={"{to}"}&amp;senderid=ID&amp;message={"{msg}"}</code>
      </p>
      <label>SMS gateway URL</label>
      <input value={f.smsApiUrl} onChange={(e) => setF({ ...f, smsApiUrl: e.target.value })} placeholder="https://...{to}...{msg}" />
      <p className="small muted" style={{ marginTop: 12 }}>
        <b>WhatsApp Cloud API</b> (Meta): developers.facebook.com → apnar App → WhatsApp → API Setup theke Phone number ID ar permanent token.
        Customer 24 ghontar moddhe message na dile prothom message er jonno <b>approved template</b> lage (template e {"{{1}}"} = nam, {"{{2}}"} = message).
      </p>
      <div className="grid g2">
        <div><label>Phone number ID</label><input value={f.waPhoneId} onChange={(e) => setF({ ...f, waPhoneId: e.target.value.replace(/\D/g, "") })} /></div>
        <div><label>Access token</label><input type="password" value={f.waToken} onChange={(e) => setF({ ...f, waToken: e.target.value })} /></div>
        <div><label>Template nam (optional)</label><input value={f.waTemplate} onChange={(e) => setF({ ...f, waTemplate: e.target.value })} placeholder="followup_message" /></div>
        <div><label>Template language</label><input value={f.waLang} onChange={(e) => setF({ ...f, waLang: e.target.value })} placeholder="en / bn" /></div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={!owner || !!p.busy} onClick={() => p.run("msgs", async () => { await api("company", { method: "PATCH", body: f }); await p.loadMe(); }, "Saved")}>Save</button>
        <input style={{ width: 200 }} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nijer phone (test)" />
        <button className="btn" disabled={!phone || !!p.busy} onClick={() => p.run("msgt", async () => { const r = await api("messaging/test", { body: { phone } }); p.notify(`Test ${r.via} e gese`); })}>Test pathao</button>
      </div>
    </div>
  );
}
