"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { Customers, Landing, MessagingSettings, Profit, SalesCrm } from "./growth";
import { UgcFactory } from "./ugc";
import { AiVideoMaker, VideoKey } from "./aivideo";
import { AeoPanel, AgencyPanel, AlertsPanel, BookingPanel, CommandPanel, CrmImportPanel, ReleasePanel } from "./orbit";
import { AdsChannels, Competitors, EmailMkt, Influencers, MoreSettings, Payments, Seo } from "./more";

type Any = any;
const TABS = [
  ["overview", "Overview"],
  ["auto", "Auto Content (AI)"],
  ["status", "Draft / Scheduled / Posted"],
  ["studio", "Post Studio (Gemini)"],
  ["testpage", "Test Page (preview)"],
  ["messages", "Inbox (Messenger/IG)"],
  ["campaigns", "Campaign (Strategist)"],
  ["posts", "Posts & Schedule"],
  ["ads", "Ads Manager"],
  ["inbox", "Comments (Community)"],
  ["leads", "Leads & Sales CRM"],
  ["profit", "Profit & Numbers"],
  ["landing", "Landing Pages & Tracking"],
  ["customers", "Customers & Referral"],
  ["channels", "Google, YouTube & TikTok"],
  ["influencers", "Influencer Marketing"],
  ["competitors", "Competitor Research"],
  ["aivideo", "AI Video Maker"],
  ["ugc", "UGC Video Factory"],
  ["seo", "SEO & Google Business"],
  ["email", "Email Marketing"],
  ["payments", "Payments & Online Shop"],
  ["reports", "Reports (Analyst)"],
  ["accounts", "Social Accounts"],
  ["settings", "Settings"],
  ["command", "Command"],
  ["release", "Mash er Approval & Budget"],
  ["alerts", "Alerts & Audit"],
  ["booking", "Appointment Booking"],
  ["aeo", "AI Visibility (AEO/GEO)"],
  ["crmimport", "CRM Import"],
  ["agency", "Agency & Group"],
] as const;
type Tab = (typeof TABS)[number][0];
// Sidebar group: header e click korle khule/bondho hoy
const GROUPS: { id: string; label: string; tabs: Tab[] }[] = [
  { id: "control", label: "Control & Growth", tabs: ["command", "release", "alerts", "booking", "aeo", "crmimport", "agency"] },
  { id: "home", label: "Overview & Settings", tabs: ["overview", "accounts", "settings"] },
  { id: "content", label: "Content & Posting", tabs: ["status", "auto", "studio", "aivideo", "ugc", "posts", "testpage", "seo", "email"] },
  { id: "ads", label: "Campaign, Ads & Inbox", tabs: ["campaigns", "ads", "channels", "influencers", "competitors", "messages", "inbox"] },
  { id: "sales", label: "Leads, Sales & Profit", tabs: ["leads", "profit", "landing", "customers", "payments", "reports"] },
];
const LABEL = Object.fromEntries(TABS) as Record<Tab, string>;
const PLATFORMS = ["FACEBOOK", "INSTAGRAM", "LINKEDIN"];
const STAGES = ["AWARENESS", "CONSIDERATION", "LEAD", "RETARGETING"];

async function api(path: string, opts: { method?: string; body?: unknown; form?: FormData } = {}) {
  const res = await fetch(`/api/${path}`, {
    method: opts.method || (opts.body || opts.form ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.form ?? (opts.body ? JSON.stringify(opts.body) : undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) window.location.href = "/";
  if (!res.ok) throw new Error(data.error || "Problem hoyeche");
  return data;
}

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-");
const toLocalInput = (d?: string | null) => {
  if (!d) return "";
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const dayTime = (d: string) => new Date(d).toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

export default function Dashboard() {
  const [tab, setTab] = useState<Tab>("overview");
  const [me, setMe] = useState<Any>(null);
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState("");
  const [zoomSrc, setZoomSrc] = useState("");
  const [openGroups, setOpenGroups] = useState<string[]>(["home"]);
  const [sideHidden, setSideHidden] = useState(false);
  const toggleSide = useCallback(() => setSideHidden((v) => {
    try { localStorage.setItem("hx_side_hidden", v ? "0" : "1"); } catch {}
    return !v;
  }), []);
  useEffect(() => {
    try { setSideHidden(localStorage.getItem("hx_side_hidden") === "1"); } catch {}
    // Ctrl+B / Cmd+B diyeo sidebar bondho/khola
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") { e.preventDefault(); toggleSide(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [toggleSide]);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem("hx_groups") || "null"); if (Array.isArray(v)) setOpenGroups(v); } catch {}
  }, []);
  const toggleGroup = (id: string) => setOpenGroups((g) => {
    const next = g.includes(id) ? g.filter((x) => x !== id) : [...g, id];
    try { localStorage.setItem("hx_groups", JSON.stringify(next)); } catch {}
    return next;
  });
  // onno jayga theke tab bodlale (jemon Overview er button) tar group khule jay
  useEffect(() => {
    const gid = GROUPS.find((g) => g.tabs.includes(tab))?.id;
    if (gid) setOpenGroups((g) => (g.includes(gid) ? g : [...g, gid]));
  }, [tab]);

  const notify = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), err ? 7000 : 3500);
  }, []);

  /** button er kaj chalay: loading + error dekhay */
  const run = useCallback(
    async (key: string, fn: () => Promise<unknown>, ok?: string) => {
      setBusy(key);
      try {
        await fn();
        if (ok) notify(ok);
      } catch (e: Any) {
        notify(e.message, true);
      } finally {
        setBusy("");
      }
    },
    [notify]
  );

  const loadMe = useCallback(() => api("auth/me").then(setMe).catch(() => {}), []);
  useEffect(() => { loadMe(); }, [loadMe]);
  // Facebook login theke ferot ashle
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const gOk = q.get("g_connected"), gErr = q.get("g_error");
    if (gOk || gErr) {
      setTab("channels");
      notify(gOk ? "Google connect hoyeche!" : `Google connect hoy nai: ${gErr}`, !!gErr);
      window.history.replaceState(null, "", "/dashboard");
      return;
    }
    const ok = q.get("fb_connected"), err = q.get("fb_error");
    if (ok || err) {
      setTab("accounts");
      notify(ok ? `Facebook connect hoyeche! ${ok} ta page add/update holo` : `Facebook connect hoy nai: ${err}`, !!err);
      window.history.replaceState(null, "", "/dashboard");
    }
  }, [notify]);

  if (!me) return <div className="auth muted">Loading...</div>;
  const p = { me, loadMe, run, busy, notify };

  return (
    <div className={`shell ${sideHidden ? "side-hidden" : ""}`}>
      {sideHidden && (
        <button className="side-toggle floating" onClick={toggleSide} title="Sidebar dekhao (Ctrl+B)" aria-label="Sidebar dekhao"><PanelIcon /></button>
      )}
      <aside className="side" hidden={sideHidden}>
        <div className="side-top">
          <div className="logo">{me.company.whiteLabelName || <>haeli<span>-</span>x</>}</div>
          <button className="side-toggle" onClick={toggleSide} title="Sidebar bondho (Ctrl+B)" aria-label="Sidebar bondho"><PanelIcon /></button>
        </div>
        {me.companies?.length > 1 && (
          <select style={{ marginBottom: 10 }} value={me.company.id}
            onChange={async (e) => { await api("access/switch", { body: { companyId: e.target.value } }); location.reload(); }}>
            {me.companies.map((c: Any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        )}
        {me.openAlerts > 0 && <button className="nav" style={{ color: "var(--amber)" }} onClick={() => setTab("alerts")}>⚠ {me.openAlerts} ta alert</button>}
        {GROUPS.map((g) => {
          const open = openGroups.includes(g.id);
          const hasActive = g.tabs.includes(tab);
          return (
            <div key={g.id} className="navgroup">
              <button className={`navhead ${hasActive ? "has-active" : ""}`} onClick={() => toggleGroup(g.id)} aria-expanded={open}>
                <span>{g.label}</span><span className={`chev ${open ? "open" : ""}`}>›</span>
              </button>
              {open && g.tabs.map((k) => (
                <button key={k} className={`nav sub ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{LABEL[k]}</button>
              ))}
            </div>
          );
        })}
        <div className="side-foot small muted">
          {me.company.name}<br />{me.user.email}
          <br />
          <a href="#" onClick={async (e) => { e.preventDefault(); await api("auth/logout", { body: {} }); location.href = "/"; }}>Logout</a>
        </div>
      </aside>
      <main
        className="main"
        onClickCapture={(e) => {
          // jekono post er chobi te click -> boro kore dekhao
          const t = e.target as HTMLElement;
          // date/time box er jekono jaygay click -> calendar khole
          if (t instanceof HTMLInputElement && t.type === "datetime-local" && !t.disabled) { try { t.showPicker(); } catch { /* purono browser */ } return; }
          if (t.tagName !== "IMG" || t.closest("label,button,a")) return;
          const src = t.getAttribute("src") || "";
          if (!src.startsWith("/api/media/") && !src.startsWith("blob:")) return;
          e.preventDefault();
          e.stopPropagation();
          setZoomSrc(src);
        }}
      >
        {tab === "overview" && <Overview {...p} go={setTab} />}
        {tab === "command" && <CommandPanel {...p} go={(t) => setTab(t as Tab)} />}
        {tab === "release" && <ReleasePanel {...p} />}
        {tab === "alerts" && <AlertsPanel {...p} />}
        {tab === "booking" && <BookingPanel {...p} />}
        {tab === "aeo" && <AeoPanel {...p} />}
        {tab === "crmimport" && <CrmImportPanel {...p} />}
        {tab === "agency" && <AgencyPanel {...p} />}
        {tab === "messages" && <Messages {...p} />}
        {tab === "studio" && <PostStudio {...p} go={setTab} />}
        {tab === "auto" && <AutoContent {...p} go={setTab} />}
        {tab === "testpage" && <TestPage {...p} go={setTab} />}
        {tab === "campaigns" && <Campaigns {...p} go={setTab} />}
        {tab === "posts" && <Posts {...p} />}
        {tab === "status" && <PostStatus {...p} go={setTab} />}
        {tab === "ads" && <Ads {...p} />}
        {tab === "inbox" && <Inbox {...p} />}
        {tab === "leads" && <SalesCrm {...p} />}
        {tab === "profit" && <Profit {...p} />}
        {tab === "landing" && <Landing {...p} />}
        {tab === "customers" && <Customers {...p} />}
        {tab === "channels" && <AdsChannels {...p} />}
        {tab === "influencers" && <Influencers {...p} />}
        {tab === "competitors" && <Competitors {...p} />}
        {tab === "seo" && <Seo {...p} />}
        {tab === "aivideo" && <AiVideoMaker {...p} />}
        {tab === "ugc" && <UgcFactory {...p} />}
        {tab === "email" && <EmailMkt {...p} />}
        {tab === "payments" && <Payments {...p} />}
        {tab === "reports" && <Reports {...p} />}
        {tab === "accounts" && <Accounts {...p} />}
        {tab === "settings" && <Settings {...p} />}
      </main>
      {toast && <div className={`toast ${toast.err ? "err" : ""}`}>{toast.msg}</div>}
      {zoomSrc && <Lightbox src={zoomSrc} onClose={() => setZoomSrc("")} />}
    </div>
  );
}

function PanelIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <line x1="9" y1="4" x2="9" y2="20" />
    </svg>
  );
}

type P = {
  me: Any;
  loadMe: () => Promise<unknown>;
  run: (key: string, fn: () => Promise<unknown>, ok?: string) => Promise<void>;
  busy: string;
  notify: (m: string, e?: boolean) => void;
};

function Autopilot({ me, loadMe, run, busy }: P) {
  const on = me.company.autopilot;
  return (
    <div
      className={`switch ${on ? "on" : ""}`}
      onClick={() => busy !== "auto" && run("auto", async () => { await api("company", { method: "PATCH", body: { autopilot: !on } }); await loadMe(); })}
      title="ON: notun post auto-approve hobe ar comment reply auto jabe"
    >
      <span className="track" />
      <b>Autopilot {on ? "ON" : "OFF"}</b>
    </div>
  );
}


// ======================= LIGHTBOX (chobi boro/choto kore dekha) =======================
function Lightbox({ src, onClose }: { src: string; onClose: () => void }) {
  const [z, setZ] = useState(1);
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [vp, setVp] = useState({ w: 1200, h: 800 });
  useEffect(() => {
    const size = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    size();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") setZ((v) => Math.min(5, +(v + 0.25).toFixed(2)));
      if (e.key === "-") setZ((v) => Math.max(0.25, +(v - 0.25).toFixed(2)));
      if (e.key === "0") setZ(1);
    };
    window.addEventListener("resize", size);
    window.addEventListener("keydown", key);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("resize", size);
      window.removeEventListener("keydown", key);
      document.body.style.overflow = "";
    };
  }, [onClose]);
  const fit = nat ? Math.min((vp.w * 0.92) / nat.w, (vp.h * 0.84) / nat.h, 1.5) : 1;
  const w = nat ? Math.round(nat.w * fit * z) : undefined;
  const btn = { background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", borderRadius: 8, padding: "8px 14px", cursor: "pointer", font: "inherit", fontSize: 15 } as const;
  const pct = nat ? Math.round(fit * z * 100) : 100;
  return (
    <div
      onClick={onClose}
      onWheel={(e) => setZ((v) => Math.min(5, Math.max(0.25, +(v + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.9)", zIndex: 200, overflow: "auto", display: "flex" }}
    >
      <div onClick={(e) => e.stopPropagation()} style={{ position: "fixed", top: 14, right: 14, display: "flex", gap: 8, zIndex: 201, alignItems: "center" }}>
        <button style={btn} onClick={() => setZ((v) => Math.max(0.25, +(v - 0.25).toFixed(2)))} title="Choto (-)">−</button>
        <span style={{ color: "#fff", minWidth: 56, textAlign: "center", fontSize: 14 }}>{pct}%</span>
        <button style={btn} onClick={() => setZ((v) => Math.min(5, +(v + 0.25).toFixed(2)))} title="Boro (+)">+</button>
        <button style={btn} onClick={() => setZ(1)} title="Screen e fit (0)">Fit</button>
        <button style={btn} onClick={() => nat && setZ(1 / fit)} title="Asol size">100%</button>
        <a style={{ ...btn, textDecoration: "none" }} href={src} download>Download</a>
        <button style={btn} onClick={onClose} title="Bondho (Esc)">✕</button>
      </div>
      <img
        src={src}
        alt=""
        onClick={(e) => e.stopPropagation()}
        onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        style={{ margin: "auto", width: w, maxWidth: "none", display: "block", borderRadius: 6, boxShadow: "0 10px 60px rgba(0,0,0,0.6)", padding: "70px 0 30px", boxSizing: "content-box" }}
      />
      <div style={{ position: "fixed", bottom: 12, left: 0, right: 0, textAlign: "center", color: "rgba(255,255,255,0.6)", fontSize: 13, pointerEvents: "none" }}>
        Mouse wheel / + − diye boro-choto · Esc ba baire click kore bondho
      </div>
    </div>
  );
}

// ======================= OVERVIEW =======================
function Overview(p: P & { go: (t: Tab) => void }) {
  const [stats, setStats] = useState<Any>(null);
  const [logs, setLogs] = useState<Any[]>([]);
  const load = useCallback(async () => {
    setStats(await api("stats"));
    setLogs(await api("activity"));
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const s = stats || { posts: {}, leads: {} };
  return (
    <>
      <div className="top">
        <h1>Overview</h1>
        <Autopilot {...p} />
      </div>
      {stats && stats.accounts === 0 && (
        <div className="card">
          <b>Shuru korun:</b> age <a href="#" onClick={(e) => { e.preventDefault(); p.go("accounts"); }}>Social Accounts</a> e page connect korun,
          tarpor <a href="#" onClick={(e) => { e.preventDefault(); p.go("settings"); }}>Settings</a> e brand info din, tarpor Campaign banan.
        </div>
      )}
      <div className="grid g4">
        <div className="card"><div className="muted small">Draft</div><div className="stat">{s.posts.DRAFT || 0}</div></div>
        <div className="card"><div className="muted small">Scheduled (approved)</div><div className="stat">{s.posts.APPROVED || 0}</div></div>
        <div className="card"><div className="muted small">Published</div><div className="stat">{s.posts.PUBLISHED || 0}</div></div>
        <div className="card"><div className="muted small">Failed</div><div className="stat" style={{ color: "var(--red)" }}>{s.posts.FAILED || 0}</div></div>
        <div className="card"><div className="muted small">HOT leads</div><div className="stat" style={{ color: "var(--red)" }}>{s.leads.HOT || 0}</div></div>
        <div className="card"><div className="muted small">WARM leads</div><div className="stat" style={{ color: "var(--amber)" }}>{s.leads.WARM || 0}</div></div>
        <div className="card"><div className="muted small">Reply baki comment</div><div className="stat">{s.pendingComments || 0}</div></div>
        <div className="card"><div className="muted small">Ads (app theke)</div><div className="stat">{s.ads || 0}</div></div>
        <div className="card" style={{ cursor: "pointer" }} onClick={() => p.go("messages")}><div className="muted small">Notun DM (unread)</div><div className="stat">{s.unreadDms || 0}</div></div>
        <div className="card" style={{ cursor: "pointer" }} onClick={() => p.go("messages")}><div className="muted small">Manush lagbe</div><div className="stat" style={{ color: "var(--amber)" }}>{s.needsHuman || 0}</div></div>
        <div className="card"><div className="muted small">Aajker lead</div><div className="stat" style={{ color: "var(--lime)" }}>{s.leadsToday || 0}</div></div>
        <div className="card" style={{ cursor: "pointer" }} onClick={() => p.go("ads")}><div className="muted small">Ad khoroch 7 din / result proti khoroch</div><div className="stat">{Math.round(s.adSpend7d || 0)}<span className="small muted"> / {s.adResults7d ? Math.round(s.adSpend7d / s.adResults7d) : "-"}</span></div></div>
      </div>
      <div className="card">
        <div className="row between">
          <h2>Agent activity</h2>
          <div className="row">
            <button className="btn" disabled={!!p.busy} onClick={() => p.run("sync", async () => { const r = await api("comments/sync", { body: {} }); await load(); p.notify(`${r.found} ta notun comment`); })}>
              {p.busy === "sync" ? "Checking..." : "Comment check"}
            </button>
            <button className="btn" onClick={() => load()}>Refresh</button>
          </div>
        </div>
        <table>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}><td className="small muted" style={{ width: 150 }}>{fmt(l.createdAt)}</td><td style={{ width: 120 }}><span className="tag">{l.agent}</span></td><td>{l.message}</td></tr>
            ))}
            {!logs.length && <tr><td className="muted">Ekhono kono kaj hoy nai</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ======================= CAMPAIGNS =======================
function Campaigns(p: P & { go: (t: Tab) => void }) {
  const [list, setList] = useState<Any[]>([]);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState<Any>({ name: "", goal: "", offer: "", audience: "", platforms: ["FACEBOOK", "INSTAGRAM"], weeks: 2, postsPerWeek: 5, startDate: today });
  const [images, setImages] = useState(false);
  const load = useCallback(() => api("campaigns").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const togglePlat = (x: string) => setF({ ...f, platforms: f.platforms.includes(x) ? f.platforms.filter((y: string) => y !== x) : [...f.platforms, x] });

  return (
    <>
      <div className="top"><h1>Campaign — A to Z funnel</h1></div>
      <div className="card">
        <h2>Notun campaign (Strategist agent plan banabe)</h2>
        <div className="grid g2">
          <div><label>Campaign name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="UK Jan Intake 2027" /></div>
          <div><label>Goal</label><input value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="30 din e 200 ta qualified lead" /></div>
          <div><label>Offer / product</label><input value={f.offer} onChange={(e) => setF({ ...f, offer: e.target.value })} placeholder="Free counselling + IELTS app" /></div>
          <div><label>Audience</label><input value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} placeholder="HSC/Bachelor passed, 18-28, Dhaka" /></div>
          <div><label>Start date</label><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></div>
          <div className="row">
            <div style={{ flex: 1 }}><label>Week</label><input type="number" min={1} max={8} value={f.weeks} onChange={(e) => setF({ ...f, weeks: e.target.value })} /></div>
            <div style={{ flex: 1 }}><label>Post / week</label><input type="number" min={1} max={14} value={f.postsPerWeek} onChange={(e) => setF({ ...f, postsPerWeek: e.target.value })} /></div>
          </div>
        </div>
        <label>Platforms</label>
        <div>{PLATFORMS.map((x) => (
          <label key={x} className="check"><input type="checkbox" checked={f.platforms.includes(x)} onChange={() => togglePlat(x)} />{x}</label>
        ))}</div>
        <div style={{ marginTop: 12 }}>
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("plan", async () => { await api("campaigns", { body: f }); await load(); }, "Plan ready!")}>
            {p.busy === "plan" ? "AI plan banacche (1-2 min)..." : "AI plan banao"}
          </button>
        </div>
      </div>

      {list.map((c) => {
        const plan = (() => { try { return JSON.parse(c.plan); } catch { return {}; } })();
        return (
          <div className="card" key={c.id}>
            <div className="row between">
              <div><h2 style={{ marginBottom: 2 }}>{c.name}</h2><span className="muted small">{c.goal} · {c.platforms} · {c.weeks} week · {c._count.posts} post</span></div>
              <span className="tag">{c.status}</span>
            </div>
            {plan.summary && <p className="pre">{plan.summary}</p>}
            {plan.stages && (
              <div className="grid g4">
                {plan.stages.map((s: Any) => (
                  <div key={s.stage} style={{ background: "var(--panel2)", padding: 10, borderRadius: 8 }}>
                    <b className="small">{s.stage}</b>
                    <div className="small">{s.objective}</div>
                    <div className="small muted">KPI: {s.kpi}</div>
                  </div>
                ))}
              </div>
            )}
            {plan.adsAdvice && <p className="small"><b>Ads advice:</b> {plan.adsAdvice}</p>}
            {plan.posts && (
              <details style={{ marginTop: 8 }}>
                <summary className="small">{plan.posts.length} ta post idea dekhun</summary>
                <table><tbody>{plan.posts.map((x: Any, i: number) => (
                  <tr key={i}><td className="small">Day {x.day}</td><td><span className="tag">{x.stage}</span></td><td className="small">{x.platform}/{x.type}</td><td className="small">{x.topic}<div className="muted">{x.angle}</div></td></tr>
                ))}</tbody></table>
              </details>
            )}
            <div className="row" style={{ marginTop: 12 }}>
              <label className="check"><input type="checkbox" checked={images} onChange={(e) => setImages(e.target.checked)} />Image o banao (beshi somoy/khoroch)</label>
              <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("gen" + c.id, async () => { const r = await api(`campaigns/${c.id}/generate`, { body: { withImages: images } }); await load(); p.notify(`${r.made} ta post ready — Posts tab e dekhun`); })}>
                {p.busy === "gen" + c.id ? "Copywriter likhche..." : "Shob post toiri koro"}
              </button>
              <button className="btn" disabled={!!p.busy} onClick={() => p.run("re" + c.id, async () => { await api(`campaigns/${c.id}/replan`, { body: {} }); await load(); }, "Notun plan ready")}>Re-plan</button>
              <button className="btn" onClick={() => p.go("posts")}>Posts e jao</button>
              <button className="btn danger" onClick={() => confirm("Campaign delete korben?") && p.run("del", async () => { await api(`campaigns/${c.id}`, { method: "DELETE" }); await load(); })}>Delete</button>
            </div>
          </div>
        );
      })}
    </>
  );
}

// ======================= POSTS =======================
function Posts(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState({ platform: "FACEBOOK", type: "IMAGE", stage: "AWARENESS", topic: "" });
  const load = useCallback(() => api(`posts${filter ? `?status=${filter}` : ""}`).then(setList), [filter]);
  useEffect(() => { load().catch(() => {}); }, [load]);

  return (
    <>
      <div className="top">
        <h1>Posts & Schedule</h1>
        <div className="row">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 160 }}>
            <option value="">Shob</option><option>DRAFT</option><option>APPROVED</option><option>PUBLISHED</option><option>FAILED</option>
          </select>
          <Autopilot {...p} />
        </div>
      </div>
      <ManualPost {...p} reload={load} />
      <div className="card">
        <h2>Quick post (Copywriter)</h2>
        <div className="row">
          <select value={q.platform} onChange={(e) => setQ({ ...q, platform: e.target.value })} style={{ width: 140 }}>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</select>
          <select value={q.type} onChange={(e) => setQ({ ...q, type: e.target.value })} style={{ width: 110 }}><option>IMAGE</option><option>TEXT</option><option>REEL</option></select>
          <select value={q.stage} onChange={(e) => setQ({ ...q, stage: e.target.value })} style={{ width: 160 }}>{STAGES.map((x) => <option key={x}>{x}</option>)}</select>
          <input style={{ flex: 1, minWidth: 220 }} value={q.topic} onChange={(e) => setQ({ ...q, topic: e.target.value })} placeholder="Topic: UK te scholarship kivabe pabo" />
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("quick", async () => { await api("posts", { body: q }); setQ({ ...q, topic: "" }); await load(); }, "Post ready")}>
            {p.busy === "quick" ? "Likhche..." : "Likho"}
          </button>
        </div>
      </div>
      {list.map((post) => <PostCard key={post.id} post={post} reload={load} {...p} />)}
      {!list.length && <p className="muted">Kono post nai.</p>}
    </>
  );
}

// ======================= DRAFT / SCHEDULED / POSTED (ek nojore) =======================
const STATUS_TABS: [string, string, string][] = [
  ["DRAFT", "Draft", "Approve kora hoy nai - nije theke jabe na."],
  ["APPROVED", "Scheduled", "Approve kora ache - shomoy hole nije page e jabe. App chalu thakte hobe."],
  ["PUBLISHED", "Posted", "Page e chole geche. Link e chepe Facebook e dekhun."],
  ["FAILED", "Failed", "Jay nai - karon dekhe thik korun, tarpor notun shomoy diye abar approve korun."],
  ["UNKNOWN", "Jachai korun", "Gese kina nishchit na. Page dekhe 'Alerts & Audit' tab e janan - nije abar pathabe na."],
];

/** Kon token diye post jacche, thik ache kina - ar ekhanei bodlano */
function TokenBar(p: P) {
  const [accs, setAccs] = useState<Any[] | null>(null);
  const [checks, setChecks] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [edit, setEdit] = useState("");
  const [token, setToken] = useState("");
  const load = useCallback(async () => {
    const l = (await api("accounts")).filter((a: Any) => a.platform !== "LINKEDIN");
    setAccs(l);
    await Promise.all(l.map((a: Any) => api(`accounts/${a.id}/check`).then((r) => setChecks((x) => ({ ...x, [a.id]: r }))).catch(() => {})));
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  if (!accs) return null;
  if (!accs.length) return <div className="card" style={{ borderColor: "var(--red)", padding: 12 }}>⚠ Kono Facebook page connect kora nai. <b>Social Accounts</b> e giye connect korun, na hole post jabe na.</div>;
  return (
    <div className="card" style={{ padding: 12, borderColor: accs.some((a) => checks[a.id] && !checks[a.id].ok) ? "var(--red)" : "var(--line)" }}>
      {accs.map((a) => {
        const c = checks[a.id];
        return (
          <div key={a.id} style={{ padding: "4px 0" }}>
            <div className="row between">
              <div><span className="tag">{a.platform}</span> <b>{a.name}</b>{" "}
                <span className="small" style={{ color: !c ? "var(--muted)" : c.ok ? "var(--lime)" : "var(--red)" }}>{!c ? "Token check korche..." : `${c.ok ? "✓" : "⚠"} ${c.message}`}</span></div>
              {a.externalId !== "TEST" && <button className={`btn ${c && !c.ok ? "primary" : ""}`} onClick={() => { setEdit(edit === a.id ? "" : a.id); setToken(""); }}>{edit === a.id ? "Bondho koro" : "Token update"}</button>}
            </div>
            {edit === a.id && (
              <div className="row" style={{ marginTop: 8 }}>
                <input type="password" autoComplete="off" aria-label="Notun access token" style={{ flex: 1, minWidth: 260 }} value={token} onChange={(e) => setToken(e.target.value)} placeholder="Notun User token paste korun" />
                <button className="btn primary" disabled={!!p.busy || !token.trim()} onClick={() => p.run("tokup", async () => {
                  await api(`accounts/${a.id}`, { method: "PATCH", body: { accessToken: token } });
                  setEdit(""); setToken(""); await load();
                }, "Token update hoyeche - shob post ekhon eita diye jabe")}>{p.busy === "tokup" ? "Check korche..." : "Save"}</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function PostStatus(p: P & { go: (t: Tab) => void }) {
  const [list, setList] = useState<Any[] | null>(null);
  const [st, setSt] = useState("DRAFT");
  const [open, setOpen] = useState("");
  const load = useCallback(() => api("posts").then(setList), []);
  // post hoye gele nije bodle jay
  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 20000);
    return () => clearInterval(t);
  }, [load]);
  if (!list) return <p className="muted">Loading...</p>;
  const of = (x: string) => list.filter((u) => u.status === x);
  const rows = of(st);
  const next = of("APPROVED").find((u) => u.scheduledAt && new Date(u.scheduledAt).getTime() > Date.now());
  const late = (u: Any) => u.scheduledAt && new Date(u.scheduledAt).getTime() < Date.now();
  const link = (u: Any) => (u.platform === "FACEBOOK" && /^[\d_]+$/.test(u.externalId || "") ? `https://www.facebook.com/${u.externalId}` : "");

  const postNow = (u: Any) => {
    if (!confirm(`"${u.topic}" ekhoni ${u.platform} page e post korben? Caption ta dekhe niyechen to?`)) return;
    p.run("now" + u.id, async () => { try { await api(`posts/${u.id}/publish`, { body: {} }); } finally { await load(); } }, "Post hoye geche! Posted e dekhun.");
  };
  const approve = (u: Any) => {
    if (!u.scheduledAt || late(u)) { setOpen(u.id); return p.notify("Shomoy par hoye geche - notun date/time diye Approve korun", true); }
    if (!confirm(`"${u.topic}" ${dayTime(u.scheduledAt)} e nije post hobe. Approve korben?`)) return;
    p.run("ap" + u.id, async () => { await api(`posts/${u.id}`, { method: "PATCH", body: { status: "APPROVED" } }); await load(); }, "Approved - Scheduled e gelo");
  };
  // Failed gula: 10 minute por theke, 30 minute por por, onno scheduled post er faka jaygay
  const retryAll = () => {
    if (!confirm(`${rows.length} ta failed post 30 minute por por abar pathano hobe (10 minute por theke). Caption gula thik ache to?`)) return;
    p.run("retry", async () => {
      const taken = of("APPROVED").map((u) => new Date(u.scheduledAt).getTime());
      let t = Date.now() + 10 * 60_000;
      try {
        for (const u of rows) {
          while (taken.some((x) => Math.abs(x - t) < 20 * 60_000)) t += 10 * 60_000;
          await api(`posts/${u.id}`, { method: "PATCH", body: { status: "APPROVED", scheduledAt: new Date(t).toISOString() } });
          t += 30 * 60_000;
        }
      } finally { await load(); }
      setSt("APPROVED");
    }, "Abar schedule hoyeche");
  };

  return (
    <>
      <div className="top">
        <h1>Draft / Scheduled / Posted</h1>
        <span className="small muted">{next ? <>Porer post: <b>{next.topic || next.platform}</b> — {fmt(next.scheduledAt)}</> : "Shamne kono scheduled post nai"}</span>
      </div>
      <TokenBar {...p} />
      <div className="row" role="tablist" style={{ marginBottom: 14 }}>
        {STATUS_TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={st === k} className={`btn ${st === k ? "primary" : ""}`} onClick={() => { setSt(k); setOpen(""); }}
            style={k === "FAILED" && st !== k && of(k).length ? { color: "var(--red)", borderColor: "var(--red)" } : undefined}>{l} ({of(k).length})</button>
        ))}
        {st === "FAILED" && rows.length > 0 && <button className="btn" disabled={!!p.busy} onClick={retryAll}>{p.busy === "retry" ? "Schedule hocche..." : "Shob failed abar schedule koro"}</button>}
      </div>
      <p className="small muted">{STATUS_TABS.find(([k]) => k === st)![2]} 20 second por por nije refresh hoy.</p>
      {rows.map((u) => open === u.id ? (
        <div key={u.id}>
          <button className="btn" style={{ marginBottom: 6 }} onClick={() => setOpen("")}>Edit bondho koro</button>
          <PostCard post={u} reload={load} {...p} />
        </div>
      ) : (
        <div key={u.id} className="card row" style={{ flexWrap: "nowrap", alignItems: "flex-start", gap: 14, padding: 12 }}>
          {u.imageFile ? <img src={`/api/media/${u.imageFile}?v=3`} alt="" loading="lazy" style={{ width: 72, height: 90, objectFit: "contain", background: "var(--bg)", borderRadius: 6, flexShrink: 0 }} />
            : <div className="ph" style={{ width: 72, height: 90, flexShrink: 0 }}>{u.videoFile ? "Video" : "Lekha"}</div>}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="row"><b>{u.topic || "(nam nai)"}</b><span className="tag">{u.platform}</span></div>
            <div className="small" style={{ marginTop: 4 }}>
              {st === "PUBLISHED" ? <span style={{ color: "var(--lime)" }}>✓ Post hoyeche: {fmt(u.publishedAt)}</span>
                : <span className={late(u) ? "" : "muted"} style={late(u) ? { color: "var(--amber)" } : undefined}>
                    {u.scheduledAt ? dayTime(u.scheduledAt) : "Date deya nai"}
                    {late(u) && (st === "APPROVED" ? " — shomoy hoyeche, ektu por jabe" : st === "DRAFT" ? " — shomoy par hoye geche, approve kora hoy nai" : "")}
                  </span>}
            </div>
            {st === "FAILED" && u.error && <div className="small" style={{ color: "var(--red)", marginTop: 4, overflowWrap: "anywhere" }}>Karon: {u.error}</div>}
            <div className="small muted" style={{ marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.caption}</div>
          </div>
          {st === "PUBLISHED"
            ? link(u) ? <a className="btn" href={link(u)} target="_blank" rel="noreferrer">Facebook e dekhun</a> : null
            : (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flexShrink: 0 }}>
                {st === "DRAFT" && <button className="btn primary" disabled={!!p.busy} onClick={() => approve(u)}>Approve</button>}
                <button className={`btn ${st === "FAILED" ? "primary" : ""}`} disabled={!!p.busy} onClick={() => postNow(u)}>{p.busy === "now" + u.id ? "Posting..." : st === "FAILED" ? "Abar pathao" : "Ekhoni post"}</button>
                <button className="btn" onClick={() => setOpen(u.id)}>Edit</button>
              </div>
            )}
        </div>
      ))}
      {!rows.length && <p className="muted">Ekhane kono post nai.</p>}
    </>
  );
}

function ManualPost(p: P & { reload: () => Promise<unknown> }) {
  const [platform, setPlatform] = useState("FACEBOOK");
  const [kind, setKind] = useState("POST");
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [when, setWhen] = useState("");
  const [key, setKey] = useState(0);
  const send = (mode: "now" | "schedule" | "draft") =>
    p.run("manual", async () => {
      if (mode === "schedule" && !when) throw new Error("Schedule er somoy din");
      const fd = new FormData();
      fd.set("platform", platform);
      fd.set("caption", caption);
      fd.set("kind", kind);
      if (kind === "CAROUSEL") files.forEach((f) => fd.append("files", f));
      else if (file) fd.set("file", file);
      if (mode === "schedule") fd.set("scheduledAt", new Date(when).toISOString());
      if (mode === "now") fd.set("publishNow", "true");
      await api("posts/manual", { form: fd }).finally(() => p.reload());
      setCaption(""); setFile(null); setFiles([]); setWhen(""); setKey((k) => k + 1);
    }, mode === "now" ? "Page e post hoye geche!" : mode === "schedule" ? "Schedule hoyeche" : "Draft e rakha holo");
  return (
    <div className="card">
      <h2>Nijer post (AI chara)</h2>
      <p className="small muted" style={{ marginTop: -6 }}>Nijer banano chobi/video ar caption diye sorasori post, Story ba Carousel. Story te caption dekhay na. Instagram Story/Carousel e app public https (VPS) e thakte hobe.</p>
      <div className="row" style={{ alignItems: "flex-start" }}>
        <div style={{ width: 160 }}>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)}>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</select>
          <select style={{ marginTop: 8 }} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="POST">Normal post</option><option value="STORY">Story</option><option value="CAROUSEL">Carousel (2-10 chobi)</option>
          </select>
          {kind === "CAROUSEL" ? (
            <>
              <label className="btn" style={{ marginTop: 8, color: "var(--text)", textAlign: "center" }}>
                {files.length ? `${files.length} ta chobi` : "Chobi gulo din"}
                <input key={key} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} />
              </label>
              <div className="row" style={{ marginTop: 8, gap: 4 }}>
                {files.map((f, i) => <img key={i} src={URL.createObjectURL(f)} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6 }} />)}
              </div>
            </>
          ) : (
          <label className="btn" style={{ marginTop: 8, color: "var(--text)", textAlign: "center" }}>
            {file ? "Chobi bodlan" : "Chobi/video din"}
            <input key={key} type="file" accept="image/*,video/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          )}
          {kind !== "CAROUSEL" && file && (file.type.startsWith("image/")
            ? <img src={URL.createObjectURL(file)} alt="" style={{ width: 160, height: 160, objectFit: "cover", borderRadius: 8, marginTop: 8 }} />
            : <p className="small">{file.name}</p>)}
        </div>
        <textarea style={{ flex: 1, minWidth: 260, minHeight: 200 }} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Caption paste korun (hashtag soho)..." />
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn primary" disabled={!!p.busy} onClick={() => confirm("Ekhoni page e post korben?") && send("now")}>{p.busy === "manual" ? "Posting..." : "Ekhoni post"}</button>
        <input type="datetime-local" style={{ width: 210 }} value={when} onChange={(e) => setWhen(e.target.value)} />
        <button className="btn" disabled={!!p.busy} onClick={() => send("schedule")}>Schedule</button>
        <button className="btn" disabled={!!p.busy} onClick={() => send("draft")}>Draft e rakho</button>
      </div>
    </div>
  );
}

const SIZE_OPTS: [string, string][] = [["4:5", "4:5 — Facebook feed (bhalo)"], ["1:1", "1:1 — Square"], ["9:16", "9:16 — Story"], ["16:9", "16:9 — Chowra"]];
/** chobir asol map theke size ber kore */
const sizeOf = (img: HTMLImageElement) => SIZE_OPTS.map(([k]) => k).find((k) => { const [a, b] = k.split(":").map(Number); return Math.abs(img.naturalWidth / img.naturalHeight - a / b) < 0.02; }) || "";

function PostCard({ post, reload, run, busy }: P & { post: Any; reload: () => Promise<unknown> }) {
  const [e, setE] = useState({ caption: post.caption, hashtags: post.hashtags, script: post.script, scheduledAt: toLocalInput(post.scheduledAt) });
  const locked = post.status === "PUBLISHED";
  const [size, setSize] = useState("");
  const timeChanged = !locked && e.scheduledAt !== toLocalInput(post.scheduledAt);
  const timeLate = !!e.scheduledAt && new Date(e.scheduledAt).getTime() < Date.now();
  const k = (x: string) => x + post.id;
  const save = (extra: Any = {}) =>
    api(`posts/${post.id}`, { method: "PATCH", body: { ...e, scheduledAt: e.scheduledAt ? new Date(e.scheduledAt).toISOString() : null, ...extra } });

  const upload = (file?: File) => {
    if (!file) return;
    const fd = new FormData();
    fd.set("file", file);
    run(k("up"), async () => { await api(`posts/${post.id}/media`, { form: fd }); await reload(); }, "Upload hoyeche");
  };

  return (
    <div className="card post">
      <div>
        {post.videoFile ? (
          <video src={`/api/media/${post.videoFile}`} controls />
        ) : post.imageFile ? (
          <img src={`/api/media/${post.imageFile}?v=3`} alt="" style={{ height: "auto", maxHeight: 340, objectFit: "contain" }} onLoad={(x) => setSize(sizeOf(x.currentTarget))} />
        ) : (
          <div className="ph">{post.type === "TEXT" ? "Text post" : post.type === "REEL" ? "Video upload korun" : "Image nai"}</div>
        )}
        {post.type === "CAROUSEL" && (() => {
          let extra: string[] = [];
          try { extra = JSON.parse(post.mediaFiles || "[]"); } catch {}
          return extra.length ? (
            <div className="row" style={{ gap: 4, marginTop: 6 }}>
              {extra.map((f) => <img key={f} src={`/api/media/${f}`} alt="" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6 }} />)}
            </div>
          ) : null;
        })()}
        {!locked && post.imageFile && !post.videoFile && post.type !== "CAROUSEL" && (
          <div style={{ width: 180 }}>
            <label htmlFor={k("size")}>{busy === k("size") ? "Size bodlacche..." : "Post er size"}</label>
            <select id={k("size")} value={size} disabled={!!busy} onChange={(x) => { const aspect = x.target.value; run(k("size"), async () => { await api(`posts/${post.id}/resize`, { body: { aspect } }); await reload(); }, `Size ${aspect} hoyeche`); }}>
              {!size && <option value="">Onno size</option>}
              {SIZE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        )}
        {!locked && (
          <div className="row" style={{ marginTop: 8 }}>
            {post.type !== "TEXT" && (
              <button className="btn" disabled={!!busy} onClick={() => run(k("img"), async () => { await api(`posts/${post.id}/image`, { body: {} }); await reload(); }, "Image ready")}>
                {busy === k("img") ? "Banacche..." : "AI image"}
              </button>
            )}
            <label className="btn" style={{ margin: 0, color: "var(--text)" }}>
              {busy === k("up") ? "Uploading..." : "Upload"}
              <input type="file" accept="image/*,video/*" hidden onChange={(ev) => upload(ev.target.files?.[0])} />
            </label>
          </div>
        )}
      </div>
      <div>
        <div className="row between">
          <div className="row">
            <span className={`tag ${post.status}`}>{post.status}</span>
            <span className="tag">{post.platform}</span>
            <span className="tag">{post.type}</span>
            <span className="tag">{post.stage}</span>
          </div>
          <span className="small muted">{locked ? `Posted ${fmt(post.publishedAt)}` : ""}</span>
        </div>
        {post.topic && <h3 style={{ marginTop: 8 }}>{post.topic}</h3>}
        {post.error && <p className="small" style={{ color: "var(--red)" }}>⚠ {post.error}</p>}
        <label>Caption</label>
        <textarea value={e.caption} disabled={locked} onChange={(x) => setE({ ...e, caption: x.target.value })} />
        <label>Hashtags</label>
        <input value={e.hashtags} disabled={locked} onChange={(x) => setE({ ...e, hashtags: x.target.value })} />
        {(post.type === "REEL" || post.script) && (
          <>
            <label>Reel / video script</label>
            <textarea value={e.script} disabled={locked} onChange={(x) => setE({ ...e, script: x.target.value })} />
          </>
        )}
        {locked ? (
          <p className="small muted">Metrics: {post.metrics}</p>
        ) : (
          <>
          <label htmlFor={k("when")}>Kokhon post jabe (date o time)</label>
          <div className="row">
            <input id={k("when")} type="datetime-local" style={{ width: 230 }} value={e.scheduledAt} onChange={(x) => setE({ ...e, scheduledAt: x.target.value })} />
            <b className="small">{e.scheduledAt ? dayTime(e.scheduledAt) : "Date deya nai"}</b>
            {timeChanged && <span className="small" style={{ color: "var(--amber)" }}>Bodlano hoyeche — Save chapun</span>}
            {timeLate && !timeChanged && <span className="small" style={{ color: "var(--amber)" }}>{post.status === "APPROVED" ? "Shomoy hoyeche — ektu por post hobe" : "Shomoy par hoye geche — notun date din"}</span>}
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <button className={`btn ${timeChanged ? "primary" : ""}`} disabled={!!busy} onClick={() => run(k("save"), async () => {
              if (timeChanged && timeLate) throw new Error("Shomoy par hoye geche - shamner date/time din");
              await save(); await reload();
            }, "Save hoyeche")}>Save</button>
            {post.status !== "APPROVED" ? (
              <button className="btn primary" disabled={!!busy} onClick={() => run(k("ap"), async () => {
                if (!e.scheduledAt) throw new Error("Age schedule time din");
                if (timeLate) throw new Error("Shomoy par hoye geche - shamner date/time din");
                await save({ status: "APPROVED" }); await reload();
              }, "Approved — time hole auto post hobe")}>Approve & schedule</button>
            ) : (
              <button className="btn" disabled={!!busy} onClick={() => run(k("un"), async () => { await save({ status: "DRAFT" }); await reload(); })}>Unschedule</button>
            )}
            <button className="btn" disabled={!!busy} onClick={() => confirm("Ekhoni post korben?") && run(k("pub"), async () => { await save(); await api(`posts/${post.id}/publish`, { body: {} }); await reload(); }, "Post hoye geche!")}>
              {busy === k("pub") ? "Posting..." : "Ekhoni post"}
            </button>
            <button className="btn" disabled={!!busy} onClick={() => run(k("rw"), async () => { const n = await api(`posts/${post.id}/rewrite`, { body: {} }); setE({ ...e, caption: n.caption, hashtags: n.hashtags, script: n.script }); }, "Notun kore likhlo")}>
              {busy === k("rw") ? "..." : "Rewrite"}
            </button>
            <button className="btn danger" onClick={() => confirm("Delete?") && run(k("del"), async () => { await api(`posts/${post.id}`, { method: "DELETE" }); await reload(); })}>Delete</button>
          </div>
          </>
        )}
      </div>
    </div>
  );
}

// ======================= ADS =======================
const OBJECTIVE_INFO: Record<string, string> = {
  LEADS: "Lead form (Instant Form) - phone/email app e chole ashbe",
  MESSAGES: "Click-to-Messenger - manush inbox e message korbe, AI reply dibe",
  TRAFFIC: "Website e visitor pathano",
  AWARENESS: "Beshi manusher kache brand pouchano (reach)",
};

const DECISION_BN: Record<string, string> = { SCALE: "Barao +20%", KEEP: "Chalu rakho", WAIT: "Opekkha", FIX: "Thik koro", PAUSE: "Bondho koro" };
const DECISION_COLOR: Record<string, string> = { SCALE: "var(--lime)", KEEP: "var(--blue)", WAIT: "var(--muted)", FIX: "var(--amber)", PAUSE: "var(--red)" };

function Ads(p: P) {
  const c = p.me.company;
  const [stats, setStats] = useState<Any[]>([]);
  const [ads, setAds] = useState<Any[]>([]);
  const [pages, setPages] = useState<Any[]>([]);
  const [posts, setPosts] = useState<Any[]>([]);
  const [boost, setBoost] = useState({ postId: "", dailyBudget: 300, days: 5, countries: "BD", ageMin: 18, ageMax: 35 });
  const [opt, setOpt] = useState({ maxCpl: c.maxCpl, targetCpl: c.targetCpl, minSpendToJudge: c.minSpendToJudge, maxDailyBudget: c.maxDailyBudget });

  const load = useCallback(async () => {
    setStats(await api("adstats"));
    setAds(await api("ads"));
    const accs = await api("accounts");
    const fb = accs.filter((a: Any) => a.platform === "FACEBOOK");
    setPages(fb);
    setPosts((await api("posts?status=PUBLISHED")).filter((x: Any) => x.platform === "FACEBOOK"));
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const tot = stats.reduce((a, s) => ({ spend: a.spend + s.spend, leads: a.leads + s.leads, msgs: a.msgs + s.messages, clicks: a.clicks + s.clicks }), { spend: 0, leads: 0, msgs: 0, clicks: 0 });
  const results = tot.leads + tot.msgs;

  return (
    <>
      <div className="top">
        <h1>Ads Manager</h1>
        <button className="btn" disabled={!!p.busy} onClick={() => p.run("adsync", async () => { const r = await api("adstats/sync", { body: {} }); await load(); p.notify(`${r.count} ta ad update` + (r.actions.length ? ` · ${r.actions.length} ta auto action` : "")); })}>
          {p.busy === "adsync" ? "Meta theke ana hocche..." : "Performance sync"}
        </button>
      </div>

      <div className="grid g4">
        <div className="card"><div className="muted small">Khoroch (7 din)</div><div className="stat">{Math.round(tot.spend)}</div></div>
        <div className="card"><div className="muted small">Lead + message</div><div className="stat">{tot.leads} + {tot.msgs}</div></div>
        <div className="card"><div className="muted small">Proti result khoroch (CPL)</div><div className="stat">{results ? Math.round(tot.spend / results) : "-"}</div></div>
        <div className="card"><div className="muted small">Click</div><div className="stat">{tot.clicks}</div></div>
      </div>

      <div className="card">
        <h2>Ad performance (last 7 din, Ads Manager er shob ad)</h2>
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Ad</th><th>Status</th><th>Khoroch</th><th>Lead</th><th>Msg</th><th>CPL</th><th>CTR</th><th>Bikri (30d)</th><th>CAC</th><th>Shiddhanto</th><th></th></tr></thead>
            <tbody>{stats.map((s) => {
              const res = s.leads || s.messages;
              const bad = c.maxCpl > 0 && res && s.cpl > c.maxCpl;
              return (
                <tr key={s.id}>
                  <td className="small"><span className="tag">{s.platform === "GOOGLE" ? (s.campaignName === "YouTube" ? "YouTube" : "Google") : s.platform === "TIKTOK" ? "TikTok" : "Meta"}</span> {s.adName}<div className="muted">{s.campaignName}</div></td>
                  <td><span className={`tag ${s.status === "ACTIVE" ? "PUBLISHED" : "PAUSED"}`}>{s.status || "-"}</span></td>
                  <td>{Math.round(s.spend)}</td><td>{s.leads}</td><td>{s.messages}</td>
                  <td style={{ color: bad ? "var(--red)" : undefined }}>{res ? Math.round(s.cpl) : "-"}</td>
                  <td>{s.ctr.toFixed(2)}%</td>
                  <td>{s.sales30}{s.profit30 !== null && s.spend30 > 0 && <div className="small" style={{ color: s.profit30 < 0 ? "var(--red)" : "var(--lime)" }}>{s.profit30 < 0 ? "loss " : "lav "}{Math.abs(Math.round(s.profit30))}</div>}</td>
                  <td style={{ color: c.maxCac > 0 && s.cac > c.maxCac ? "var(--red)" : undefined }}>{s.sales30 ? Math.round(s.cac) : "-"}</td>
                  <td className="small" style={{ maxWidth: 240 }}>
                    <span className="tag" style={{ color: DECISION_COLOR[s.decision] }}>{DECISION_BN[s.decision] || s.decision}</span>
                    <div className="muted">{s.why}</div>
                    {s.lastAction && <div className="muted">{s.lastAction}</div>}
                  </td>
                  <td>
                    {s.decision === "SCALE" && s.status === "ACTIVE" && s.platform === "META" && (
                      <button className="btn" style={{ marginBottom: 4 }} onClick={() => confirm(`"${s.adName}" er ad set budget 20% barabo (Max daily budget ${c.maxDailyBudget} er moddhe). Taka khoroch barbe. Korbo?`) && p.run("sc" + s.id, async () => { const r = await api(`adstats/${s.externalAdId}/scale`, { body: {} }); await load(); p.notify(`Budget ${r.from} -> ${r.to}`); })}>+20%</button>
                    )}
                    {s.status === "ACTIVE" ? (
                      <button className="btn" onClick={() => p.run("pa" + s.id, async () => { await api(`adstats/${s.externalAdId}/status`, { body: { status: "PAUSED" } }); await load(); }, "Pause hoyeche")}>Pause</button>
                    ) : (
                      <button className="btn" onClick={() => confirm("Ad ta ON korle taka khoroch shuru hobe. ON korben?") && p.run("ac" + s.id, async () => { await api(`adstats/${s.externalAdId}/status`, { body: { status: "ACTIVE" } }); await load(); }, "Ad ON hoyeche")}>ON</button>
                    )}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
          {!stats.length && <p className="muted">Data nai. Page e Ad Account ID diye "Performance sync" chapun.</p>}
        </div>
      </div>

      <div className="card">
        <div className="row between">
          <h2>Ads autopilot (Optimizer)</h2>
          <div className={`switch ${c.adsAutopilot ? "on" : ""}`} onClick={() => p.run("adauto", async () => {
            if (!c.adsAutopilot && !confirm("Ads autopilot ON korle app nije kharap ad pause korbe ar valo ad er budget 20% barabe (Max daily budget er moddhe). ON korben?")) return;
            await api("company", { method: "PATCH", body: { adsAutopilot: !c.adsAutopilot } }); await p.loadMe();
          })}><span className="track" /><b>{c.adsAutopilot ? "ON" : "OFF"}</b></div>
        </div>
        <p className="small muted">Proti ghontay check hoy. Kono ad "Min khoroch" er beshi khoroch kore result na dile ba CPL "Max CPL" er beshi hole pause hobe. CPL "Target CPL" er kom ar 3+ result hole ad set budget 20% barbe, kintu "Max daily budget" er upore na. 0 dile oi rule off.</p>
        <div className="grid g4">
          <div><label>Max CPL (pause)</label><input type="number" value={opt.maxCpl} onChange={(e) => setOpt({ ...opt, maxCpl: +e.target.value })} /></div>
          <div><label>Target CPL (scale)</label><input type="number" value={opt.targetCpl} onChange={(e) => setOpt({ ...opt, targetCpl: +e.target.value })} /></div>
          <div><label>Min khoroch bicharer age</label><input type="number" value={opt.minSpendToJudge} onChange={(e) => setOpt({ ...opt, minSpendToJudge: +e.target.value })} /></div>
          <div><label>Max daily budget / ad set</label><input type="number" value={opt.maxDailyBudget} onChange={(e) => setOpt({ ...opt, maxDailyBudget: +e.target.value })} /></div>
        </div>
        <button className="btn" style={{ marginTop: 10 }} onClick={() => p.run("opt", async () => { await api("company", { method: "PATCH", body: opt }); await p.loadMe(); }, "Saved")}>Save rules</button>
      </div>

      <CampaignBuilder {...p} pages={pages} onDone={load} />
      <AudiencePanel {...p} />

      <div className="card">
        <h2>Published post boost</h2>
        <div className="grid g3">
          <div style={{ gridColumn: "span 3" }}><label>Published Facebook post</label>
            <select value={boost.postId} onChange={(e) => setBoost({ ...boost, postId: e.target.value })}>
              <option value="">-- select --</option>{posts.map((x) => <option key={x.id} value={x.id}>{(x.topic || x.caption).slice(0, 90)}</option>)}
            </select></div>
          <div><label>Daily budget</label><input type="number" value={boost.dailyBudget} onChange={(e) => setBoost({ ...boost, dailyBudget: +e.target.value })} /></div>
          <div><label>Koto din</label><input type="number" value={boost.days} onChange={(e) => setBoost({ ...boost, days: +e.target.value })} /></div>
          <div><label>Country</label><input value={boost.countries} onChange={(e) => setBoost({ ...boost, countries: e.target.value })} /></div>
        </div>
        <button className="btn" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("ad", async () => { await api("ads", { body: boost }); await load(); }, "Boost toiri (PAUSED)")}>Boost banao</button>
      </div>

      <div className="card">
        <h2>App theke banano campaign</h2>
        <table>
          <thead><tr><th>Nam</th><th>Objective</th><th>Budget</th><th>Status</th><th>Meta campaign</th><th>Date</th></tr></thead>
          <tbody>{ads.map((a) => (
            <tr key={a.id}>
              <td className="small">{a.name || a.post?.topic || (a.post?.caption || "").slice(0, 50)}{a.error && <div style={{ color: "var(--red)" }}>{a.error}</div>}</td>
              <td><span className="tag">{a.objective}</span></td>
              <td>{a.dailyBudget} x {a.days} din</td>
              <td><span className={`tag ${a.status}`}>{a.status}</span></td>
              <td className="small muted">{a.externalCampaignId || "-"}</td>
              <td className="small muted">{fmt(a.createdAt)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}





// ======================= AUTO CONTENT (AI nije analyze -> create -> schedule) =======================
function AutoContent(p: P & { go: (t: Tab) => void }) {
  const [d, setD] = useState<Any>(null);
  const [s, setS] = useState<Any>(null);
  const [pages, setPages] = useState<Any[]>([]);
  const [count, setCount] = useState(0);
  const load = useCallback(async () => {
    const r = await api("auto");
    setD(r);
    setS((x: Any) => x || { ...r.settings, times: (r.settings.times || []).join(", ") });
    return r;
  }, []);
  useEffect(() => {
    load().catch(() => {});
    api("accounts").then((a) => setPages(a.filter((x: Any) => x.platform === "FACEBOOK"))).catch(() => {});
  }, [load]);
  // batch cholle 4 sec por por progress
  useEffect(() => {
    if (!d?.job?.running) return;
    const t = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [d?.job?.running, load]);

  if (!d || !s) return <p className="muted">Loading...</p>;
  const a = d.analysis;
  const job = d.job;
  const save = (extra: Any = {}) => api("auto", { method: "PATCH", body: { settings: { ...s, times: String(s.times) }, ...extra } });
  const total = Math.min(30, Math.max(1, count || s.perDay * s.daysAhead)); // ekbare shorboccho 30 ta
  const up = (key: "logoFile" | "styleRefFile", f?: File) => {
    if (!f) return;
    const fd = new FormData(); fd.set("file", f);
    p.run(key, async () => { const r = await api("upload", { form: fd }); await api("auto", { method: "PATCH", body: { [key]: r.file } }); await load(); }, "Saved");
  };

  return (
    <>
      <div className="top">
        <h1>Auto Content Agent</h1>
        <div className={`switch ${d.on ? "on" : ""}`} onClick={() => p.run("aon", async () => {
          if (!d.on && !confirm(`Autopilot ON korle shamner 3 diner post kome gele AI nije notun ${Math.min(30, s.perDay * s.daysAhead)} ta post banabe${s.autoApprove ? " ar nije post korbe" : " (Draft e rakhbe)"}. ON korben?`)) return;
          await save({ on: !d.on }); await load();
        })}><span className="track" /><b>Autopilot {d.on ? "ON" : "OFF"}</b></div>
      </div>
      <p className="small muted">AI apnar page analyze kore (kon post e beshi like/comment, kon shomoy valo), research kore idea banay, Gemini diye design + caption kore, best shomoy e bulk schedule kore.</p>

      {/* ---- Settings ---- */}
      <div className="card">
        <h2>1. Settings</h2>
        <div className="grid g3">
          <div><label>Facebook page</label>
            <select value={s.accountId} onChange={(e) => setS({ ...s, accountId: e.target.value })}>
              <option value="">(prothom ta)</option>{pages.map((x) => <option key={x.id} value={x.id}>{x.name}{x.externalId === "TEST" ? " (test)" : ""}</option>)}
            </select></div>
          <div><label>Din e koyta post (1-30)</label><input type="number" min={1} max={30} value={s.perDay || ""} onChange={(e) => setS({ ...s, perDay: Math.min(30, Math.max(0, Math.round(+e.target.value))) })} /></div>
          <div><label>Koto diner post ekbare</label><input type="number" min={1} max={30} value={s.daysAhead} onChange={(e) => setS({ ...s, daysAhead: +e.target.value })} /></div>
          <div><label>Post er shomoy (khali = AI best time)</label><input value={s.times} onChange={(e) => setS({ ...s, times: e.target.value })} placeholder="11:00, 20:00" /></div>
          <div><label>Design style</label><select value={s.style} onChange={(e) => setS({ ...s, style: e.target.value })}>{STYLE_OPTS.filter(([k]) => k !== "custom").map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="row">
            <div style={{ flex: 1 }}><label>Size</label><select value={s.aspect} onChange={(e) => setS({ ...s, aspect: e.target.value })}><option value="1:1">1:1</option><option value="4:5">4:5</option><option value="9:16">9:16</option><option value="16:9">16:9</option></select></div>
            <div style={{ flex: 1 }}><label>Chobir lekha</label><select value={s.textLanguage} onChange={(e) => setS({ ...s, textLanguage: e.target.value })}><option>English</option><option value="Bangla">Bangla</option></select></div>
          </div>
          <div style={{ gridColumn: "span 3" }}><label>Logo r pashe choto lekha (parent company / tagline)</label>
            <input value={s.parentLine || ""} onChange={(e) => setS({ ...s, parentLine: e.target.value })} placeholder="An ImPower Technologies Inc. company" /></div>
          <div style={{ gridColumn: "span 3" }}><label>Ki niye post chai (focus, offer, product) — khali = AI brand info theke thik korbe</label>
            <input value={s.topics} onChange={(e) => setS({ ...s, topics: e.target.value })} placeholder="Pharmacy automation, AI chatbot, POS, business automation; January offer: free demo" /></div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <span className="small">Kothay:</span>
          {["FACEBOOK", "INSTAGRAM"].map((x) => <label key={x} className="check"><input type="checkbox" checked={s.platforms.includes(x)} onChange={() => setS({ ...s, platforms: s.platforms.includes(x) ? s.platforms.filter((y: string) => y !== x) : [...s.platforms, x] })} />{x}</label>)}
        </div>
        <label className="check" style={{ display: "flex", marginTop: 8 }}>
          <input type="checkbox" checked={s.autoApprove} onChange={(e) => setS({ ...s, autoApprove: e.target.checked })} />
          <span><b>Nije post korbe</b> (approve chara). Off thakle post Draft e thakbe, apni niche "Ready post" e dekhe approve korben — prothom dike off rakhun.</span>
        </label>
        <label className="check" style={{ display: "flex", marginTop: 6 }}>
          <input type="checkbox" checked={s.research} onChange={(e) => setS({ ...s, research: e.target.checked })} />
          <span>Web research (trend, competitor) — Groq compound diye, ektu beshi somoy lage</span>
        </label>
        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label>Logo (design e boshbe)</label>
            <div className="row">{d.logoFile ? <img src={`/api/media/${d.logoFile}`} alt="" style={{ height: 40, background: "#222", borderRadius: 4 }} /> : <span className="small muted">nai</span>}
              <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => up("logoFile", e.target.files?.[0])} /></label></div>
          </div>
          <div>
            <label>Reference design (ei style e banabe)</label>
            <div className="row">{d.styleRefFile ? <img src={`/api/media/${d.styleRefFile}`} alt="" style={{ height: 40, borderRadius: 4 }} /> : <span className="small muted">nai</span>}
              <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => up("styleRefFile", e.target.files?.[0])} /></label>
              {d.styleRefFile && <button className="btn" onClick={() => p.run("rr", async () => { await api("auto", { method: "PATCH", body: { styleRefFile: "" } }); await load(); })}>✕</button>}</div>
          </div>
        </div>
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("asave", async () => { await save(); await load(); }, "Settings saved")}>Save settings</button>
      </div>

      {/* ---- Analysis ---- */}
      <div className="card">
        <div className="row between">
          <h2>2. Page analysis & research</h2>
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("anz", async () => { await save(); await api("auto/analyze", { body: {} }); await load(); }, "Analysis ready")}>
            {p.busy === "anz" ? "Analyze korche (30-60 sec)..." : a ? "Abar analyze" : "Page analyze koro"}
          </button>
        </div>
        {!a ? <p className="muted">Ekhono analysis hoy nai. Batch banale nije analyze korbe, ba upore button chapun.</p> : (
          <>
            <p className="small muted">Shesh analysis: {fmt(a.at)}{a.stats ? ` · ${a.stats.posts} ta post dekheche · followers ${a.stats.followers} · gor engagement ${a.stats.avgEngagement}` : ""}</p>
            <p>{a.summary}</p>
            <div className="grid g2">
              <div><h3>Ja kaj kore</h3><ul className="small">{(a.whatWorks || []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
              <div><h3>Ja bad dite hobe</h3><ul className="small">{(a.avoid || []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
              <div><h3>Content pillar</h3><ul className="small">{(a.pillars || []).map((x: Any, i: number) => <li key={i}><b>{x.name}</b> — {x.why}</li>)}</ul></div>
              <div><h3>Trend / research</h3><ul className="small">{(a.trends || []).map((x: string, i: number) => <li key={i}>{x}</li>)}</ul></div>
            </div>
            <p className="small"><b>Best shomoy:</b> {(a.bestTimes || []).join(", ") || "-"} · <b>Audience:</b> {a.audience}</p>
          </>
        )}
      </div>

      {/* ---- Generate ---- */}
      <div className="card">
        <h2>3. Post banao + schedule</h2>
        {job?.running ? (
          <div>
            <p><b>Kaj cholche:</b> {job.step}</p>
            <div style={{ background: "var(--panel2)", borderRadius: 99, height: 10, overflow: "hidden" }}>
              <div style={{ width: `${job.total ? (job.done / job.total) * 100 : 5}%`, background: "var(--lime)", height: "100%" }} />
            </div>
            <p className="small muted">{job.done}/{job.total} · ekta post e 30-60 sec lage. Page bondho korleo kaj cholbe.</p>
          </div>
        ) : (
          <>
            {job?.error && <p style={{ color: "var(--red)" }}>Shesh batch e problem: {job.error}</p>}
            {job && !job.error && job.step === "Shesh" && <p style={{ color: job.made ? "var(--lime)" : "var(--red)" }}>Shesh batch: {job.made} ta post ready{job.fails ? `, ${job.fails} ta fail` : ""}.</p>}
            {job?.lastFail && !job.error && <p className="small" style={{ color: "var(--amber)" }}>Fail er karon: {job.lastFail}</p>}
            {/(429|quota|billing|RESOURCE_EXHAUSTED)/i.test(`${job?.error} ${job?.lastFail}`) && (
              <p className="small" style={{ background: "var(--panel2)", padding: 8, borderRadius: 8 }}>
                Gemini er free limit e chobi banano jay na. <b>aistudio.google.com</b> → API keys / Billing → <b>Set up billing</b> (card) korun, tarpor abar chesta korun.
              </p>
            )}
            <div className="row">
              <label className="small">Koyta post:</label>
              <input type="number" min={1} max={30} style={{ width: 90 }} value={total} onChange={(e) => setCount(Math.min(30, +e.target.value))} />
              <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("gen", async () => {
                if (!confirm(`AI ${total} ta post design + caption kore schedule korbe (${s.autoApprove ? "nije post hobe" : "Draft e thakbe"}). Shuru korben?`)) return;
                await save(); await api("auto/generate", { body: { count: total } }); await load();
              })}>Ekhoni {total} ta post banao</button>
            </div>
            <p className="small muted">Protita Gemini design e kichu khoroch hote pare (Google AI Studio). Prothombar 2-4 ta diye test korun. Ekbare shorboccho 30 ta; abar chaple porer faka shomoy theke boshe.</p>
          </>
        )}
      </div>

      {/* ---- Upcoming: date/time ekhanei bodlano jay ---- */}
      <ScheduleEditor {...p} posts={d.upcoming} reload={load} />
    </>
  );
}

// Ready post er date/time bodlano: ekta ekta kore, ba select kore ekbare
function ScheduleEditor(p: P & { go: (t: Tab) => void; posts: Any[]; reload: () => Promise<unknown> }) {
  const [edits, setEdits] = useState<Record<string, string>>({}); // id -> notun datetime-local
  const [sel, setSel] = useState<string[]>([]);
  const [startAt, setStartAt] = useState("");
  const [gap, setGap] = useState(30);
  const [artNo, setArtNo] = useState(""); // chobi bodlanor progress, jemon 3/20
  const { posts } = p;
  // select kora post gulor shudhu majher chobi notun kore - ekta ekta kore
  const changeArt = (list: Any[]) => {
    const ok = list.filter((u) => u.imageFile && !u.videoFile && u.type !== "CAROUSEL");
    const uniq = ok.filter((u, i) => ok.findIndex((x) => x.imageFile === u.imageFile) === i);
    if (!uniq.length) return p.notify("Chobi wala post select korun", true);
    if (uniq.length > 1 && !confirm(`${uniq.length} ta post er majher chobi bodlaben? Lekha ar schedule ager motoi thakbe.`)) return;
    p.run("schart", async () => {
      let done = 0, fails = 0, why = "";
      try {
        // porpor 3 ta fail korle thame (Cloudflare limit shesh)
        for (let n = 0; n < uniq.length && fails < 3; n++) {
          setArtNo(`${n + 1}/${uniq.length}`);
          try { await api(`posts/${uniq[n].id}/art`, { body: {} }); done++; fails = 0; await p.reload(); }
          catch (e: Any) { fails++; why = e.message; }
        }
      } finally { setArtNo(""); await p.reload(); }
      p.notify(done === uniq.length ? `${done} ta post er chobi bodlalo` : `${done}/${uniq.length} ta chobi bodlalo. ${why}`, done !== uniq.length);
    });
  };
  const resize = (list: Any[], aspect: string) => {
    const ok = list.filter((u) => u.imageFile && !u.videoFile && u.type !== "CAROUSEL");
    // ek-i chobir FB + IG post ekbar bodlalei duitai bodlay
    const uniq = ok.filter((u, i) => ok.findIndex((x) => x.imageFile === u.imageFile) === i);
    if (!uniq.length) return p.notify("Chobi wala post select korun", true);
    p.run("schsize", async () => {
      let done = 0;
      try { for (const u of uniq) { await api(`posts/${u.id}/resize`, { body: { aspect } }); done++; } } finally { await p.reload(); }
      p.notify(`${done} ta post er size ${aspect} hoyeche`);
    });
  };
  const timeOf = (u: Any) => edits[u.id] ?? toLocalInput(u.scheduledAt);
  const changed = posts.filter((u) => edits[u.id] !== undefined && edits[u.id] !== toLocalInput(u.scheduledAt));
  const picked = posts.filter((u) => sel.includes(u.id));
  const toggle = (ids: string[]) => setSel((x) => (ids.every((i) => x.includes(i)) ? x.filter((i) => !ids.includes(i)) : [...new Set([...x, ...ids])]));

  const days: [string, Any[]][] = [];
  for (const u of posts) {
    const day = new Date(u.scheduledAt).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
    if (days[days.length - 1]?.[0] === day) days[days.length - 1][1].push(u); else days.push([day, [u]]);
  }

  // select kora post gula: prothom shomoy theke X minute por por (ek-i chobir FB + IG post ek shathe thake)
  const spread = () => {
    if (!startAt) return p.notify("Prothom post er date/time din", true);
    const next = { ...edits };
    const keys: string[] = [];
    for (const u of picked) {
      const key = `${u.imageFile || u.id}|${u.scheduledAt}`;
      if (!keys.includes(key)) keys.push(key);
      next[u.id] = toLocalInput(new Date(new Date(startAt).getTime() + keys.indexOf(key) * gap * 60_000).toISOString());
    }
    setEdits(next);
    p.notify(`${picked.length} ta post er notun shomoy boshlo — ekhon "Save" chapun`);
  };
  const send = async (items: Any[]) => {
    const r = await api("auto/schedule", { body: { items } });
    setEdits((x) => Object.fromEntries(Object.entries(x).filter(([id]) => !items.some((i) => i.id === id))));
    await p.reload();
    p.notify(`${r.updated} ta post update holo${r.skipped ? `, ${r.skipped} ta bad (age-i publish/delete hoyeche)` : ""}`);
  };
  const item = (u: Any, status?: string) => {
    const t = edits[u.id];
    if (t === "") throw new Error(`"${u.topic}" er date/time khali`);
    return { id: u.id, ...(t && t !== toLocalInput(u.scheduledAt) ? { scheduledAt: new Date(t).toISOString() } : {}), ...(status ? { status } : {}) };
  };
  const setStatus = (list: Any[], status: string) => {
    if (status === "APPROVED" && !confirm(`${list.length} ta post approve korle shomoy hole nije page e post hobe. Approve korben?`)) return;
    p.run("schst", async () => { await send(list.map((u) => item(u, status))); setSel([]); });
  };

  return (
    <div className="card">
      <div className="row between">
        <h2>4. Ready post — date & schedule ({posts.length})</h2>
        <button className="btn" onClick={() => p.go("posts")}>Posts tab e caption edit</button>
      </div>
      {!posts.length ? <p className="muted">Kono post schedule e nai.</p> : (
        <>
          <p className="small muted" style={{ marginTop: -4 }}>Post er niche date/time bodle <b>Save</b> chapun. Onekgula ekbare bodlate select korun. Ek page e duita post er majhe kompokkhe 20 minute gap thake.</p>
          <div className="row" style={{ position: "sticky", top: 0, zIndex: 5, background: "var(--panel)", padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <label className="check"><input type="checkbox" checked={picked.length === posts.length} onChange={() => setSel(picked.length === posts.length ? [] : posts.map((u) => u.id))} />Shob select</label>
            {picked.length > 0 && (
              <>
                <span className="small"><b>{picked.length}</b> ta:</span>
                <input type="datetime-local" aria-label="Prothom post er shomoy" style={{ width: 200 }} value={startAt} onChange={(e) => setStartAt(e.target.value)} />
                <span className="small">theke</span>
                <select aria-label="Koto por por" style={{ width: 170 }} value={gap} onChange={(e) => setGap(+e.target.value)}>
                  {[20, 30, 45, 60, 120, 180, 240, 360, 720, 1440].map((x) => <option key={x} value={x}>{x < 60 ? `${x} minute` : `${x / 60} ghonta`} por por</option>)}
                </select>
                <button className="btn" onClick={spread}>Shomoy boshao</button>
                <button className="btn" disabled={!!p.busy} onClick={() => setStatus(picked, "APPROVED")}>Approve</button>
                <button className="btn" disabled={!!p.busy} onClick={() => setStatus(picked, "DRAFT")}>Draft koro</button>
                <button className="btn primary" disabled={!!p.busy} onClick={() => changeArt(picked)}>{artNo ? `Chobi bodlacche ${artNo}...` : "Majher chobi bodlao"}</button>
                <select aria-label="Post er size" style={{ width: 200 }} value="" disabled={!!p.busy} onChange={(e) => resize(picked, e.target.value)}>
                  <option value="">{p.busy === "schsize" ? "Size bodlacche..." : "Size bodlao..."}</option>
                  {SIZE_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </>
            )}
            {changed.length > 0 && (
              <>
                <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("schsave", () => send(changed.map((u) => item(u))))}>{p.busy === "schsave" ? "Saving..." : `Save (${changed.length} ta change)`}</button>
                <button className="btn" onClick={() => setEdits({})}>Batil</button>
              </>
            )}
          </div>
          {days.map(([day, list]) => (
            <div key={day}>
              <label className="check" style={{ display: "flex", margin: "14px 0 8px" }}>
                <input type="checkbox" checked={list.every((u) => sel.includes(u.id))} onChange={() => toggle(list.map((u) => u.id))} />
                <b>{day}</b><span className="muted">{list.length} ta post</span>
              </label>
              <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                {list.map((u) => {
                  const dirty = changed.includes(u), late = new Date(timeOf(u)).getTime() < Date.now();
                  return (
                    <div key={u.id} style={{ background: "var(--panel2)", borderRadius: 8, padding: 8, border: `1px solid ${dirty ? "var(--lime)" : "transparent"}` }}>
                      <div className="row between small">
                        <label className="check" style={{ margin: 0 }}><input type="checkbox" checked={sel.includes(u.id)} onChange={() => toggle([u.id])} />{u.platform}</label>
                        <span className={`tag ${u.status}`}>{u.status}</span>
                      </div>
                      {u.imageFile ? <img src={`/api/media/${u.imageFile}?v=3`} alt="" loading="lazy" style={{ width: "100%", aspectRatio: "4 / 5", objectFit: "contain", background: "var(--bg)", borderRadius: 6, marginTop: 6 }} /> : <div className="ph" style={{ width: "100%", height: 120, marginTop: 6 }}>Chobi nai</div>}
                      <div className="small" style={{ margin: "6px 0" }}><b>{u.topic}</b></div>
                      <input type="datetime-local" aria-label={`${u.topic} date/time`} value={timeOf(u)} onChange={(e) => setEdits({ ...edits, [u.id]: e.target.value })} />
                      {late && <div className="small" style={{ color: "var(--amber)", marginTop: 4 }}>{u.status === "APPROVED" && !dirty ? "Shomoy hoyeche — ektu por post hobe" : "Shomoy par hoye geche — notun date din"}</div>}
                      <button className="btn" style={{ width: "100%", marginTop: 6 }} disabled={!!p.busy} onClick={() => setStatus([u], u.status === "APPROVED" ? "DRAFT" : "APPROVED")}>{u.status === "APPROVED" ? "Draft koro" : "Approve"}</button>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

// ======================= TEST PAGE (Facebook er moto preview) =======================
function TestPage(p: P & { go: (t: Tab) => void }) {
  const [data, setData] = useState<Any>(null);
  const load = useCallback(() => api("testfeed").then(setData), []);
  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 30000);
    return () => clearInterval(t);
  }, [load]);
  if (!data) return <p className="muted">Loading...</p>;
  if (!data.account) {
    return (
      <>
        <div className="top"><h1>Test Page</h1></div>
        <div className="card">
          <p>Ekhono Test Page nai.</p>
          <button className="btn primary" onClick={() => p.run("test", async () => { await api("accounts/test", { body: {} }); await load(); }, "Test Page ready!")}>Test Page add koro</button>
        </div>
      </>
    );
  }
  const name = data.account.name.replace(" (Test Page)", "");
  const fb = { background: "#fff", color: "#050505", borderRadius: 10, marginBottom: 16, overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,.2)" } as const;
  return (
    <>
      <div className="top">
        <h1>Test Page (preview)</h1>
        <div className="row">
          <button className="btn" onClick={() => load()}>Refresh</button>
          <button className="btn" onClick={() => p.go("studio")}>Post Studio</button>
        </div>
      </div>
      <p className="small muted">Ekhane post gula thik Facebook page er moto dekhay. Asol Facebook e jay na. Schedule kora post somoy hole nije ekhane chole ashbe (30 sec por por refresh hoy).</p>

      {data.upcoming.length > 0 && (
        <div className="card">
          <h2>Schedule e ache ({data.upcoming.length} ta)</h2>
          <table><tbody>{data.upcoming.map((u: Any) => (
            <tr key={u.id}>
              <td style={{ width: 60 }}>{u.imageFile ? <img src={`/api/media/${u.imageFile}?v=3`} alt="" style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6 }} /> : <span className="tag">{u.type}</span>}</td>
              <td className="small">{(u.caption || u.topic).slice(0, 90)}</td>
              <td className="small" style={{ whiteSpace: "nowrap" }}><b>{fmt(u.scheduledAt)}</b></td>
            </tr>
          ))}</tbody></table>
        </div>
      )}

      <div style={{ maxWidth: 560, margin: "0 auto" }}>
        <div style={{ ...fb, padding: 16, display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 56, height: 56, borderRadius: "50%", background: "#0b0d10", display: "grid", placeItems: "center", color: "#b6f23c", fontWeight: 800 }}>{name.slice(0, 2)}</div>
          <div><div style={{ fontWeight: 700, fontSize: 18 }}>{name}</div><div style={{ color: "#65676b", fontSize: 13 }}>Test Page · {data.posts.length} ta post</div></div>
        </div>
        {data.posts.map((post: Any) => (
          <div key={post.id} style={fb}>
            <div style={{ padding: "12px 16px", display: "flex", gap: 10, alignItems: "center" }}>
              <div style={{ width: 40, height: 40, borderRadius: "50%", background: "#0b0d10", display: "grid", placeItems: "center", color: "#b6f23c", fontWeight: 800, fontSize: 13 }}>{name.slice(0, 2)}</div>
              <div><div style={{ fontWeight: 600 }}>{name}</div><div style={{ color: "#65676b", fontSize: 12 }}>{fmt(post.publishedAt)} · 🌐</div></div>
            </div>
            <div style={{ padding: "0 16px 12px", whiteSpace: "pre-wrap", fontSize: 15, lineHeight: 1.4 }}>
              {post.caption}{post.hashtags ? `\n\n${post.hashtags}` : ""}
            </div>
            {post.videoFile ? <video src={`/api/media/${post.videoFile}`} controls style={{ width: "100%", display: "block", background: "#000" }} />
              : post.imageFile ? <img src={`/api/media/${post.imageFile}?v=3`} alt="" style={{ width: "100%", display: "block" }} /> : null}
            <div style={{ display: "flex", justifyContent: "space-around", borderTop: "1px solid #ced0d4", padding: "8px 0", color: "#65676b", fontWeight: 600, fontSize: 14 }}>
              <span>👍 Like</span><span>💬 Comment</span><span>↗ Share</span>
            </div>
          </div>
        ))}
        {!data.posts.length && <p className="muted" style={{ textAlign: "center" }}>Ekhono kono post hoy nai. Post Studio te queue baniye schedule korun, ba Posts tab e "Nijer post" diye "Ekhoni post" chapun.</p>}
      </div>
    </>
  );
}

// ======================= POST STUDIO (Gemini design + bulk) =======================
type QItem = { file: string; type: "image" | "video"; caption: string };
const STYLE_OPTS: [string, string][] = [
  ["editorial", "Haeli-X brand (editorial poster)"], ["dark-tech", "Dark tech"], ["clean", "Clean minimal"], ["bold", "Bold colorful"],
  ["photo", "Photo + text"], ["corporate", "Corporate"], ["festive", "Festive / Bangla culture"], ["custom", "Nijer style likhbo"],
];
const lsGet = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

function PostStudio(p: P & { go: (t: Tab) => void }) {
  const [d, setD] = useState({ idea: "", headline: "", points: "", style: "editorial", customStyle: "", aspect: "4:5", textLanguage: "English", count: 2 });
  const [logo, setLogo] = useState("");
  const [ref, setRef] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [editTxt, setEditTxt] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<QItem[]>([]);
  const [platforms, setPlatforms] = useState<string[]>(["FACEBOOK"]);
  const [startAt, setStartAt] = useState("");
  const [gap, setGap] = useState(2);

  useEffect(() => {
    setLogo(lsGet("hx_logo", ""));
    try { setQueue(JSON.parse(lsGet("hx_queue", "[]"))); } catch { /* ignore */ }
  }, []);
  useEffect(() => { lsSet("hx_queue", JSON.stringify(queue)); }, [queue]);

  const uploadOne = async (f: File) => {
    const fd = new FormData(); fd.set("file", f);
    return (await api("upload", { form: fd })) as { file: string; type: "image" | "video" };
  };
  const addFiles = (files: FileList | null) => {
    if (!files?.length) return;
    const list = Array.from(files);
    p.run("bulkup", async () => {
      const added: QItem[] = [];
      for (const f of list) { const r = await uploadOne(f); added.push({ file: r.file, type: r.type, caption: "" }); }
      setQueue((q) => [...q, ...added]);
    }, `${list.length} ta file queue te`);
  };
  const aiCaption = async (i: number, item: QItem) => {
    if (item.type !== "image") throw new Error("Video er caption nije likhun (AI shudhu chobi dekhe pare)");
    const r = await api("studio/caption", { body: { file: item.file, platform: platforms[0] || "FACEBOOK" } });
    setQueue((q) => q.map((x, j) => (j === i ? { ...x, caption: `${r.caption}\n\n${r.hashtags}`.trim() } : x)));
  };
  const move = (i: number, dir: number) => setQueue((q) => {
    const j = i + dir; if (j < 0 || j >= q.length) return q;
    const c = [...q]; [c[i], c[j]] = [c[j], c[i]]; return c;
  });
  const startDate = startAt ? new Date(startAt) : new Date(Date.now() + 2 * 60_000);
  const timeOf = (i: number) => new Date(startDate.getTime() + i * gap * 3600_000);

  return (
    <>
      <div className="top"><h1>Post Studio</h1><span className="small muted">Gemini diye design → caption → ekbare schedule</span></div>

      {/* ---------- 1. Designer ---------- */}
      <div className="card">
        <h2>1. AI diye post design (Gemini)</h2>
        <div className="grid g2">
          <div style={{ gridColumn: "span 2" }}><label>Post ki niye? (jotota details, totota valo)</label>
            <textarea style={{ minHeight: 70 }} value={d.idea} onChange={(e) => setD({ ...d, idea: e.target.value })}
              placeholder="Pharmacy der jonno AI automation: stock shesh howar age alert, expiry alert, POS billing. Dashboard card e 82% stock health ar alert list dekhabe." /></div>
          <div><label>Headline (khali = AI likhbe)</label><input value={d.headline} onChange={(e) => setD({ ...d, headline: e.target.value })} placeholder="Never Run Out of Stock." /></div>
          <div><label>Choto point (comma)</label><input value={d.points} onChange={(e) => setD({ ...d, points: e.target.value })} placeholder="Smart Inventory, Expiry Alerts, POS Billing" /></div>
          <div><label>Style</label><select value={d.style} onChange={(e) => setD({ ...d, style: e.target.value })}>{STYLE_OPTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          {d.style === "custom" ? <div><label>Nijer style</label><input value={d.customStyle} onChange={(e) => setD({ ...d, customStyle: e.target.value })} placeholder="Pastel color, 3D icons, soft light..." /></div> : <div />}
          <div className="row">
            <div style={{ flex: 1 }}><label>Size</label>
              <select value={d.aspect} onChange={(e) => setD({ ...d, aspect: e.target.value })}>
                <option value="1:1">1:1 square (FB/IG feed)</option><option value="4:5">4:5 portrait (feed e boro)</option><option value="9:16">9:16 Story/Reel</option><option value="16:9">16:9 LinkedIn/cover</option>
              </select></div>
            <div style={{ flex: 1 }}><label>Chobir lekha</label>
              <select value={d.textLanguage} onChange={(e) => setD({ ...d, textLanguage: e.target.value })}><option>English</option><option value="Bangla">Bangla</option></select></div>
            <div style={{ width: 90 }}><label>Koyta</label><input type="number" min={1} max={4} value={d.count} onChange={(e) => setD({ ...d, count: +e.target.value })} /></div>
          </div>
          <div className="row" style={{ alignItems: "flex-end" }}>
            <div>
              <label>Logo (ekbar dile mone rakhbe)</label>
              <div className="row">
                {logo ? <img src={`/api/media/${logo}`} alt="" style={{ height: 40, borderRadius: 4, background: "#222" }} /> : <span className="small muted">nai</span>}
                <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) p.run("logo", async () => { const r = await uploadOne(f); setLogo(r.file); lsSet("hx_logo", r.file); }); }} /></label>
                {logo && <button className="btn" onClick={() => { setLogo(""); lsSet("hx_logo", ""); }}>✕</button>}
              </div>
            </div>
            <div>
              <label>Reference design (ei style e banabe)</label>
              <div className="row">
                {ref ? <img src={`/api/media/${ref}`} alt="" style={{ height: 40, borderRadius: 4 }} /> : <span className="small muted">nai</span>}
                <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) p.run("ref", async () => setRef((await uploadOne(f)).file)); }} /></label>
                {ref && <button className="btn" onClick={() => setRef("")}>✕</button>}
              </div>
            </div>
          </div>
        </div>
        {d.textLanguage === "Bangla" && <p className="small" style={{ color: "var(--amber)" }}>AI chobir moddhe Bangla lekha majhe majhe bhul banan kore. Gurutto purno lekha English e rakhun, Bangla caption e likhun.</p>}
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("design", async () => {
          const r = await api("studio/design", { body: { ...d, logoFile: logo, refFile: ref } });
          setResults((x) => [...r.files, ...x]);
        }, "Design ready!")}>{p.busy === "design" ? "Gemini design korche (30-60 sec)..." : "Design banao"}</button>

        {results.length > 0 && (
          <div className="grid g2" style={{ marginTop: 14 }}>
            {results.map((f) => (
              <div key={f} style={{ background: "var(--panel2)", borderRadius: 10, padding: 10 }}>
                <img src={`/api/media/${f}`} alt="" style={{ width: "100%", borderRadius: 8, display: "block" }} />
                <div className="row" style={{ marginTop: 8 }}>
                  <button className="btn primary" onClick={() => { setQueue((q) => [...q, { file: f, type: "image", caption: "" }]); p.notify("Queue te jog holo (niche)"); }}>Queue te jog</button>
                  <a className="btn" href={`/api/media/${f}`} download>Download</a>
                  <button className="btn danger" onClick={() => setResults((x) => x.filter((y) => y !== f))}>Bad</button>
                </div>
                <div className="row" style={{ marginTop: 6 }}>
                  <input style={{ flex: 1 }} placeholder="Change: headline boro koro / background blue koro..." value={editTxt[f] || ""} onChange={(e) => setEditTxt({ ...editTxt, [f]: e.target.value })} />
                  <button className="btn" disabled={!!p.busy || !editTxt[f]} onClick={() => p.run("ed" + f, async () => {
                    const r = await api("studio/edit", { body: { file: f, instruction: editTxt[f], aspect: d.aspect, logoFile: logo } });
                    setResults((x) => [r.file, ...x]);
                  }, "Notun version upore")}>{p.busy === "ed" + f ? "..." : "Edit"}</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ---------- 2. Queue ---------- */}
      <div className="card">
        <div className="row between">
          <h2>2. Post queue ({queue.length} ta)</h2>
          <div className="row">
            <label className="btn" style={{ margin: 0, color: "var(--text)" }}>{p.busy === "bulkup" ? "Uploading..." : "+ Onek chobi/video ekbare"}
              <input type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} /></label>
            <button className="btn" onClick={() => setQueue((q) => [...q, { file: "", type: "image", caption: "" }])}>+ Shudhu lekha</button>
            <button className="btn" disabled={!!p.busy || !queue.some((x) => x.file && x.type === "image" && !x.caption)} onClick={() => p.run("allcap", async () => {
              for (const [i, it] of queue.entries()) if (it.file && it.type === "image" && !it.caption) await aiCaption(i, it);
            }, "Shob caption ready")}>{p.busy === "allcap" ? "Likhche..." : "Khali gulor AI caption"}</button>
            {queue.length > 0 && <button className="btn danger" onClick={() => confirm("Queue khali korben?") && setQueue([])}>Shob muchun</button>}
          </div>
        </div>
        {!queue.length && <p className="muted">Upore design kore "Queue te jog" din, ba nijer banano chobi ekbare onekgula select korun.</p>}
        {queue.map((it, i) => (
          <div key={i} className="row" style={{ alignItems: "flex-start", borderTop: "1px solid var(--line)", padding: "10px 0" }}>
            <div style={{ width: 28, textAlign: "center" }}>
              <b>{i + 1}</b>
              <div><button className="btn" style={{ padding: "2px 6px" }} onClick={() => move(i, -1)}>↑</button></div>
              <div><button className="btn" style={{ padding: "2px 6px", marginTop: 2 }} onClick={() => move(i, 1)}>↓</button></div>
            </div>
            {it.file ? (it.type === "video"
              ? <video src={`/api/media/${it.file}`} style={{ width: 120, height: 120, borderRadius: 8, background: "#000" }} />
              : <img src={`/api/media/${it.file}`} alt="" style={{ width: 120, height: 120, objectFit: "cover", borderRadius: 8 }} />)
              : <div className="ph" style={{ width: 120, height: 120 }}>Shudhu lekha</div>}
            <div style={{ flex: 1, minWidth: 240 }}>
              <textarea style={{ minHeight: 120 }} value={it.caption} placeholder="Caption (hashtag soho)..." onChange={(e) => setQueue((q) => q.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))} />
              <div className="row between" style={{ marginTop: 4 }}>
                <span className="small muted">Jabe: {fmt(timeOf(i).toISOString())}</span>
                <div className="row">
                  {it.file && it.type === "image" && <button className="btn" disabled={!!p.busy} onClick={() => p.run("cap" + i, () => aiCaption(i, it))}>{p.busy === "cap" + i ? "..." : "AI caption"}</button>}
                  <button className="btn danger" onClick={() => setQueue((q) => q.filter((_, j) => j !== i))}>✕</button>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ---------- 3. Schedule ---------- */}
      <div className="card">
        <h2>3. Ekbare schedule</h2>
        <div className="row">
          <span className="small">Kothay:</span>
          {PLATFORMS.map((x) => <label key={x} className="check"><input type="checkbox" checked={platforms.includes(x)} onChange={() => setPlatforms(platforms.includes(x) ? platforms.filter((y) => y !== x) : [...platforms, x])} />{x}</label>)}
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <div><label>Prothom post (khali = 2 min por)</label><input type="datetime-local" style={{ width: 220 }} value={startAt} onChange={(e) => setStartAt(e.target.value)} /></div>
          <div><label>Koto ghonta por por</label>
            <select style={{ width: 160 }} value={gap} onChange={(e) => setGap(+e.target.value)}>
              {[0.5, 1, 2, 3, 4, 6, 8, 12, 24].map((h) => <option key={h} value={h}>{h < 1 ? "30 minute" : `${h} ghonta`}</option>)}
            </select></div>
        </div>
        {queue.length > 0 && (
          <p className="small muted">
            {queue.length} ta post: prothom ta {fmt(timeOf(0).toISOString())}, shesh ta {fmt(timeOf(queue.length - 1).toISOString())}.
            {platforms.includes("INSTAGRAM") && " Instagram e shudhu chobi/video wala post jabe (VPS lagbe)."}
          </p>
        )}
        <button className="btn primary" disabled={!!p.busy || !queue.length} onClick={() => p.run("bulk", async () => {
          if (queue.some((x) => !x.caption.trim() && !x.file)) throw new Error("Khali post ache - muche din");
          if (!confirm(`${queue.length} ta post ${gap} ghonta por por nije post hobe. Schedule korben?`)) return;
          const r = await api("posts/bulk", { body: { items: queue, platforms, startAt: startDate.toISOString(), gapHours: gap } });
          setQueue([]);
          p.notify(`${r.made} ta post schedule hoyeche! Posts tab e dekhun.`);
        })}>{p.busy === "bulk" ? "Schedule hocche..." : `Shob schedule koro (${queue.length} ta)`}</button>
        <p className="small muted" style={{ marginBottom: 0 }}>Computer e app (npm run dev) chalu thakte hobe. Bondho thakle chalu korar por baki post gula 20 minute por por jabe, ek sathe na.</p>
      </div>
    </>
  );
}

// ======================= CAMPAIGN BUILDER (A to Z) =======================
const PLACEMENTS: [string, string][] = [
  ["FB_FEED", "Facebook Feed"], ["FB_STORY", "Facebook Story"], ["FB_REELS", "Facebook Reels"], ["FB_VIDEO", "Facebook Video feed"],
  ["FB_MARKETPLACE", "Marketplace"], ["IG_FEED", "Instagram Feed"], ["IG_STORY", "Instagram Story"], ["IG_REELS", "Instagram Reels"],
  ["IG_EXPLORE", "Instagram Explore"], ["MESSENGER_STORY", "Messenger Story"],
];
const DAYS = ["Robi", "Shom", "Mongol", "Budh", "Brihoshpoti", "Shukro", "Shoni"];
const EXTRA = [["CITY", "Shohor"], ["DOB", "Jonmo tarikh"], ["GENDER", "Gender"], ["JOB_TITLE", "Pesha"], ["COMPANY_NAME", "Company"]];

function CampaignBuilder(p: P & { pages: Any[]; onDone: () => Promise<unknown> }) {
  const c = p.me.company;
  const [b, setB] = useState<Any>({
    objective: "LEADS", accountId: "", name: "", goal: "", offer: c.offer, audience: c.audience,
    budgetType: "DAILY", budget: 500, days: 7, startAt: "",
    schedule: { enabled: false, from: 18, to: 24, days: [0, 1, 2, 3, 4, 5, 6] },
    countries: "BD", locations: [] as Any[], ageMin: 18, ageMax: 35, gender: "ALL", languages: "",
    includeAudiences: [] as string[], excludeAudiences: [] as string[],
    placementMode: "AUTO", placements: [] as string[],
    format: "IMAGE", useInstagram: false,
    formOpt: { higherIntent: true, extraFields: [] as string[], thankYouButton: c.website ? "WEBSITE" : "NONE", phoneNumber: "" },
  });
  const [draft, setDraft] = useState<Any>(null);
  const [imageFile, setImageFile] = useState("");
  const [videoFile, setVideoFile] = useState("");
  const [cards, setCards] = useState<Any[]>([]);
  const [locQ, setLocQ] = useState("");
  const [locRes, setLocRes] = useState<Any[]>([]);
  const [pin, setPin] = useState({ name: "", lat: "", lng: "", radiusKm: 5 });
  const [auds, setAuds] = useState<Any[]>([]);

  useEffect(() => {
    if (!b.accountId && p.pages.length) setB((x: Any) => ({ ...x, accountId: p.pages.find((a: Any) => a.adAccountId)?.id || p.pages[0].id }));
  }, [p.pages, b.accountId]);
  useEffect(() => { api("ads/audiences").then(setAuds).catch(() => {}); }, []);

  const set = (k: string, v: unknown) => setB({ ...b, [k]: v });
  const toggle = (k: string, v: string) => set(k, b[k].includes(v) ? b[k].filter((x: string) => x !== v) : [...b[k], v]);
  const setV = (i: number, k: string, v: string) => setDraft({ ...draft, variants: draft.variants.map((x: Any, j: number) => (j === i ? { ...x, [k]: v } : x)) });
  const upload = (kind: "image" | "video", f: File | undefined, done: (file: string) => void) => {
    if (!f) return;
    const fd = new FormData(); fd.set("file", f);
    p.run("up" + kind, async () => { const r = await api(`ads/${kind}`, { form: fd }); done(r.file); }, "Upload hoyeche");
  };
  const box = { background: "var(--panel2)", padding: 12, borderRadius: 8, marginTop: 12 } as const;

  return (
    <div className="card">
      <h2>Notun ad campaign — A to Z</h2>

      {/* ---- 1. Objective ---- */}
      <div className="grid g3">
        <div><label>Objective</label>
          <select value={b.objective} onChange={(e) => { set("objective", e.target.value); setDraft(null); }}>
            <option value="LEADS">Leads (Instant Form)</option><option value="MESSAGES">Messages (Messenger)</option><option value="TRAFFIC">Traffic (Website)</option><option value="AWARENESS">Awareness (Reach)</option>
          </select>
          <div className="small muted">{OBJECTIVE_INFO[b.objective]}</div>
        </div>
        <div><label>Facebook page</label>
          <select value={b.accountId} onChange={(e) => set("accountId", e.target.value)}>
            {p.pages.map((a) => <option key={a.id} value={a.id}>{a.name}{a.adAccountId ? "" : " (ad account nai)"}</option>)}
          </select>
        </div>
        <div><label>Campaign name</label><input value={b.name} onChange={(e) => set("name", e.target.value)} placeholder="UK Jan 2027 - Dhaka Leads" /></div>
        <div style={{ gridColumn: "span 3" }}><label>Goal</label><input value={b.goal} onChange={(e) => set("goal", e.target.value)} placeholder="UK te Masters korte chay emon student er phone number" /></div>
        <div><label>Offer</label><input value={b.offer} onChange={(e) => set("offer", e.target.value)} /></div>
        <div style={{ gridColumn: "span 2" }}><label>Audience bornona</label><input value={b.audience} onChange={(e) => set("audience", e.target.value)} /></div>
      </div>

      {/* ---- 2. Taka & somoy ---- */}
      <div style={box}>
        <h3>Taka & somoy</h3>
        <div className="grid g4">
          <div><label>Budget type</label>
            <select value={b.budgetType} onChange={(e) => set("budgetType", e.target.value)}><option value="DAILY">Proti din (Daily)</option><option value="LIFETIME">Mot (Lifetime)</option></select></div>
          <div><label>{b.budgetType === "DAILY" ? "Proti din koto taka" : "Pura campaign e mot taka"}</label><input type="number" value={b.budget} onChange={(e) => set("budget", +e.target.value)} /></div>
          <div><label>Shuru (khali = ekhoni)</label><input type="datetime-local" value={b.startAt} onChange={(e) => set("startAt", e.target.value)} /></div>
          <div><label>Koto din cholbe</label><input type="number" value={b.days} onChange={(e) => set("days", +e.target.value)} /></div>
        </div>
        <p className="small muted" style={{ margin: "6px 0 0" }}>
          Mot khoroch prai: <b>{b.budgetType === "DAILY" ? b.budget * b.days : b.budget}</b> {b.budgetType === "DAILY" ? `(${b.budget} x ${b.days} din)` : ""}
        </p>
        <label className="check" style={{ marginTop: 8 }}>
          <input type="checkbox" checked={b.schedule.enabled} onChange={(e) => setB({ ...b, schedule: { ...b.schedule, enabled: e.target.checked }, budgetType: e.target.checked ? "LIFETIME" : b.budgetType })} />
          Shudhu nirdishto somoy e ad cholbe (Lifetime budget lagbe)
        </label>
        {b.schedule.enabled && (
          <div className="row" style={{ marginTop: 6 }}>
            <span className="small">Somoy</span>
            <select style={{ width: 90 }} value={b.schedule.from} onChange={(e) => setB({ ...b, schedule: { ...b.schedule, from: +e.target.value } })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}:00</option>)}</select>
            <span className="small">theke</span>
            <select style={{ width: 90 }} value={b.schedule.to} onChange={(e) => setB({ ...b, schedule: { ...b.schedule, to: +e.target.value } })}>{Array.from({ length: 24 }, (_, h) => h + 1).map((h) => <option key={h} value={h}>{h === 24 ? "24:00" : `${h}:00`}</option>)}</select>
            {DAYS.map((d, i) => (
              <label key={d} className="check"><input type="checkbox" checked={b.schedule.days.includes(i)}
                onChange={() => setB({ ...b, schedule: { ...b.schedule, days: b.schedule.days.includes(i) ? b.schedule.days.filter((x: number) => x !== i) : [...b.schedule.days, i] } })} />{d}</label>
            ))}
          </div>
        )}
      </div>

      {/* ---- 3. Location ---- */}
      <div style={box}>
        <h3>Location (kothay dekhabe)</h3>
        <div className="row">
          <input style={{ flex: 1, minWidth: 200 }} value={locQ} onChange={(e) => setLocQ(e.target.value)} placeholder="Shohor/elaka/division likhun: Dhaka, Mirpur, Chattogram, Sylhet..." />
          <button className="btn" disabled={!!p.busy || !locQ} onClick={() => p.run("loc", async () => setLocRes(await api(`ads/locations?q=${encodeURIComponent(locQ)}`)))}>{p.busy === "loc" ? "..." : "Khojo"}</button>
        </div>
        {locRes.length > 0 && (
          <div className="row" style={{ marginTop: 6 }}>
            {locRes.map((r) => (
              <button key={r.key} className="btn" onClick={() => { set("locations", [...b.locations.filter((x: Any) => x.key !== r.key), { key: r.key, name: `${r.name}${r.region ? ", " + r.region : ""}`, type: r.type, radiusKm: 0 }]); setLocRes([]); setLocQ(""); }}>
                + {r.name}{r.region ? `, ${r.region}` : ""} <span className="muted small">({r.type})</span>
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ marginTop: 6 }}>
          <span className="small muted">Map pin + radius:</span>
          <input style={{ width: 130 }} placeholder="Nam (Mirpur 12)" value={pin.name} onChange={(e) => setPin({ ...pin, name: e.target.value })} />
          <input style={{ width: 110 }} placeholder="Latitude 23.82" value={pin.lat} onChange={(e) => setPin({ ...pin, lat: e.target.value })} />
          <input style={{ width: 110 }} placeholder="Longitude 90.36" value={pin.lng} onChange={(e) => setPin({ ...pin, lng: e.target.value })} />
          <input style={{ width: 80 }} type="number" value={pin.radiusKm} onChange={(e) => setPin({ ...pin, radiusKm: +e.target.value })} /><span className="small">km</span>
          <button className="btn" disabled={!pin.lat || !pin.lng} onClick={() => { set("locations", [...b.locations, { name: pin.name || `${pin.lat},${pin.lng}`, type: "pin", lat: +pin.lat, lng: +pin.lng, radiusKm: pin.radiusKm }]); setPin({ name: "", lat: "", lng: "", radiusKm: 5 }); }}>+ Pin</button>
        </div>
        <p className="small muted" style={{ margin: "4px 0" }}>Google Maps e jaygay right-click korle latitude, longitude pawa jay.</p>
        {b.locations.length ? (
          <div className="row">
            {b.locations.map((l: Any, i: number) => (
              <span key={i} className="tag" style={{ padding: "4px 8px" }}>
                {l.name}
                {l.type === "city" && (
                  <select style={{ width: 90, marginLeft: 6, padding: 2 }} value={l.radiusKm || 0} onChange={(e) => set("locations", b.locations.map((x: Any, j: number) => (j === i ? { ...x, radiusKm: +e.target.value } : x)))}>
                    <option value={0}>shudhu shohor</option>{[10, 15, 25, 40, 80].map((r) => <option key={r} value={r}>+{r} km</option>)}
                  </select>
                )}
                {l.type === "pin" && <span> ({l.radiusKm} km)</span>}
                <a href="#" style={{ marginLeft: 6 }} onClick={(e) => { e.preventDefault(); set("locations", b.locations.filter((_: Any, j: number) => j !== i)); }}>✕</a>
              </span>
            ))}
          </div>
        ) : (
          <div><label>Kono location na dile shob desh (country code, comma)</label><input style={{ width: 200 }} value={b.countries} onChange={(e) => set("countries", e.target.value)} /></div>
        )}
      </div>

      {/* ---- 4. Manush ---- */}
      <div style={box}>
        <h3>Kader dekhabe</h3>
        <div className="grid g4">
          <div><label>Boyosh min</label><input type="number" value={b.ageMin} onChange={(e) => set("ageMin", +e.target.value)} /></div>
          <div><label>Boyosh max (65 = 65+)</label><input type="number" value={b.ageMax} onChange={(e) => set("ageMax", +e.target.value)} /></div>
          <div><label>Gender</label><select value={b.gender} onChange={(e) => set("gender", e.target.value)}><option value="ALL">Shobai</option><option value="MALE">Chhele</option><option value="FEMALE">Meye</option></select></div>
          <div><label>Bhasha (comma, khali = shob)</label><input value={b.languages} onChange={(e) => set("languages", e.target.value)} placeholder="Bengali, English" /></div>
        </div>
        {auds.length > 0 && (
          <div className="grid g2" style={{ marginTop: 8 }}>
            <div><label>Ei audience ke dekhao (retargeting / lookalike)</label>
              {auds.map((a) => <label key={a.id} className="check" style={{ display: "flex" }}><input type="checkbox" checked={b.includeAudiences.includes(a.id)} onChange={() => toggle("includeAudiences", a.id)} />{a.name} <span className="muted small">({a.size})</span></label>)}
            </div>
            <div><label>Ei audience ke dekhabe na (exclude)</label>
              {auds.map((a) => <label key={a.id} className="check" style={{ display: "flex" }}><input type="checkbox" checked={b.excludeAudiences.includes(a.id)} onChange={() => toggle("excludeAudiences", a.id)} />{a.name}</label>)}
            </div>
          </div>
        )}
        <p className="small muted" style={{ marginBottom: 0 }}>Audience banate nicher "Audience" box use korun (page e message/engage kora manush, app er lead list, lookalike).</p>
      </div>

      {/* ---- 5. Placement ---- */}
      <div style={box}>
        <h3>Kothay dekhabe (Placement)</h3>
        <label className="check"><input type="radio" checked={b.placementMode === "AUTO"} onChange={() => set("placementMode", "AUTO")} />Automatic (Meta best jaygay dekhabe - recommended)</label>
        <label className="check"><input type="radio" checked={b.placementMode === "MANUAL"} onChange={() => set("placementMode", "MANUAL")} />Nije bachai</label>
        {b.placementMode === "MANUAL" && (
          <div style={{ marginTop: 6 }}>{PLACEMENTS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={b.placements.includes(k)} onChange={() => toggle("placements", k)} />{l}</label>)}</div>
        )}
        <label className="check" style={{ display: "flex", marginTop: 8 }}>
          <input type="checkbox" checked={b.useInstagram} onChange={(e) => set("useInstagram", e.target.checked)} />
          Instagram e page er bodole Instagram account er nam/chobi dekhabe (linked IG app e thakte hobe)
        </label>
      </div>

      <button className="btn primary" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("draft", async () => {
        const d = await api("ads/draft", { body: b });
        setDraft(d);
        setCards((d.cards || []).map((x: Any) => ({ ...x, imageFile: "" })));
      }, "AI ad copy ready - check kore edit korun")}>
        {p.busy === "draft" ? "AI likhche..." : "AI ad copy + targeting banao"}
      </button>

      {draft && (
        <>
          {/* ---- 6. Ad copy ---- */}
          <div style={box}>
            <h3>Ad lekha — A/B variant (protita alada ad)</h3>
            {draft.variants.map((v: Any, i: number) => (
              <div key={i} style={{ borderBottom: "1px solid var(--line)", paddingBottom: 8, marginBottom: 8 }}>
                <div className="row between"><b className="small">Variant {i + 1}</b>
                  <button className="btn danger" onClick={() => setDraft({ ...draft, variants: draft.variants.filter((_: Any, j: number) => j !== i) })}>Bad dao</button></div>
                <label>Primary text</label><textarea value={v.primaryText} onChange={(e) => setV(i, "primaryText", e.target.value)} />
                <div className="grid g2">
                  <div><label>Headline</label><input value={v.headline} onChange={(e) => setV(i, "headline", e.target.value)} /></div>
                  <div><label>Description</label><input value={v.description} onChange={(e) => setV(i, "description", e.target.value)} /></div>
                </div>
              </div>
            ))}
            <label>Interests (comma) — Meta te match kora hobe</label>
            <input value={draft.interests.join(", ")} onChange={(e) => setDraft({ ...draft, interests: e.target.value.split(",").map((x) => x.trim()) })} />
          </div>

          {/* ---- 7. Lead form ---- */}
          {b.objective === "LEADS" && (
            <div style={box}>
              <h3>Question form (Nam, Phone, Email auto thakbe)</h3>
              {!c.privacyPolicyUrl && <p className="small" style={{ color: "var(--red)" }}>Settings e Privacy Policy URL din - na hole form banano jabe na.</p>}
              <label>Form headline</label>
              <input value={draft.form.headline} onChange={(e) => setDraft({ ...draft, form: { ...draft.form, headline: e.target.value } })} />
              <label>Nijer prosno (option comma diye; option khali = manush likhe uttor dibe)</label>
              {draft.form.questions.map((q: Any, i: number) => (
                <div className="row" key={i} style={{ marginTop: 6 }}>
                  <input style={{ flex: 2 }} value={q.label} onChange={(e) => setDraft({ ...draft, form: { ...draft.form, questions: draft.form.questions.map((x: Any, j: number) => (j === i ? { ...x, label: e.target.value } : x)) } })} />
                  <input style={{ flex: 3 }} placeholder="UK, Canada, Australia" value={(q.options || []).join(", ")}
                    onChange={(e) => setDraft({ ...draft, form: { ...draft.form, questions: draft.form.questions.map((x: Any, j: number) => (j === i ? { ...x, options: e.target.value.split(",").map((o) => o.trim()).filter(Boolean) } : x)) } })} />
                  <button className="btn danger" onClick={() => setDraft({ ...draft, form: { ...draft.form, questions: draft.form.questions.filter((_: Any, j: number) => j !== i) } })}>✕</button>
                </div>
              ))}
              {draft.form.questions.length < 6 && <button className="btn" style={{ marginTop: 6 }} onClick={() => setDraft({ ...draft, form: { ...draft.form, questions: [...draft.form.questions, { label: "", options: [] }] } })}>+ Prosno</button>}
              <label>Aro built-in field</label>
              <div>{EXTRA.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={b.formOpt.extraFields.includes(k)}
                onChange={() => setB({ ...b, formOpt: { ...b.formOpt, extraFields: b.formOpt.extraFields.includes(k) ? b.formOpt.extraFields.filter((x: string) => x !== k) : [...b.formOpt.extraFields, k] } })} />{l}</label>)}</div>
              <label className="check" style={{ display: "flex", marginTop: 8 }}>
                <input type="checkbox" checked={b.formOpt.higherIntent} onChange={(e) => setB({ ...b, formOpt: { ...b.formOpt, higherIntent: e.target.checked } })} />
                Higher intent form (submit er age review screen - lead kom ashbe kintu quality valo)
              </label>
              <div className="grid g2">
                <div><label>Form er por button</label>
                  <select value={b.formOpt.thankYouButton} onChange={(e) => setB({ ...b, formOpt: { ...b.formOpt, thankYouButton: e.target.value } })}>
                    <option value="WEBSITE">Website dekhun</option><option value="CALL">Ekhoni call korun</option><option value="MESSENGER">Messenger e kotha bolun</option><option value="NONE">Kono button na</option>
                  </select></div>
                {b.formOpt.thankYouButton === "CALL" && <div><label>Call er phone number</label><input value={b.formOpt.phoneNumber} onChange={(e) => setB({ ...b, formOpt: { ...b.formOpt, phoneNumber: e.target.value } })} placeholder="+8801XXXXXXXXX" /></div>}
              </div>
            </div>
          )}

          {/* ---- 8. Creative ---- */}
          <div style={box}>
            <h3>Ad er dhoron (creative)</h3>
            <div className="row">
              {[["IMAGE", "Image"], ["VIDEO", "Video"], ["CAROUSEL", "Carousel (2-10 card)"]].map(([k, l]) => (
                <label key={k} className="check"><input type="radio" checked={b.format === k} onChange={() => set("format", k)} />{l}</label>
              ))}
            </div>

            {b.format !== "CAROUSEL" && (
              <div className="row" style={{ marginTop: 8, alignItems: "flex-start" }}>
                {imageFile ? <img src={`/api/media/${imageFile}`} alt="" style={{ width: 150, height: 150, objectFit: "cover", borderRadius: 8 }} /> : <div className="ph" style={{ width: 150, height: 150 }}>{b.format === "VIDEO" ? "Cover image" : "Image"}</div>}
                {b.format === "VIDEO" && (videoFile ? <video src={`/api/media/${videoFile}`} controls style={{ width: 150, height: 150, borderRadius: 8, background: "#000" }} /> : <div className="ph" style={{ width: 150, height: 150 }}>Video nai</div>)}
                <div>
                  <button className="btn" disabled={!!p.busy} onClick={() => p.run("adimg", async () => { const r = await api("ads/ai-image", { body: { prompt: draft.imagePrompt } }); setImageFile(r.file); }, "Image ready")}>
                    {p.busy === "adimg" ? "Banacche..." : b.format === "VIDEO" ? "AI cover image" : "AI image banao"}
                  </button>
                  <label className="btn" style={{ marginTop: 6, color: "var(--text)" }}>Image upload<input type="file" accept="image/*" hidden onChange={(e) => upload("image", e.target.files?.[0], setImageFile)} /></label>
                  {b.format === "VIDEO" && <label className="btn" style={{ marginTop: 6, color: "var(--text)" }}>{p.busy === "upvideo" ? "Uploading..." : "Video upload"}<input type="file" accept="video/*" hidden onChange={(e) => upload("video", e.target.files?.[0], setVideoFile)} /></label>}
                  <label>AI image idea</label>
                  <input value={draft.imagePrompt} onChange={(e) => setDraft({ ...draft, imagePrompt: e.target.value })} style={{ width: 300 }} />
                </div>
              </div>
            )}

            {b.format === "CAROUSEL" && (
              <div style={{ marginTop: 8 }}>
                {cards.map((cd, i) => (
                  <div key={i} className="row" style={{ marginBottom: 8, alignItems: "flex-start" }}>
                    {cd.imageFile ? <img src={`/api/media/${cd.imageFile}?v=3`} alt="" style={{ width: 90, height: 90, objectFit: "cover", borderRadius: 8 }} /> : <div className="ph" style={{ width: 90, height: 90 }}>Card {i + 1}</div>}
                    <div style={{ flex: 1 }}>
                      <input value={cd.headline} placeholder="Headline" onChange={(e) => setCards(cards.map((x, j) => (j === i ? { ...x, headline: e.target.value } : x)))} />
                      <input style={{ marginTop: 4 }} value={cd.description} placeholder="Description" onChange={(e) => setCards(cards.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                      <div className="row" style={{ marginTop: 4 }}>
                        <button className="btn" disabled={!!p.busy} onClick={() => p.run("card" + i, async () => { const r = await api("ads/ai-image", { body: { prompt: cd.imageIdea || cd.headline } }); setCards((cs) => cs.map((x, j) => (j === i ? { ...x, imageFile: r.file } : x))); })}>{p.busy === "card" + i ? "..." : "AI image"}</button>
                        <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Upload<input type="file" accept="image/*" hidden onChange={(e) => upload("image", e.target.files?.[0], (f) => setCards((cs) => cs.map((x, j) => (j === i ? { ...x, imageFile: f } : x))))} /></label>
                        <button className="btn danger" onClick={() => setCards(cards.filter((_, j) => j !== i))}>✕</button>
                      </div>
                    </div>
                  </div>
                ))}
                {cards.length < 10 && <button className="btn" onClick={() => setCards([...cards, { headline: "", description: "", imageIdea: "", imageFile: "" }])}>+ Card</button>}
              </div>
            )}
          </div>

          <button className="btn primary" style={{ marginTop: 14 }} disabled={!!p.busy} onClick={() => p.run("camp", async () => {
            const body = {
              ...b,
              startAt: b.startAt ? new Date(b.startAt).toISOString() : "",
              scheduleHours: b.schedule,
              languages: b.languages.split(",").map((x: string) => x.trim()).filter(Boolean),
              placements: b.placementMode === "AUTO" ? [] : b.placements,
              interests: draft.interests, variants: draft.variants,
              form: { ...draft.form, ...b.formOpt },
              imageFile, videoFile, cards,
            };
            const r = await api("ads/campaign", { body });
            setDraft(null); setImageFile(""); setVideoFile(""); setCards([]);
            await p.onDone();
            p.notify(`Campaign ready (PAUSED, ${r.ads} ta ad). Ads Manager e check kore ON korun.`);
          })}>{p.busy === "camp" ? "Meta te banacche (video hole 1-3 min)..." : "Campaign banao (PAUSED)"}</button>
        </>
      )}
    </div>
  );
}

// ======================= AUDIENCE =======================
function AudiencePanel(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [f, setF] = useState({ type: "PAGE_MESSAGED", name: "", days: 90, sourceAudienceId: "", ratio: 1, country: "BD" });
  const load = useCallback(() => api("ads/audiences").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const TYPES: [string, string][] = [
    ["PAGE_MESSAGED", "Je page e message korechilo"], ["PAGE_ENGAGED", "Je page e like/comment/share korechilo"],
    ["IG_ENGAGED", "Je Instagram e engage korechilo"], ["IG_MESSAGED", "Je Instagram e DM korechilo"],
    ["LEAD_FORM", "Je lead form puron korechilo"], ["LEADS_LIST", "App er shob lead (phone/email list)"],
    ["LOOKALIKE", "Lookalike (oi rokom notun manush)"],
  ];
  return (
    <div className="card">
      <h2>Audience (retargeting, lead list, lookalike)</h2>
      <p className="small muted">Banano audience campaign e "dekhao" ba "dekhabe na" hisebe use korun. Jemon: je lead already form diyeche take bad dao, je message korechilo kintu lead hoy nai take abar dekhao. Lead list er phone/email hash kore pathano hoy. Prothombar Ads Manager e Custom Audience terms accept korte hote pare.</p>
      <div className="grid g4">
        <div style={{ gridColumn: "span 2" }}><label>Dhoron</label>
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div><label>Nam</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Messaged 90d" /></div>
        {f.type === "LOOKALIKE" ? (
          <>
            <div><label>Source audience</label>
              <select value={f.sourceAudienceId} onChange={(e) => setF({ ...f, sourceAudienceId: e.target.value })}>
                <option value="">-- select --</option>{list.filter((a) => a.subtype !== "LOOKALIKE").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select></div>
            <div><label>Koto % (1 = beshi mil, 10 = beshi manush)</label><input type="number" min={1} max={10} value={f.ratio} onChange={(e) => setF({ ...f, ratio: +e.target.value })} /></div>
            <div><label>Desh</label><input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></div>
          </>
        ) : f.type !== "LEADS_LIST" && (
          <div><label>Last koto din</label><input type="number" value={f.days} onChange={(e) => setF({ ...f, days: +e.target.value })} /></div>
        )}
      </div>
      <button className="btn" style={{ marginTop: 10 }} disabled={!!p.busy} onClick={() => p.run("aud", async () => { await api("ads/audiences", { body: f }); await load(); }, "Audience toiri - Meta te bhorte kichu somoy lagbe")}>
        {p.busy === "aud" ? "Banacche..." : "Audience banao"}
      </button>
      {list.length > 0 && (
        <table style={{ marginTop: 10 }}>
          <thead><tr><th>Nam</th><th>Type</th><th>Size</th><th>Status</th></tr></thead>
          <tbody>{list.map((a) => <tr key={a.id}><td>{a.name}</td><td className="small">{a.subtype}</td><td className="small">{a.size}</td><td className="small muted">{a.status}</td></tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

// ======================= MESSAGES (DM inbox) =======================
function Messages(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Any>(null);
  const [text, setText] = useState("");
  const load = useCallback(() => api(`conversations${filter ? `?filter=${filter}` : ""}`).then(setList), [filter]);
  const openConv = useCallback(async (id: string) => { const c = await api(`conversations/${id}`); setOpen(c); setText(c.draft || ""); }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  useEffect(() => {
    const t = setInterval(() => { load().catch(() => {}); if (open) openConv(open.id).catch(() => {}); }, 20000);
    return () => clearInterval(t);
  }, [load, open, openConv]);

  return (
    <>
      <div className="top">
        <h1>Inbox — Messenger & Instagram</h1>
        <div className="row">
          <select value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 150 }}>
            <option value="">Shob</option><option value="unread">Unread</option><option value="human">Manush lagbe</option>
          </select>
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("dmsync", async () => { const r = await api("conversations/sync", { body: {} }); await load(); p.notify(`Sync hoyeche${r.errors?.length ? " (kichu error: " + r.errors[0] + ")" : ""}`); })}>
            {p.busy === "dmsync" ? "Ana hocche..." : "Ekhoni sync"}
          </button>
          <Autopilot {...p} />
        </div>
      </div>
      <p className="small muted">Autopilot ON: AI FAQ dekhe nije reply dey. Jekhane jane na ba complaint, sekhane "Manush lagbe" mark kore draft rakhe. Apni Meta Business Suite theke reply dile oi conversation e AI nije theme jay. Messenger niyom: user er shesh message er 24 ghontar moddhe reply korte hoy.</p>
      <div className="grid" style={{ gridTemplateColumns: "minmax(240px, 320px) 1fr" }}>
        <div className="card" style={{ padding: 0, maxHeight: "70vh", overflowY: "auto" }}>
          {list.map((c) => (
            <div key={c.id} onClick={() => openConv(c.id)} style={{ padding: 12, borderBottom: "1px solid var(--line)", cursor: "pointer", background: open?.id === c.id ? "var(--panel2)" : undefined }}>
              <div className="row between">
                <b style={{ fontWeight: c.unread ? 800 : 500 }}>{c.participantName}</b>
                <span className="tag">{c.platform === "FACEBOOK" ? "Messenger" : "IG"}</span>
              </div>
              <div className="small muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.messages?.[0]?.fromPage ? "Apni: " : ""}{c.messages?.[0]?.text}</div>
              <div className="row" style={{ marginTop: 4 }}>
                {c.needsHuman && <span className="tag WARM">Manush lagbe</span>}
                {c.leadId && <span className="tag HOT">Lead</span>}
                {c.aiPaused && <span className="tag">AI off</span>}
                <span className="small muted">{fmt(c.lastMessageAt)}</span>
              </div>
            </div>
          ))}
          {!list.length && <p className="muted" style={{ padding: 12 }}>Kono conversation nai. "Ekhoni sync" chapun.</p>}
        </div>
        <div className="card">
          {!open ? <p className="muted">Bam dik theke ekta conversation khulun.</p> : (
            <>
              <div className="row between">
                <div><h2 style={{ marginBottom: 0 }}>{open.participantName}</h2><span className="small muted">{open.summary}</span></div>
                <div className="row">
                  <button className="btn" onClick={() => p.run("ai-off", async () => { await api(`conversations/${open.id}`, { method: "PATCH", body: { aiPaused: !open.aiPaused } }); await openConv(open.id); await load(); })}>{open.aiPaused ? "AI chalu koro" : "AI bondho koro"}</button>
                  {open.needsHuman && <button className="btn" onClick={() => p.run("done", async () => { await api(`conversations/${open.id}`, { method: "PATCH", body: { needsHuman: false } }); await openConv(open.id); await load(); })}>Handled</button>}
                </div>
              </div>
              {open.lead && <p className="small" style={{ background: "var(--panel2)", padding: 8, borderRadius: 8 }}>Lead: <b>{open.lead.name}</b> · {open.lead.contact || "contact nai"} · <span className={`tag ${open.lead.temperature}`}>{open.lead.score} {open.lead.temperature}</span> · {open.lead.nextAction}</p>}
              <div style={{ maxHeight: "45vh", overflowY: "auto", margin: "12px 0", display: "flex", flexDirection: "column", gap: 6 }}>
                {open.messages.map((m: Any) => (
                  <div key={m.id} style={{ alignSelf: m.fromPage ? "flex-end" : "flex-start", maxWidth: "75%", background: m.fromPage ? "var(--lime)" : "var(--panel2)", color: m.fromPage ? "#0b0d10" : undefined, padding: "8px 12px", borderRadius: 12 }}>
                    <div className="pre">{m.text}</div>
                    <div className="small" style={{ opacity: 0.6 }}>{fmt(m.createdAt)}{m.status === "FAILED" ? " · FAILED" : ""}</div>
                  </div>
                ))}
              </div>
              <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply likhun ba AI draft nin..." style={{ minHeight: 70 }} />
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("dm", async () => { await api(`conversations/${open.id}/send`, { body: { text } }); setText(""); await openConv(open.id); await load(); }, "Pathano hoyeche")}>Send</button>
                <button className="btn" disabled={!!p.busy} onClick={() => p.run("dmai", async () => { const r = await api(`conversations/${open.id}/ai`, { body: {} }); if (r.draft) setText(r.draft); await openConv(open.id); })}>{p.busy === "dmai" ? "..." : "AI draft"}</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ======================= INBOX =======================
function Inbox(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const load = useCallback(() => api("comments").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <div className="top">
        <h1>Comments (Community agent)</h1>
        <div className="row">
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("sync", async () => { const r = await api("comments/sync", { body: {} }); await load(); p.notify(`${r.found} ta notun comment`); })}>
            {p.busy === "sync" ? "Checking..." : "Ekhoni check koro"}
          </button>
          <Autopilot {...p} />
        </div>
      </div>
      <p className="small muted">Facebook ar Instagram er last 14 diner post er comment 15 minute por por nije check hoy. Autopilot ON thakle reply nije chole jay.</p>
      {list.map((c) => (
        <div className="card" key={c.id}>
          <div className="row between">
            <div className="row">
              <b>{c.authorName}</b><span className="tag">{c.platform}</span><span className="tag">{c.intent}</span>
              {c.isLead && <span className="tag HOT">LEAD</span>}
              <span className={`tag ${c.replyStatus}`}>{c.replyStatus}</span>
            </div>
            <span className="small muted">{fmt(c.createdAt)} · {c.post?.topic}</span>
          </div>
          <p>{c.message}</p>
          {c.replyStatus === "SENT" ? (
            <p className="small"><span className="muted">Reply:</span> {c.reply}</p>
          ) : (
            <div className="row">
              <input style={{ flex: 1 }} value={drafts[c.id] ?? c.reply} onChange={(e) => setDrafts({ ...drafts, [c.id]: e.target.value })} placeholder="Reply..." />
              <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("s" + c.id, async () => { await api(`comments/${c.id}/send`, { body: { reply: drafts[c.id] ?? c.reply } }); await load(); }, "Reply gese")}>Send</button>
              {c.replyStatus !== "SKIPPED" && <button className="btn" onClick={() => p.run("k" + c.id, async () => { await api(`comments/${c.id}/skip`, { body: {} }); await load(); })}>Skip</button>}
            </div>
          )}
        </div>
      ))}
      {!list.length && <p className="muted">Ekhono comment nai.</p>}
    </>
  );
}

// ======================= LEADS =======================
// ======================= REPORTS =======================
function Reports(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const load = useCallback(() => api("reports").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <div className="top">
        <h1>Reports (Analyst)</h1>
        <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("rep", async () => { await api("reports", { body: {} }); await load(); }, "Report ready")}>
          {p.busy === "rep" ? "Analyst kaj korche..." : "Notun report banao"}
        </button>
      </div>
      {list.map((r) => (
        <div className="card" key={r.id}><div className="small muted">{fmt(r.createdAt)}</div><div className="pre">{r.content}</div></div>
      ))}
      {!list.length && <p className="muted">Ekhono report nai.</p>}
    </>
  );
}

// ======================= ACCOUNTS =======================
function Accounts(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [meta, setMeta] = useState({ userToken: "", adAccountId: "" });
  const [f, setF] = useState({ platform: "LINKEDIN", name: "", externalId: "", accessToken: "", adAccountId: "" });
  const [checks, setChecks] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [edit, setEdit] = useState<{ id: string; name: string; accessToken: string } | null>(null);
  const load = useCallback(async () => {
    const l: Any[] = await api("accounts");
    setList(l);
    // protita token diye post kora jabe kina
    await Promise.all(l.map((a) => api(`accounts/${a.id}/check`).then((r) => setChecks((x) => ({ ...x, [a.id]: r }))).catch(() => {})));
  }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <div className="top"><h1>Social Accounts</h1></div>
      <div className="card" style={{ borderColor: "#1877f2" }}>
        <h2>Facebook + Instagram connect (ek click)</h2>
        {p.me.metaLogin ? (
          <>
            <p className="small muted">Button chepe Facebook e login korun, page (ar Instagram) select kore Allow din. Token nije long-lived hobe — bar bar connect korte hobe na. Abar chaple notun page add hoy, purono gula update hoy.</p>
            <a className="btn" href="/api/meta/connect" style={{ background: "#1877f2", borderColor: "#1877f2", color: "#fff", fontWeight: 700, display: "inline-block", textDecoration: "none", padding: "10px 18px" }}>
              f &nbsp;Connect with Facebook
            </a>
          </>
        ) : (
          <p className="small muted">Ei button chalu korte <code>.env</code> e <code>META_APP_ID</code> ar <code>META_APP_SECRET</code> din (Meta App → App settings → Basic), tarpor server restart korun. README te step ache. Totokkhon nicher token box use korun.</p>
        )}
      </div>
      {!list.some((a) => a.externalId === "TEST") && (
        <div className="card">
          <h2>Facebook chara test korun</h2>
          <p className="small muted">Token na thakle "Test Page" add korun. Shob kaj (design, caption, ekbare schedule, 2 ghonta por por auto post) asol moto cholbe, kintu post Facebook e na giye app er <b>Test Page (preview)</b> tab e dekhabe. Asol page connect korar por Test Page remove kore din.</p>
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("test", async () => { await api("accounts/test", { body: {} }); await load(); }, "Test Page ready! Ekhon Post Studio ba Posts theke post din")}>Test Page add koro</button>
        </div>
      )}
      <div className="card">
        <h2>Ba: token paste kore (developer der jonno)</h2>
        <p className="small muted">Graph API Explorer theke user token nin (pages_manage_posts, pages_read_engagement, pages_manage_engagement, pages_show_list, pages_messaging, instagram_basic, instagram_content_publish, instagram_manage_comments, instagram_manage_messages, leads_retrieval, ads_management, ads_read). README te step ache.</p>
        <div className="row">
          <input style={{ flex: 1, minWidth: 260 }} placeholder="Meta user access token" value={meta.userToken} onChange={(e) => setMeta({ ...meta, userToken: e.target.value })} />
          <input style={{ width: 200 }} placeholder="Ad account ID (optional)" value={meta.adAccountId} onChange={(e) => setMeta({ ...meta, adAccountId: e.target.value })} />
          <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("meta", async () => { const r = await api("accounts/meta-import", { body: meta }); setMeta({ userToken: "", adAccountId: "" }); await load(); p.notify(`${r.pages} ta page pawa gese, ${r.imported} ta notun, ${r.updated} ta update`); })}>
            {p.busy === "meta" ? "Import..." : "Import"}
          </button>
        </div>
      </div>
      <div className="card">
        <h2>Manual add (LinkedIn ba onno)</h2>
        <div className="grid g3">
          <div><label>Platform</label><select value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}>{PLATFORMS.map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label>Nam</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label>{f.platform === "LINKEDIN" ? "Author URN (urn:li:organization:123)" : "Page / IG user ID"}</label><input value={f.externalId} onChange={(e) => setF({ ...f, externalId: e.target.value })} /></div>
          <div style={{ gridColumn: "span 2" }}><label>Access token</label><input value={f.accessToken} onChange={(e) => setF({ ...f, accessToken: e.target.value })} /></div>
          <div><label>Ad account ID (FB only)</label><input value={f.adAccountId} onChange={(e) => setF({ ...f, adAccountId: e.target.value })} /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!!p.busy} onClick={() => p.run("acc", async () => { await api("accounts", { body: f }); setF({ ...f, name: "", externalId: "", accessToken: "", adAccountId: "" }); await load(); }, "Connect hoyeche")}>Add</button>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Platform</th><th>Nam</th><th>ID</th><th>Ad account</th><th></th></tr></thead>
          <tbody>{list.map((a) => (
            <Fragment key={a.id}><tr>
              <td><span className="tag">{a.platform}</span></td>
              <td>{a.name}
                {checks[a.id]?.message && <div className="small" style={{ color: checks[a.id].ok ? "var(--lime)" : "var(--red)", maxWidth: 260 }}>{checks[a.id].ok ? "✓" : "⚠"} {checks[a.id].message}</div>}
              </td><td className="small muted">{a.externalId}</td>
              <td>
                {a.platform === "FACEBOOK" ? (
                  <input defaultValue={a.adAccountId} placeholder="act_ chara number" style={{ width: 170 }}
                    onBlur={(e) => e.target.value !== a.adAccountId && p.run("ad" + a.id, async () => { await api(`accounts/${a.id}`, { method: "PATCH", body: { adAccountId: e.target.value } }); await load(); }, "Saved")} />
                ) : "-"}
              </td>
              <td className="row">
                {a.externalId !== "TEST" && (
                  <button className={`btn ${checks[a.id] && !checks[a.id].ok ? "primary" : ""}`} onClick={() => setEdit(edit?.id === a.id ? null : { id: a.id, name: a.name, accessToken: "" })}>{edit?.id === a.id ? "Bondho koro" : "Update"}</button>
                )}
                {a.platform !== "LINKEDIN" && a.externalId !== "TEST" && (
                  <button className="btn" disabled={!!p.busy} onClick={() => p.run("wh" + a.id, async () => { await api(`accounts/${a.id}/webhook`, { body: {} }); await load(); }, "Webhook ON - lead ar message real-time ashbe")}>
                    {a.webhookOn ? "Webhook ✓" : "Webhook ON"}
                  </button>
                )}
                <button className="btn danger" onClick={() => confirm("Remove?") && p.run("rm", async () => { await api(`accounts/${a.id}`, { method: "DELETE" }); await load(); })}>Remove</button>
              </td>
            </tr>
            {edit?.id === a.id && (
              <tr><td colSpan={5}>
                <div className="row" style={{ alignItems: "flex-end" }}>
                  <div style={{ width: 200 }}><label htmlFor="acc-name">Nam</label><input id="acc-name" value={edit!.name} onChange={(e) => setEdit({ ...edit!, name: e.target.value })} /></div>
                  <div style={{ flex: 1, minWidth: 260 }}><label htmlFor="acc-token">Notun access token (khali rakhle ager tai thakbe)</label>
                    <input id="acc-token" type="password" autoComplete="off" value={edit!.accessToken} onChange={(e) => setEdit({ ...edit!, accessToken: e.target.value })} placeholder="User ba Page token - duitai cholbe" /></div>
                  <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("accup", async () => {
                    await api(`accounts/${a.id}`, { method: "PATCH", body: { name: edit!.name, accessToken: edit!.accessToken } });
                    setEdit(null); await load();
                  }, "Update hoyeche")}>{p.busy === "accup" ? "Check korche..." : "Save"}</button>
                </div>
                {a.platform !== "LINKEDIN" && <p className="small muted" style={{ margin: "6px 0 0" }}>User token dile app nije Page token ber kore boshabe. Apnar post, schedule ar inbox thik thakbe.</p>}
              </td></tr>
            )}</Fragment>
          ))}</tbody>
        </table>
        {!list.length && <p className="muted">Kono account connect kora nai.</p>}
      </div>
    </>
  );
}

// ======================= SETTINGS =======================
function Settings(p: P) {
  const c = p.me.company;
  const [f, setF] = useState({
    name: c.name, industry: c.industry, website: c.website, offer: c.offer, audience: c.audience, brandVoice: c.brandVoice, language: c.language,
    faq: c.faq, brandColors: c.brandColors, visualStyle: c.visualStyle, privacyPolicyUrl: c.privacyPolicyUrl,
  });
  const [crm, setCrm] = useState({ crmWebhookUrl: c.crmWebhookUrl, crmWebhookSecret: c.crmWebhookSecret });
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const snippet = `<form id="hx-lead">
  <input name="name" placeholder="Nam" required>
  <input name="phone" placeholder="Phone" required>
  <input name="email" placeholder="Email">
  <textarea name="message" placeholder="Ki jante chan?"></textarea>
  <button>Submit</button>
</form>
<script>
document.getElementById("hx-lead").onsubmit = async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  // kon ad/post theke elo (UTM) + page link
  new URLSearchParams(location.search).forEach((v, k) => { if (k.startsWith("utm_") || k === "ref") data[k] = v; });
  data.page_url = location.href;
  const r = await fetch("${origin}/api/public/lead/${c.publicKey}", {
    method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(data)
  });
  alert(r.ok ? "Dhonnobad! Amra jogajog korbo." : "Problem hoyeche, abar chesta korun");
  if (r.ok) e.target.reset();
};
</script>`;
  const [team, setTeam] = useState<Any[]>([]);
  const [m, setM] = useState({ name: "", email: "", password: "" });
  const loadTeam = useCallback(() => api("team").then(setTeam), []);
  useEffect(() => { loadTeam().catch(() => {}); }, [loadTeam]);
  const owner = p.me.user.role === "OWNER";
  return (
    <>
      <div className="top"><h1>Settings</h1><Autopilot {...p} /></div>
      <div className="card">
        <h2>AI connection</h2>
        <p className="small">Lekha (caption, plan, reply): <b style={{ color: p.me.ai?.text ? "var(--lime)" : "var(--red)" }}>{p.me.ai?.text || "nai — .env e GROQ_API_KEY din"}</b>
          {" · "}Chobi (Gemini design): <b style={{ color: p.me.ai?.image ? "var(--lime)" : "var(--red)" }}>{p.me.ai?.image || "nai — .env e GEMINI_API_KEY din"}</b></p>
        <VideoKey p={p} id="stork" />
        <div style={{ height: 14 }} />
        <VideoKey p={p} id="wavespeed" />
      </div>
      <div className="card">
        <h2>Brand profile (shob agent eta pore kaj kore)</h2>
        <div className="grid g2">
          <div><label>Company name</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label>Industry</label><input value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })} /></div>
          <div><label>Website</label><input value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></div>
          <div><label>Content language</label>
            <select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value })}><option>Bangla</option><option>English</option><option>Banglish</option></select>
          </div>
        </div>
        <label>Main offer / service</label><textarea value={f.offer} onChange={(e) => setF({ ...f, offer: e.target.value })} />
        <label>Target audience</label><textarea value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })} />
        <label>Brand voice</label><input value={f.brandVoice} onChange={(e) => setF({ ...f, brandVoice: e.target.value })} />
        <label>FAQ / knowledge (inbox ar comment reply AI shudhu eta theke dam, process, thikana bolbe)</label>
        <textarea style={{ minHeight: 160 }} value={f.faq} onChange={(e) => setF({ ...f, faq: e.target.value })} placeholder={"Counselling fee: free\nOffice: ...\nPhone: ...\nUK Masters process: ...\nIELTS lagbe: 6.0+ ..."} />
        <div className="grid g2">
          <div><label>Brand colors (creative e use hobe)</label><input value={f.brandColors} onChange={(e) => setF({ ...f, brandColors: e.target.value })} placeholder="#0B3D91, #FFC107" /></div>
          <div><label>Privacy Policy URL (Lead form er jonno lagbe)</label><input value={f.privacyPolicyUrl} onChange={(e) => setF({ ...f, privacyPolicyUrl: e.target.value })} placeholder="https://.../privacy" /></div>
        </div>
        <label>Visual style (AI image kemon hobe)</label><input value={f.visualStyle} onChange={(e) => setF({ ...f, visualStyle: e.target.value })} />
        <button className="btn primary" style={{ marginTop: 12 }} disabled={!owner || !!p.busy} onClick={() => p.run("set", async () => { await api("company", { method: "PATCH", body: f }); await p.loadMe(); }, "Saved")}>Save</button>
      </div>

      <div className="card">
        <h2>CRM / Google Sheet e lead pathano</h2>
        <p className="small muted">Notun lead ashlei ei URL e JSON POST hobe (crm.nexted.app er API ba Google Sheet er Apps Script URL). Secret dile header <code>X-HX-Signature</code> e HMAC-SHA256 jabe. Google Sheet er script README te ache.</p>
        <div className="grid g2">
          <div><label>Webhook URL</label><input value={crm.crmWebhookUrl} onChange={(e) => setCrm({ ...crm, crmWebhookUrl: e.target.value })} placeholder="https://script.google.com/macros/s/.../exec" /></div>
          <div><label>Secret (optional)</label><input value={crm.crmWebhookSecret} onChange={(e) => setCrm({ ...crm, crmWebhookSecret: e.target.value })} /></div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={!owner || !!p.busy} onClick={() => p.run("crm", async () => { await api("company", { method: "PATCH", body: crm }); await p.loadMe(); }, "Saved")}>Save</button>
          <button className="btn" disabled={!crm.crmWebhookUrl || !!p.busy} onClick={() => p.run("crmt", async () => { await api("company", { method: "PATCH", body: crm }); await api("crm/test", { body: {} }); await p.loadMe(); }, "Test lead CRM e gese!")}>Test lead pathao</button>
        </div>
      </div>

      <div className="card">
        <h2>Website lead form</h2>
        <p className="small muted">Ei code company website e boshale form theke lead sorasori ei app e ashbe (AI score + CRM). App ta public URL e (VPS) thakte hobe.</p>
        <textarea readOnly value={snippet} style={{ minHeight: 220, fontFamily: "monospace", fontSize: 12 }} />
        <button className="btn" onClick={() => { navigator.clipboard.writeText(snippet); p.notify("Copy hoyeche"); }}>Copy</button>
      </div>

      <MessagingSettings {...p} />
      <MoreSettings {...p} />

      <div className="card">
        <h2>Meta webhook (real-time)</h2>
        <p className="small">Callback URL: <code>{origin}/api/webhooks/meta</code></p>
        <p className="small muted">Verify token = .env er META_VERIFY_TOKEN. Meta App e Webhooks product → Page (leadgen, messages, feed) ar Instagram (messages) subscribe korun, tarpor Social Accounts e protita page e "Webhook ON" chapun. Webhook chara o app 3 minute por por nije check kore.</p>
      </div>
      <div className="card">
        <h2>Team</h2>
        <table><tbody>{team.map((t) => <tr key={t.id}><td>{t.name}</td><td className="muted">{t.email}</td><td><span className="tag">{t.role}</span></td></tr>)}</tbody></table>
        {owner && (
          <div className="row" style={{ marginTop: 12 }}>
            <input style={{ width: 160 }} placeholder="Nam" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
            <input style={{ width: 200 }} placeholder="Email" value={m.email} onChange={(e) => setM({ ...m, email: e.target.value })} />
            <input style={{ width: 160 }} type="password" placeholder="Password (8+)" value={m.password} onChange={(e) => setM({ ...m, password: e.target.value })} />
            <button className="btn" onClick={() => p.run("team", async () => { await api("team", { body: m }); setM({ name: "", email: "", password: "" }); await loadTeam(); }, "Member add hoyeche")}>Add member</button>
          </div>
        )}
      </div>
    </>
  );
}
