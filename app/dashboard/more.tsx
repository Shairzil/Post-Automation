"use client";
// Google/TikTok Ads, SEO + Google Business, Email, Influencer, Competitor, Payments & Shop, Settings (Email/Payment/AI call)
import { useCallback, useEffect, useState } from "react";
import type { P } from "./growth";

type Any = any;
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
const n0 = (n: number) => Math.round(n || 0).toLocaleString("en-US");
const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "-");
const origin = () => (typeof window !== "undefined" ? window.location.origin : "");
const parse = (s: string, d: Any = {}) => { try { return JSON.parse(s); } catch { return d; } };
const Need = ({ children }: { children: React.ReactNode }) => <p className="small" style={{ color: "var(--amber)" }}>{children}</p>;

// ======================================================================
// GOOGLE ADS / YOUTUBE / TIKTOK
// ======================================================================
export function AdsChannels(p: P) {
  const c = p.me.company;
  const f0 = c.features || {};
  const [ids, setIds] = useState<string[]>([]);
  const [g, setG] = useState({ gadsCustomerId: c.gadsCustomerId || "", gadsLoginId: c.gadsLoginId || "" });
  const [t, setT] = useState({ tiktokToken: c.tiktokToken || "", tiktokAdvertiserId: c.tiktokAdvertiserId || "" });
  const [s, setS] = useState({ name: "", offer: c.offer || "", url: "", dailyBudget: 500, maxCpc: "", geo: "2050" });
  const [draft, setDraft] = useState<Any>(null);
  const owner = p.me.user.role === "OWNER";
  const lines = (a: string[]) => a.join("\n");
  const unlines = (x: string) => x.split("\n").map((v) => v.trim()).filter(Boolean);

  return (
    <>
      <div className="top"><h1>Google, YouTube & TikTok Ads</h1></div>
      <p className="small muted">Ekhane connect korle shob platform er khoroch, lead ar shiddhanto Ads Manager er table e ek sathe dekhabe, ar Profit & Numbers e mot khoroch e jog hobe. Notun campaign shob shomoy PAUSED e toiri hoy.</p>

      <div className="card">
        <div className="row between">
          <h2>Google (Ads + YouTube + Business Profile)</h2>
          {c.googleConnected
            ? <span className="tag PUBLISHED">Connected {c.googleEmail}</span>
            : <span className="tag">Connect kora nai</span>}
        </div>
        {!f0.googleApp && <Need>.env e GOOGLE_CLIENT_ID ar GOOGLE_CLIENT_SECRET din (README → Google). Tarpor server restart.</Need>}
        {!f0.googleAdsToken && <Need>Google Ads er jonno .env e GOOGLE_ADS_DEV_TOKEN lagbe (Google Ads → Tools → API Center). Notun token "Test" access e thake - live account e chalate Basic access er apply korte hobe.</Need>}
        <div className="row">
          <a className={`btn ${c.googleConnected ? "" : "primary"}`} href="/api/google/connect">{c.googleConnected ? "Abar connect" : "Connect Google"}</a>
          {c.googleConnected && <button className="btn danger" onClick={() => confirm("Google disconnect korben?") && p.run("gdis", async () => { await api("google/disconnect", { body: {} }); await p.loadMe(); })}>Disconnect</button>}
          {c.googleConnected && f0.googleAdsToken && <button className="btn" disabled={!!p.busy} onClick={() => p.run("gacc", async () => setIds(await api("google/ads-accounts")))}>Ad account khujun</button>}
        </div>
        <div className="grid g2" style={{ marginTop: 8 }}>
          <div><label>Google Ads customer ID</label>
            {ids.length ? (
              <select value={g.gadsCustomerId} onChange={(e) => setG({ ...g, gadsCustomerId: e.target.value })}><option value="">-- select --</option>{ids.map((x) => <option key={x}>{x}</option>)}</select>
            ) : <input value={g.gadsCustomerId} onChange={(e) => setG({ ...g, gadsCustomerId: e.target.value })} placeholder="123-456-7890" />}
          </div>
          <div><label>Manager (MCC) ID - thakle</label><input value={g.gadsLoginId} onChange={(e) => setG({ ...g, gadsLoginId: e.target.value })} /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!owner || !!p.busy} onClick={() => p.run("gsave", async () => { await api("company", { method: "PATCH", body: g }); await p.loadMe(); }, "Saved")}>Save</button>
        <p className="small muted">YouTube ad (Video campaign) Google Ads e banan - app oigulor khoroch/fol "YouTube" nam e dekhabe ar ON/OFF korte parbe. Google er API video campaign banano khub shimito rakhe.</p>
      </div>

      <div className="card">
        <h2>Notun Google Search campaign (AI)</h2>
        <p className="small muted">Jara Google e nije khuje ("ielts coaching dhaka") tara beshi kine. AI keyword, headline, description lekhe - apni dekhe thik korben.</p>
        <div className="grid g3">
          <div><label>Campaign nam</label><input value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="IELTS Dhaka Search" /></div>
          <div><label>Daily budget (ad account currency)</label><input type="number" value={s.dailyBudget} onChange={(e) => setS({ ...s, dailyBudget: +e.target.value })} /></div>
          <div><label>Max CPC (optional)</label><input type="number" value={s.maxCpc} onChange={(e) => setS({ ...s, maxCpc: e.target.value })} /></div>
          <div style={{ gridColumn: "span 2" }}><label>Offer</label><input value={s.offer} onChange={(e) => setS({ ...s, offer: e.target.value })} /></div>
          <div><label>Location ID (2050 = Bangladesh)</label><input value={s.geo} onChange={(e) => setS({ ...s, geo: e.target.value })} /></div>
          <div style={{ gridColumn: "span 3" }}><label>Landing page URL</label><input value={s.url} onChange={(e) => setS({ ...s, url: e.target.value })} placeholder="https://.../l/offer?utm_source=google&utm_medium=cpc" /></div>
        </div>
        <button className="btn" style={{ marginTop: 10 }} disabled={!s.offer || !s.url || !!p.busy} onClick={() => p.run("gdraft", async () => {
          const d = await api("google/search/draft", { body: { offer: s.offer, url: s.url } });
          setDraft({ keywords: lines(d.keywords), headlines: lines(d.headlines), descriptions: lines(d.descriptions), negatives: lines(d.negatives) });
        })}>{p.busy === "gdraft" ? "AI likhche..." : "AI diye likho"}</button>
        {draft && (
          <>
            <div className="grid g2" style={{ marginTop: 10 }}>
              <div><label>Keywords (protiti line e ekta, phrase match)</label><textarea style={{ minHeight: 160 }} value={draft.keywords} onChange={(e) => setDraft({ ...draft, keywords: e.target.value })} /></div>
              <div><label>Headlines (max 30 char, 3-15 ta)</label><textarea style={{ minHeight: 160 }} value={draft.headlines} onChange={(e) => setDraft({ ...draft, headlines: e.target.value })} />
                {unlines(draft.headlines).some((h) => h.length > 30) && <Need>Kichu headline 30 character er beshi</Need>}</div>
              <div><label>Descriptions (max 90 char, 2-4 ta)</label><textarea value={draft.descriptions} onChange={(e) => setDraft({ ...draft, descriptions: e.target.value })} /></div>
              <div><label>Negative keywords (egulo khujle ad dekhabe na)</label><textarea value={draft.negatives} onChange={(e) => setDraft({ ...draft, negatives: e.target.value })} /></div>
            </div>
            <button className="btn primary" style={{ marginTop: 10 }} disabled={!s.name || !!p.busy} onClick={() => p.run("gcreate", async () => {
              await api("google/search/create", {
                body: {
                  ...s, maxCpc: s.maxCpc ? Number(s.maxCpc) : undefined,
                  draft: { keywords: unlines(draft.keywords), headlines: unlines(draft.headlines).filter((h) => h.length <= 30), descriptions: unlines(draft.descriptions).filter((h) => h.length <= 90), negatives: unlines(draft.negatives) },
                },
              });
              setDraft(null);
            }, "Campaign toiri (PAUSED) - Ads Manager e dekhe ON korun")}>{p.busy === "gcreate" ? "Toiri hocche..." : "Campaign banao (PAUSED)"}</button>
          </>
        )}
      </div>

      <div className="card">
        <h2>TikTok Ads</h2>
        <p className="small muted">TikTok for Business → Marketing API app → advertiser authorize kore long-term access token ar advertiser ID din. App khoroch/fol sync kore, ON/OFF kore. Notun TikTok ad TikTok Ads Manager e banan (video lage).</p>
        <div className="grid g2">
          <div><label>Access token</label><input type="password" value={t.tiktokToken} onChange={(e) => setT({ ...t, tiktokToken: e.target.value })} /></div>
          <div><label>Advertiser ID</label><input value={t.tiktokAdvertiserId} onChange={(e) => setT({ ...t, tiktokAdvertiserId: e.target.value.replace(/\D/g, "") })} /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!owner || !!p.busy} onClick={() => p.run("tsave", async () => { await api("company", { method: "PATCH", body: t }); await p.loadMe(); }, "Saved - Ads Manager e Performance sync chapun")}>Save</button>
      </div>
    </>
  );
}

// ======================================================================
// SEO + GOOGLE BUSINESS PROFILE
// ======================================================================
export function Seo(p: P) {
  const c = p.me.company;
  const [docs, setDocs] = useState<Any[]>([]);
  const [url, setUrl] = useState(c.website || "");
  const [topic, setTopic] = useState("");
  const [kw, setKw] = useState("");
  const [open, setOpen] = useState("");
  const load = useCallback(() => api("seo").then(setDocs), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <div className="top"><h1>SEO & Google Business</h1></div>
      <div className="grid g3">
        <div className="card">
          <h2>Website audit</h2>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://yoursite.com" />
          <button className="btn primary" style={{ marginTop: 8 }} disabled={!url || !!p.busy} onClick={() => p.run("audit", async () => { const d = await api("seo/audit", { body: { url } }); await load(); setOpen(d.id); })}>{p.busy === "audit" ? "Check hocche..." : "Audit"}</button>
        </div>
        <div className="card">
          <h2>Keyword plan</h2>
          <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="UK study visa" />
          <button className="btn primary" style={{ marginTop: 8 }} disabled={!topic || !!p.busy} onClick={() => p.run("kw", async () => { const d = await api("seo/keywords", { body: { topic } }); await load(); setOpen(d.id); })}>{p.busy === "kw" ? "Khujche..." : "Keyword ber koro"}</button>
        </div>
        <div className="card">
          <h2>SEO blog post</h2>
          <input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="best ielts coaching in dhaka" />
          <button className="btn primary" style={{ marginTop: 8 }} disabled={!kw || !!p.busy} onClick={() => p.run("blog", async () => { const d = await api("seo/blog", { body: { keyword: kw } }); await load(); setOpen(d.id); })}>{p.busy === "blog" ? "Likhche..." : "Blog likho"}</button>
        </div>
      </div>

      {docs.map((d) => {
        const x = parse(d.content);
        const isOpen = open === d.id;
        return (
          <div className="card" key={d.id}>
            <div className="row between">
              <div><span className="tag">{d.kind}</span> <b>{d.title}</b> {d.kind === "AUDIT" && <span className="tag" style={{ color: x.score >= 80 ? "var(--lime)" : x.score >= 50 ? "var(--amber)" : "var(--red)" }}>{x.score}/100</span>} <span className="small muted">{fmt(d.createdAt)}</span></div>
              <div className="row">
                <button className="btn" onClick={() => setOpen(isOpen ? "" : d.id)}>{isOpen ? "Bondho" : "Khulun"}</button>
                <button className="btn danger" onClick={() => p.run("sd" + d.id, async () => { await api(`seo/${d.id}`, { method: "DELETE" }); await load(); })}>✕</button>
              </div>
            </div>
            {isOpen && d.kind === "AUDIT" && (
              <div style={{ marginTop: 10 }}>
                <p className="small">{x.summary}</p>
                <div className="grid g2">
                  <div>
                    <h3>Ki korte hobe</h3>
                    {(x.fixes || []).map((f: Any, i: number) => (
                      <div key={i} className="small" style={{ borderTop: "1px solid var(--line)", padding: "6px 0" }}>
                        <span className="tag" style={{ color: f.priority === "HIGH" ? "var(--red)" : f.priority === "MEDIUM" ? "var(--amber)" : "var(--muted)" }}>{f.priority}</span> <b>{f.task}</b><div className="muted">{f.why}</div>
                      </div>
                    ))}
                    {x.title && <p className="small"><b>Notun title:</b> {x.title}<br /><b>Notun description:</b> {x.description}</p>}
                  </div>
                  <div>
                    <h3>Check</h3>
                    {(x.checks || []).map((ch: Any) => <div key={ch.key} className="small">{ch.ok ? "✅" : "❌"} {ch.text}</div>)}
                  </div>
                </div>
              </div>
            )}
            {isOpen && d.kind === "KEYWORDS" && (
              <div style={{ marginTop: 10 }}>
                <p className="small muted">{x.note}</p>
                {!!x.volumes?.length && (
                  <table><thead><tr><th>Keyword</th><th>Mashik search</th><th>Competition</th><th>Top bid</th></tr></thead>
                    <tbody>{x.volumes.map((v: Any) => <tr key={v.keyword}><td>{v.keyword}</td><td>{n0(v.monthly)}</td><td>{v.competition}</td><td className="small">{v.lowBid ? `${v.lowBid.toFixed(0)}-${v.highBid.toFixed(0)}` : "-"}</td></tr>)}</tbody></table>
                )}
                {(x.clusters || []).map((cl: Any, i: number) => (
                  <div key={i} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
                    <b>{cl.name}</b> <span className="tag">{cl.intent}</span>
                    <div className="small">{(cl.keywords || []).join(" · ")}</div>
                    <div className="small muted">Content: {cl.contentIdea} <a href="#" onClick={(e) => { e.preventDefault(); setKw(cl.keywords?.[0] || cl.name); window.scrollTo({ top: 0, behavior: "smooth" }); }}>→ blog likho</a></div>
                  </div>
                ))}
              </div>
            )}
            {isOpen && d.kind === "BLOG" && (
              <div style={{ marginTop: 10 }}>
                <p className="small"><b>Slug:</b> /{x.slug} · <b>Meta:</b> {x.metaDescription}</p>
                <textarea readOnly value={`# ${x.title}\n\n${x.body}\n\n## FAQ\n${(x.faq || []).map((f: Any) => `**${f.q}**\n${f.a}`).join("\n\n")}`} style={{ minHeight: 320 }} />
                <button className="btn" onClick={() => { navigator.clipboard.writeText(`# ${x.title}\n\n${x.body}`); p.notify("Copy hoyeche - website e paste korun"); }}>Copy</button>
              </div>
            )}
          </div>
        );
      })}

      <GoogleBusiness {...p} />
    </>
  );
}

function GoogleBusiness(p: P) {
  const c = p.me.company;
  const [locs, setLocs] = useState<Any[]>([]);
  const [rv, setRv] = useState<Any>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [post, setPost] = useState({ text: "", url: "" });
  const loadReviews = () => p.run("gbr", async () => setRv(await api("gbp/reviews")));
  return (
    <div className="card">
      <h2>Google Business Profile (Map, review)</h2>
      {!c.googleConnected ? <Need>Age "Google, YouTube & TikTok Ads" page theke Connect Google korun. Google Business Profile API er access Google theke chaite hoy (README).</Need> : (
        <>
          <div className="row">
            <button className="btn" disabled={!!p.busy} onClick={() => p.run("gbl", async () => setLocs(await api("gbp/locations")))}>Location khujun</button>
            {!!locs.length && (
              <select style={{ width: 320 }} value={c.gbpLocation} onChange={(e) => p.run("gbs", async () => { await api("company", { method: "PATCH", body: { gbpLocation: e.target.value } }); await p.loadMe(); }, "Location set")}>
                <option value="">-- select --</option>{locs.map((l) => <option key={l.name} value={l.name}>{l.title} {l.address && `- ${l.address}`}</option>)}
              </select>
            )}
            {c.gbpLocation && <button className="btn primary" disabled={!!p.busy} onClick={loadReviews}>Review dekhun</button>}
          </div>
          {rv && (
            <>
              <p className="small">Gor rating <b>{rv.average?.toFixed?.(1) || rv.average}★</b> · {rv.total} ta review</p>
              {rv.reviews.map((r: Any) => (
                <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
                  <div className="small"><b>{r.name}</b> {"★".repeat(r.stars)}<span className="muted">{"★".repeat(5 - r.stars)} · {fmt(r.time)}</span></div>
                  <div className="small">{r.comment || <span className="muted">(lekha nai)</span>}</div>
                  {r.reply ? <div className="small muted">↳ {r.reply}</div> : (
                    <>
                      <textarea style={{ minHeight: 60, marginTop: 6 }} value={drafts[r.id] || ""} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} placeholder="Reply..." />
                      <div className="row">
                        <button className="btn" disabled={!!p.busy} onClick={() => p.run("rd" + r.id, async () => { const d = await api("gbp/reviews/draft", { body: r }); setDrafts((x) => ({ ...x, [r.id]: d.reply })); })}>AI reply</button>
                        <button className="btn primary" disabled={!drafts[r.id] || !!p.busy} onClick={() => confirm("Ei reply Google e public e jabe. Pathabo?") && p.run("rs" + r.id, async () => { await api(`gbp/reviews/${r.id}/reply`, { body: { reply: drafts[r.id] } }); await loadReviews(); }, "Reply gese")}>Reply pathao</button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </>
          )}
          {c.gbpLocation && (
            <>
              <h3 style={{ marginTop: 14 }}>Google profile e post (offer, update)</h3>
              <textarea value={post.text} onChange={(e) => setPost({ ...post, text: e.target.value })} placeholder="Ei mash e free IELTS mock test..." />
              <div className="row" style={{ marginTop: 6 }}>
                <input style={{ flex: 1 }} value={post.url} onChange={(e) => setPost({ ...post, url: e.target.value })} placeholder="Link (Learn more button)" />
                <button className="btn primary" disabled={!post.text || !!p.busy} onClick={() => confirm("Google profile e public post hobe. Korbo?") && p.run("gbpp", async () => { await api("gbp/post", { body: post }); setPost({ text: "", url: "" }); }, "Post hoyeche")}>Post</button>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ======================================================================
// EMAIL MARKETING
// ======================================================================
const AUD: Record<string, string> = { ALL: "Shob (lead + customer)", CUSTOMERS: "Shudhu customer", OPEN: "Kena hoy nai emon lead", HOT: "HOT lead" };

export function EmailMkt(p: P) {
  const c = p.me.company;
  const [d, setD] = useState<Any>({ list: [], counts: {} });
  const [f, setF] = useState({ goal: "", subject: "", body: "", audience: "ALL" });
  const [to, setTo] = useState(p.me.user.email);
  const load = useCallback(() => api("email/campaigns").then(setD), []);
  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 15_000);
    return () => clearInterval(t);
  }, [load]);
  return (
    <>
      <div className="top"><h1>Email Marketing</h1></div>
      {!c.features?.email && <Need>Age Settings → Email (SMTP) set korun.</Need>}
      <p className="small muted">Shudhu je lead/customer er email ache ar unsubscribe kore nai tader jabe. Protita email e Unsubscribe link thake. Open/click gona hoy.</p>
      <div className="card">
        <h2>Notun email</h2>
        <div className="grid g2">
          <div><label>Kake</label>
            <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
              {Object.entries(AUD).map(([k, v]) => <option key={k} value={k}>{v} ({d.counts[k] ?? 0} jon)</option>)}
            </select></div>
          <div><label>Ki niye (AI er jonno)</label><input value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} placeholder="January intake er scholarship update" /></div>
        </div>
        <button className="btn" style={{ marginTop: 8 }} disabled={!f.goal || !!p.busy} onClick={() => p.run("eai", async () => { const r = await api("email/ai", { body: f }); setF((x) => ({ ...x, ...r })); })}>{p.busy === "eai" ? "Likhche..." : "AI diye likho"}</button>
        <label>Subject</label><input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
        <label>Email ({"{name}"} = nam, **bold**, [Button](https://link))</label>
        <textarea style={{ minHeight: 200 }} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <button className="btn primary" style={{ marginTop: 8 }} disabled={!f.subject || !f.body || !!p.busy} onClick={() => p.run("esave", async () => { await api("email/campaigns", { body: f }); setF({ goal: "", subject: "", body: "", audience: f.audience }); await load(); }, "Draft save hoyeche - niche test kore pathan")}>Draft save</button>
      </div>
      <div className="card">
        <div className="row between"><h2>Campaign</h2><div className="row"><span className="small muted">Test email jabe:</span><input style={{ width: 220 }} value={to} onChange={(e) => setTo(e.target.value)} /></div></div>
        <table>
          <thead><tr><th>Subject</th><th>Kake</th><th>Status</th><th>Gese</th><th>Open</th><th>Click</th><th></th></tr></thead>
          <tbody>{d.list.map((x: Any) => (
            <tr key={x.id}>
              <td className="small"><b>{x.subject}</b><div className="muted">{fmt(x.sentAt || x.createdAt)}</div></td>
              <td className="small">{AUD[x.audience]}</td>
              <td><span className={`tag ${x.status === "SENT" ? "SENT" : x.status === "SENDING" ? "APPROVED" : "DRAFT"}`}>{x.status}</span></td>
              <td>{x.sent}{x.failed ? <span className="small" style={{ color: "var(--red)" }}> / {x.failed} fail</span> : ""}</td>
              <td>{x.opens}</td><td>{x.clicks}</td>
              <td className="row">
                {x.status === "DRAFT" && <>
                  <button className="btn" disabled={!!p.busy} onClick={() => p.run("et" + x.id, async () => { await api(`email/campaigns/${x.id}/test`, { body: { to } }); }, "Test email gese")}>Test</button>
                  <button className="btn primary" disabled={!!p.busy} onClick={() => confirm(`"${x.subject}" ${d.counts[x.audience] ?? 0} jon ke pathabo?`) && p.run("es" + x.id, async () => { const r = await api(`email/campaigns/${x.id}/send`, { body: {} }); await load(); p.notify(`${r.total} jon ke pathano shuru`); })}>Pathao</button>
                  <button className="btn danger" onClick={() => p.run("ed" + x.id, async () => { await api(`email/campaigns/${x.id}`, { method: "DELETE" }); await load(); })}>✕</button>
                </>}
              </td>
            </tr>
          ))}</tbody>
        </table>
        {!d.list.length && <p className="muted small">Ekhono campaign nai.</p>}
      </div>
    </>
  );
}

// ======================================================================
// INFLUENCER
// ======================================================================
const INF_STATUS = ["PROSPECT", "CONTACTED", "AGREED", "LIVE", "DONE", "REJECTED"];

export function Influencers(p: P) {
  const c = p.me.company;
  const [list, setList] = useState<Any[]>([]);
  const [f, setF] = useState({ handle: "", name: "", platform: "INSTAGRAM", niche: "", contact: "", fee: "", followers: "" });
  const [look, setLook] = useState<Any>(null);
  const [pitch, setPitch] = useState<Record<string, Any>>({});
  const [lp, setLp] = useState<Any[]>([]);
  const load = useCallback(async () => { setList(await api("influencers")); setLp((await api("landing")).filter((x: Any) => x.status === "LIVE")); }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const link = (code: string, handle: string) => lp[0] ? `${origin()}/l/${lp[0].slug}?ref=${code}&utm_source=influencer&utm_medium=social&utm_campaign=${encodeURIComponent(handle || code)}` : "";
  return (
    <>
      <div className="top"><h1>Influencer Marketing</h1></div>
      <p className="small muted">Protita influencer ekta tracking code ar link pay. Oi link e asha lead ar bikri gona hoy, tai fee er bodole lav hocche kina dekha jay. Instagram business/creator account er follower ar engagement app nije ane.</p>
      <div className="card">
        <h2>Influencer khujun / add</h2>
        <div className="grid g4">
          <div><label>Platform</label><select value={f.platform} onChange={(e) => setF({ ...f, platform: e.target.value })}>{["INSTAGRAM", "FACEBOOK", "YOUTUBE", "TIKTOK"].map((x) => <option key={x}>{x}</option>)}</select></div>
          <div><label>Username / handle</label><input value={f.handle} onChange={(e) => setF({ ...f, handle: e.target.value })} placeholder="@creator" /></div>
          <div><label>Nam</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label>Niche</label><input value={f.niche} onChange={(e) => setF({ ...f, niche: e.target.value })} placeholder="study abroad, lifestyle" /></div>
          <div><label>Contact</label><input value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
          <div><label>Fee ({c.currency})</label><input type="number" value={f.fee} onChange={(e) => setF({ ...f, fee: e.target.value })} /></div>
          {f.platform !== "INSTAGRAM" && <div><label>Followers</label><input type="number" value={f.followers} onChange={(e) => setF({ ...f, followers: e.target.value })} /></div>}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          {f.platform === "INSTAGRAM" && <button className="btn" disabled={!f.handle || !!p.busy} onClick={() => p.run("ilook", async () => { const r = await api("influencers/lookup", { body: { handle: f.handle } }); setLook(r); setF((x) => ({ ...x, name: x.name || r.name || r.username })); })}>{p.busy === "ilook" ? "Khujche..." : "Instagram theke tottho"}</button>}
          <button className="btn primary" disabled={!(f.handle || f.name) || !!p.busy} onClick={() => p.run("iadd", async () => { await api("influencers", { body: f }); setF({ handle: "", name: "", platform: f.platform, niche: "", contact: "", fee: "", followers: "" }); setLook(null); await load(); }, "Add hoyeche")}>Add</button>
        </div>
        {look && <p className="small">@{look.username}: <b>{n0(look.followers)}</b> follower · engagement <b>{look.engagement}%</b> · gore {n0(look.avgLikes)} like, {n0(look.avgComments)} comment · shoptahe {look.postsPerWeek} post<br /><span className="muted">{look.bio}</span>
          {look.engagement < 1 && look.followers > 10000 && <span style={{ color: "var(--amber)" }}> · engagement kom - fake follower thakte pare</span>}</p>}
      </div>

      <div className="card">
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead><tr><th>Influencer</th><th>Follower / Eng.</th><th>Status</th><th>Fee</th><th>Lead</th><th>Bikri</th><th>Lav</th><th></th></tr></thead>
            <tbody>{list.map((i) => (
              <tr key={i.id}>
                <td className="small"><b>{i.name}</b> <span className="muted">@{i.handle} · {i.platform}</span><div className="muted">{i.niche} · code <code>{i.code}</code></div>
                  {pitch[i.id] && <div style={{ marginTop: 6 }}><b>Fit {pitch[i.id].fit}/100</b> - {pitch[i.id].why}<textarea readOnly value={pitch[i.id].message} style={{ minHeight: 90, marginTop: 4 }} /><div className="muted">Idea: {pitch[i.id].contentIdeas.join(" · ")}</div></div>}
                </td>
                <td>{n0(i.followers)}<div className="small muted">{i.engagement}%</div></td>
                <td><select style={{ width: 120 }} value={i.status} onChange={(e) => p.run("is" + i.id, async () => { await api(`influencers/${i.id}`, { method: "PATCH", body: { status: e.target.value } }); await load(); })}>{INF_STATUS.map((s) => <option key={s}>{s}</option>)}</select></td>
                <td>{n0(i.fee)}</td><td>{i.leads}{i.cpl ? <div className="small muted">CPL {n0(i.cpl)}</div> : null}</td><td>{i.sales}</td>
                <td style={{ color: i.profit === null ? undefined : i.profit < 0 ? "var(--red)" : "var(--lime)" }}>{i.profit === null ? "-" : n0(i.profit)}</td>
                <td className="row">
                  <button className="btn" disabled={!!p.busy} onClick={() => p.run("ip" + i.id, async () => { const r = await api(`influencers/${i.id}/pitch`, { body: {} }); setPitch((x) => ({ ...x, [i.id]: r })); })}>{p.busy === "ip" + i.id ? "..." : "AI pitch"}</button>
                  {link(i.code, i.handle) ? <button className="btn" onClick={() => { navigator.clipboard.writeText(link(i.code, i.handle)); p.notify("Tracking link copy"); }}>Link</button> : null}
                  {i.platform === "INSTAGRAM" && <button className="btn" onClick={() => p.run("ir" + i.id, async () => { await api(`influencers/${i.id}/refresh`, { body: {} }); await load(); }, "Update")}>↻</button>}
                  <button className="btn danger" onClick={() => confirm("Muche felbo?") && p.run("idel" + i.id, async () => { await api(`influencers/${i.id}`, { method: "DELETE" }); await load(); })}>✕</button>
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        {!list.length && <p className="muted small">Ekhono influencer nai.</p>}
        {!lp.length && <Need>Tracking link er jonno ekta LIVE landing page lagbe.</Need>}
      </div>
    </>
  );
}

// ======================================================================
// COMPETITORS
// ======================================================================
export function Competitors(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [f, setF] = useState({ name: "", igHandle: "", website: "" });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = useCallback(() => api("competitors").then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  return (
    <>
      <div className="top"><h1>Competitor Research</h1></div>
      <p className="small muted">Bangladesh er commercial ad Meta er API dey na (shudhu rajnoitik ad), tai "Ad Library" button e oder cholti ad dekhe text/offer gulo niche paste korun. Instagram business account hole app follower, post, engagement nije ane. Tarpor AI bolbe oder dhurbolota kothay ar apnar ki kora uchit.</p>
      <div className="card">
        <div className="row">
          <input style={{ width: 200 }} placeholder="Protijogir nam" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input style={{ width: 180 }} placeholder="Instagram @handle" value={f.igHandle} onChange={(e) => setF({ ...f, igHandle: e.target.value })} />
          <input style={{ flex: 1, minWidth: 180 }} placeholder="Website" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
          <button className="btn primary" disabled={!f.name || !!p.busy} onClick={() => p.run("cadd", async () => { await api("competitors", { body: f }); setF({ name: "", igHandle: "", website: "" }); await load(); }, "Add hoyeche")}>Add</button>
        </div>
      </div>
      {list.map((x) => {
        const s = parse(x.snapshot);
        const ig = s.instagram;
        const a = x.analysis ? parse(x.analysis) : null;
        const top = ig ? [...ig.recent].sort((m: Any, n: Any) => n.likes + n.comments - (m.likes + m.comments)).slice(0, 3) : [];
        return (
          <div className="card" key={x.id}>
            <div className="row between">
              <h2 style={{ margin: 0 }}>{x.name}</h2>
              <div className="row">
                <a className="btn" href={x.adLibrary} target="_blank" rel="noreferrer">Ad Library</a>
                {x.igHandle && <button className="btn" disabled={!!p.busy} onClick={() => p.run("cr" + x.id, async () => { await api(`competitors/${x.id}/refresh`, { body: {} }); await load(); }, "Update")}>↻ Instagram</button>}
                <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("ca" + x.id, async () => { if (notes[x.id] !== undefined) await api(`competitors/${x.id}`, { method: "PATCH", body: { adsNotes: notes[x.id] } }); await api(`competitors/${x.id}/analyze`, { body: {} }); await load(); })}>{p.busy === "ca" + x.id ? "Bishleshon..." : "AI bishleshon"}</button>
                <button className="btn danger" onClick={() => confirm("Muche felbo?") && p.run("cd" + x.id, async () => { await api(`competitors/${x.id}`, { method: "DELETE" }); await load(); })}>✕</button>
              </div>
            </div>
            {ig && <p className="small">@{ig.username}: <b>{n0(ig.followers)}</b> follower · engagement {ig.engagement}% · shoptahe {ig.postsPerWeek} post · gore {n0(ig.avgLikes)} like
              {top.map((t: Any, i: number) => <span key={i} className="muted"><br />🔥 {t.likes} like: <a href={t.url} target="_blank" rel="noreferrer">{t.caption.slice(0, 90) || "post"}</a></span>)}</p>}
            <label>Ad Library theke oder ad er lekha / offer paste korun</label>
            <textarea style={{ minHeight: 80 }} value={notes[x.id] ?? x.adsNotes} onChange={(e) => setNotes({ ...notes, [x.id]: e.target.value })} />
            {a && (
              <div className="grid g2" style={{ marginTop: 10 }}>
                <div className="small"><b>Positioning:</b> {a.positioning}<br /><b>Hook:</b> {(a.hooks || []).join(" · ")}<br /><b>Offer:</b> {(a.offers || []).join(" · ")}<br /><b>Shakti:</b> {(a.strengths || []).join(" · ")}</div>
                <div className="small"><b>Faka jayga:</b> {(a.gaps || []).join(" · ")}<br /><b style={{ color: "var(--lime)" }}>Apnar kaj:</b><ol style={{ margin: "4px 0", paddingLeft: 18 }}>{(a.actions || []).map((t: string, i: number) => <li key={i}>{t}</li>)}</ol></div>
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

// ======================================================================
// PAYMENTS & SHOP
// ======================================================================
export function Payments(p: P) {
  const c = p.me.company;
  const [list, setList] = useState<Any[]>([]);
  const [products, setProducts] = useState<Any[]>([]);
  const [f, setF] = useState({ amount: "", purpose: "", name: "", phone: "", email: "" });
  const [pr, setPr] = useState({ name: "", price: "", description: "", imageFile: "" });
  const load = useCallback(async () => { setList(await api("payments")); setProducts(await api("products")); }, []);
  useEffect(() => { load().catch(() => {}); }, [load]);
  const shopUrl = `${origin()}/shop/${c.publicKey}`;
  const paid = list.filter((x) => x.status === "PAID");
  const upload = (file?: File) => file && p.run("pimg", async () => { const fd = new FormData(); fd.set("file", file); const r = await api("upload", { form: fd }); setPr((x) => ({ ...x, imageFile: r.file })); });
  return (
    <>
      <div className="top"><h1>Payments & Online Shop</h1></div>
      {!c.features?.payments && <Need>Settings → Payment e SSLCommerz Store ID/Password din (sandbox e free test). Tar age order ashbe kintu online payment hobe na.</Need>}
      <div className="grid g3">
        <div className="card"><div className="muted small">Paoa geche</div><div className="stat">{n0(paid.reduce((a, x) => a + x.amount, 0))}</div><div className="small muted">{paid.length} ta payment</div></div>
        <div className="card"><div className="muted small">Baki (pending)</div><div className="stat">{list.filter((x) => x.status === "PENDING").length}</div></div>
        <div className="card"><div className="muted small">Shop link</div><a className="small" href={shopUrl} target="_blank" rel="noreferrer">{shopUrl}</a><div><button className="btn" onClick={() => { navigator.clipboard.writeText(shopUrl); p.notify("Copy"); }}>Copy</button></div></div>
      </div>

      <div className="card">
        <h2>Payment link banan (bKash, Nagad, card)</h2>
        <div className="grid g3">
          <div><label>Amount ({c.currency})</label><input type="number" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></div>
          <div style={{ gridColumn: "span 2" }}><label>Kiser jonno</label><input value={f.purpose} onChange={(e) => setF({ ...f, purpose: e.target.value })} placeholder="IELTS course admission" /></div>
          <div><label>Nam</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label>Phone</label><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
          <div><label>Email</label><input value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!f.amount || !f.purpose || !!p.busy} onClick={() => p.run("pay", async () => { const r = await api("payments", { body: { ...f, amount: Number(f.amount) } }); navigator.clipboard.writeText(r.link).catch(() => {}); setF({ amount: "", purpose: "", name: "", phone: "", email: "" }); await load(); }, "Link toiri + copy hoyeche")}>Link banao</button>
        <p className="small muted">Leads & Sales CRM e lead khulleo "Payment link" button ache. Payment hole lead nije "Bikri hoyeche" hoy.</p>
      </div>

      <div className="card">
        <h2>Payment list</h2>
        <table>
          <thead><tr><th>Kar</th><th>Kiser</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>{list.map((x) => (
            <tr key={x.id}>
              <td className="small">{x.name || "-"}<div className="muted">{x.phone}</div></td>
              <td className="small">{x.purpose}<div className="muted">{fmt(x.paidAt || x.createdAt)}{x.cardType ? ` · ${x.cardType}` : ""}</div></td>
              <td>{n0(x.amount)}</td>
              <td><span className={`tag ${x.status === "PAID" ? "PUBLISHED" : x.status === "PENDING" ? "DRAFT" : "FAILED"}`}>{x.status}</span></td>
              <td className="row">{x.status === "PENDING" && <>
                <button className="btn" onClick={() => { navigator.clipboard.writeText(x.link); p.notify("Link copy"); }}>Copy link</button>
                {x.phone && <button className="btn" disabled={!!p.busy} onClick={() => confirm(`${x.phone} e link pathabo?`) && p.run("ps" + x.id, async () => { const r = await api(`payments/${x.id}/send`, { body: {} }); p.notify(`${r.via} e gese`); })}>Pathao</button>}
              </>}</td>
            </tr>
          ))}</tbody>
        </table>
        {!list.length && <p className="muted small">Ekhono payment nai.</p>}
      </div>

      <div className="card">
        <h2>Online dokan: product / service</h2>
        <div className="grid g3">
          <div><label>Nam</label><input value={pr.name} onChange={(e) => setPr({ ...pr, name: e.target.value })} /></div>
          <div><label>Dam ({c.currency})</label><input type="number" value={pr.price} onChange={(e) => setPr({ ...pr, price: e.target.value })} /></div>
          <div><label>Chobi</label><label className="btn" style={{ margin: 0, color: "var(--text)" }}>{pr.imageFile ? "✓ Chobi ache" : "Upload"}<input type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} /></label></div>
        </div>
        <label>Bornona</label><textarea style={{ minHeight: 60 }} value={pr.description} onChange={(e) => setPr({ ...pr, description: e.target.value })} />
        <button className="btn primary" style={{ marginTop: 8 }} disabled={!pr.name || !pr.price || !!p.busy} onClick={() => p.run("padd", async () => { await api("products", { body: { ...pr, price: Number(pr.price) } }); setPr({ name: "", price: "", description: "", imageFile: "" }); await load(); }, "Product add")}>Add</button>
        <div className="grid g4" style={{ marginTop: 12 }}>
          {products.map((x) => (
            <div key={x.id} className="card" style={{ margin: 0, opacity: x.active ? 1 : 0.5 }}>
              {x.imageFile && <img src={`/api/media/${x.imageFile}`} alt="" style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }} />}
              <b>{x.name}</b><div>{n0(x.price)} {c.currency}</div>
              <div className="row" style={{ marginTop: 6 }}>
                <button className="btn" onClick={() => p.run("pt" + x.id, async () => { await api(`products/${x.id}`, { method: "PATCH", body: { active: !x.active } }); await load(); })}>{x.active ? "Lukao" : "Dekhao"}</button>
                <button className="btn danger" onClick={() => confirm("Muche felbo?") && p.run("pd" + x.id, async () => { await api(`products/${x.id}`, { method: "DELETE" }); await load(); })}>✕</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

// ======================================================================
// SETTINGS: Email / Payment / AI calling
// ======================================================================
export function MoreSettings(p: P) {
  const c = p.me.company;
  const owner = p.me.user.role === "OWNER";
  const [e, setE] = useState({ smtpHost: c.smtpHost || "", smtpPort: c.smtpPort || 587, smtpUser: c.smtpUser || "", smtpPass: c.smtpPass || "", emailFrom: c.emailFrom || "" });
  const [to, setTo] = useState(p.me.user.email);
  const [pay, setPay] = useState({ sslStoreId: c.sslStoreId || "", sslStorePass: c.sslStorePass || "", sslLive: !!c.sslLive });
  const [call, setCall] = useState({
    callProvider: c.callProvider || "", vapiKey: c.vapiKey || "", vapiAssistantId: c.vapiAssistantId || "", vapiPhoneId: c.vapiPhoneId || "",
    callWebhookUrl: c.callWebhookUrl || "", autoCallAfterMin: c.autoCallAfterMin || 5,
  });
  const save = (k: string, body: Any) => p.run(k, async () => { await api("company", { method: "PATCH", body }); await p.loadMe(); }, "Saved");
  return (
    <>
      <div className="card">
        <h2>Email (SMTP)</h2>
        <p className="small muted">Gmail: host smtp.gmail.com, port 587, user = gmail, password = Google Account → Security → <b>App password</b> (ashol password na). Gmail e dine ~500 email limit; beshi hole Brevo/Zoho/Amazon SES er SMTP din.</p>
        <div className="grid g3">
          <div><label>SMTP host</label><input value={e.smtpHost} onChange={(x) => setE({ ...e, smtpHost: x.target.value })} placeholder="smtp.gmail.com" /></div>
          <div><label>Port</label><input type="number" value={e.smtpPort} onChange={(x) => setE({ ...e, smtpPort: +x.target.value })} /></div>
          <div><label>From (nam + email)</label><input value={e.emailFrom} onChange={(x) => setE({ ...e, emailFrom: x.target.value })} placeholder="nextED <info@nexted.app>" /></div>
          <div><label>User</label><input value={e.smtpUser} onChange={(x) => setE({ ...e, smtpUser: x.target.value })} /></div>
          <div><label>Password / app password</label><input type="password" value={e.smtpPass} onChange={(x) => setE({ ...e, smtpPass: x.target.value })} /></div>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn primary" disabled={!owner || !!p.busy} onClick={() => save("esm", e)}>Save</button>
          <input style={{ width: 220 }} value={to} onChange={(x) => setTo(x.target.value)} />
          <button className="btn" disabled={!!p.busy} onClick={() => p.run("etst", async () => { await api("company", { method: "PATCH", body: e }); await api("email/test", { body: { to } }); await p.loadMe(); }, "Test email gese")}>Test</button>
        </div>
      </div>

      <div className="card">
        <h2>Payment: SSLCommerz (bKash, Nagad, Rocket, card)</h2>
        <p className="small muted">Test: developer.sslcommerz.com e free sandbox store. Live: SSLCommerz merchant account (trade license lage). IPN URL nije set hoy.</p>
        <div className="grid g3">
          <div><label>Store ID</label><input value={pay.sslStoreId} onChange={(x) => setPay({ ...pay, sslStoreId: x.target.value })} /></div>
          <div><label>Store password</label><input type="password" value={pay.sslStorePass} onChange={(x) => setPay({ ...pay, sslStorePass: x.target.value })} /></div>
          <div><label>Mode</label><select value={pay.sslLive ? "live" : "sandbox"} onChange={(x) => setPay({ ...pay, sslLive: x.target.value === "live" })}><option value="sandbox">Sandbox (test)</option><option value="live">Live (ashol taka)</option></select></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!owner || !!p.busy} onClick={() => (!pay.sslLive || confirm("Live mode e ashol taka kete jabe. Thik ache?")) && save("psave", pay)}>Save</button>
      </div>

      <div className="card">
        <div className="row between">
          <h2>AI calling</h2>
          <div className={`switch ${c.autoCallOn ? "on" : ""}`} onClick={() => p.run("acall", async () => {
            if (!c.autoCallOn && !c.features?.calling) throw new Error("Age niche provider set korun");
            if (!c.autoCallOn && !confirm(`Notun lead e ${c.autoCallAfterMin} minute e keu call na dile AI nije call korbe (shokal 9 - rat 9). Protiti call e taka lage. ON korben?`)) return;
            await api("company", { method: "PATCH", body: { autoCallOn: !c.autoCallOn } }); await p.loadMe();
          })}><span className="track" /><b>{c.autoCallOn ? "Auto ON" : "Auto OFF"}</b></div>
        </div>
        <p className="small muted">
          <b>Vapi:</b> vapi.ai e assistant banan (prompt e {"{{name}}"}, {"{{offer}}"}, {"{{faq}}"} use korte parben), phone number import korun (Twilio/SIP), tarpor ekhane API key, assistant ID, phone number ID din.
          Call shesh e transcript + summary CRM er timeline e ashbe. Assistant er analysis e structured data <code>{"{interested: boolean, nextFollowUpAt: string}"}</code> dile status nije update hobe.<br />
          <b>Nijer agent:</b> app apnar URL e lead POST korbe; call shesh e agent ei URL e fol pathabe: <code>{c.features?.callbackUrl}</code> (header X-HX-Signature = HMAC-SHA256(body, company public key)).
        </p>
        <div className="grid g3">
          <div><label>Provider</label><select value={call.callProvider} onChange={(x) => setCall({ ...call, callProvider: x.target.value })}><option value="">Bondho</option><option value="VAPI">Vapi</option><option value="WEBHOOK">Nijer calling agent</option></select></div>
          <div><label>Auto call: koto minute por</label><input type="number" min={1} value={call.autoCallAfterMin} onChange={(x) => setCall({ ...call, autoCallAfterMin: +x.target.value })} /></div>
        </div>
        {call.callProvider === "VAPI" && (
          <div className="grid g3">
            <div><label>Vapi API key (private)</label><input type="password" value={call.vapiKey} onChange={(x) => setCall({ ...call, vapiKey: x.target.value })} /></div>
            <div><label>Assistant ID</label><input value={call.vapiAssistantId} onChange={(x) => setCall({ ...call, vapiAssistantId: x.target.value })} /></div>
            <div><label>Phone number ID</label><input value={call.vapiPhoneId} onChange={(x) => setCall({ ...call, vapiPhoneId: x.target.value })} /></div>
          </div>
        )}
        {call.callProvider === "WEBHOOK" && (
          <><label>Apnar calling agent er URL</label><input value={call.callWebhookUrl} onChange={(x) => setCall({ ...call, callWebhookUrl: x.target.value })} placeholder="https://your-agent/api/call" /></>
        )}
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!owner || !!p.busy} onClick={() => save("csave", call)}>Save</button>
      </div>
    </>
  );
}
