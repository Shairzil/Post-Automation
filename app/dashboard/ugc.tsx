"use client";
// UGC Video Factory: reaction + demo clip + AI hook -> onek 9:16 video -> Reels/Facebook post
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
const parse = (s: string, d: Any = []) => { try { return JSON.parse(s); } catch { return d; } };
const QUICK = [1, 2, 5, 10, 25, 50, 100];

export function UgcFactory(p: P) {
  const [batches, setBatches] = useState<Any[]>([]);
  const [open, setOpen] = useState("");
  const [ff, setFf] = useState<boolean | null>(null);
  const [nb, setNb] = useState({ name: "", product: p.me.company.offer || "", audience: p.me.company.audience || "" });
  const load = useCallback(() => api("ugc").then(setBatches), []);
  useEffect(() => {
    load().catch(() => {});
    api("ugc/check").then((r) => setFf(r.ffmpeg)).catch(() => setFf(false));
  }, [load]);

  return (
    <>
      <div className="top"><h1>UGC Video Factory</h1></div>
      <p className="small muted">
        Kichu "reaction" clip (manush kotha bolche/obak hocche, phone e tola) ar "demo" clip (product, app screen, office, result) din.
        AI 20-25 ta hook lekhe, tarpor app protita combination theke alada 9:16 video banay - hook upore, shesh e CTA.
        Video protiti e kono API khoroch nai (FFmpeg, apnar computer/server e). Age 5 ta pilot banan, valo lagle 100.
      </p>
      {ff === false && <div className="card" style={{ borderColor: "var(--red)" }}><b style={{ color: "var(--red)" }}>FFmpeg pawa jay nai.</b> Terminal e <code>npm install</code> chalan (ffmpeg-static ashbe), tarpor server restart. Na hole .env e <code>FFMPEG_PATH</code> din.</div>}

      <div className="card">
        <h2>Notun batch</h2>
        <div className="grid g3">
          <div><label>Batch nam</label><input value={nb.name} onChange={(e) => setNb({ ...nb, name: e.target.value })} placeholder="IELTS Jan reels" /></div>
          <div><label>Product / offer</label><input value={nb.product} onChange={(e) => setNb({ ...nb, product: e.target.value })} /></div>
          <div><label>Kar jonno</label><input value={nb.audience} onChange={(e) => setNb({ ...nb, audience: e.target.value })} /></div>
        </div>
        <button className="btn primary" style={{ marginTop: 10 }} disabled={!nb.name || !!p.busy} onClick={() => p.run("ugcnew", async () => {
          const b = await api("ugc", { body: nb });
          setNb({ ...nb, name: "" });
          await load();
          setOpen(b.id);
        })}>Banao</button>
      </div>

      {batches.map((b) => (
        <div key={b.id} className="card">
          <div className="row between">
            <div><b>{b.name}</b> <span className={`tag ${b.status === "DONE" ? "PUBLISHED" : b.status === "RENDERING" ? "APPROVED" : b.status === "FAILED" ? "FAILED" : "DRAFT"}`}>{b.status}</span> <span className="small muted">{b.done} ready{b.failed ? ` · ${b.failed} fail` : ""}</span></div>
            <div className="row">
              <button className="btn" onClick={() => setOpen(open === b.id ? "" : b.id)}>{open === b.id ? "Bondho" : "Khulun"}</button>
              <button className="btn danger" onClick={() => confirm(`"${b.name}" ar er shob video muche felbo?`) && p.run("ugcdel" + b.id, async () => { await api(`ugc/${b.id}`, { method: "DELETE" }); if (open === b.id) setOpen(""); await load(); })}>✕</button>
            </div>
          </div>
          {open === b.id && <BatchEditor {...p} id={b.id} onChange={load} />}
        </div>
      ))}
    </>
  );
}

function BatchEditor(p: P & { id: string; onChange: () => Promise<unknown> }) {
  const [d, setD] = useState<Any>(null);
  const [hooksText, setHooksText] = useState("");
  const [up, setUp] = useState("");
  const [post, setPost] = useState({ platform: "FACEBOOK", start: "", everyHours: 3 });
  const [want, setWant] = useState(0);
  const [command, setCommand] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await api(`ugc/${p.id}`);
    setD(r);
    return r;
  }, [p.id]);
  useEffect(() => {
    load().then((r) => setHooksText(toText(parse(r.batch.hooks)))).catch(() => {});
  }, [load]);
  // render cholar shomoy progress
  useEffect(() => {
    if (d?.batch.status !== "RENDERING") return;
    const t = setInterval(() => load().then(() => p.onChange()).catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [d?.batch.status, load]); // eslint-disable-line
  if (!d) return <p className="small muted">Load hocche...</p>;
  const b = d.batch;
  const reactions: string[] = parse(b.reactions), demos: string[] = parse(b.demos);
  const hooks = parse(b.hooks);
  const single = b.layout === "SINGLE";
  const cmd = b.layout === "COMMAND";
  const possible = Math.max(1, hooks.length) * (single ? 1 : Math.max(1, reactions.length)) * Math.max(1, demos.length);
  const needHooks = b.textMode !== "NONE";
  const ready = (!needHooks || hooks.length > 0) && demos.length > 0 && (single || reactions.length > 0);
  const n = Math.max(1, Math.min(200, want || b.count));
  const doneCount = d.videos.filter((v: Any) => v.status === "DONE").length;
  const make = (count: number) => p.run("ugcr", async () => {
    await api(`ugc/${b.id}`, { method: "PATCH", body: { count } });
    const r = await api(`ugc/${b.id}/render`, { body: { upto: count } });
    await load();
    p.notify(r.queued ? `${r.queued} ta video banano shuru` : `${count} ta video already ache - aro chaile sankhya barao, ba "Shob video muche felo" kore notun banao`);
  });
  const save = (body: Any, msg?: string) => p.run("ugcs", async () => { await api(`ugc/${b.id}`, { method: "PATCH", body }); await load(); await p.onChange(); }, msg);

  async function uploadMany(files: FileList | null, kind: "reactions" | "demos" | "music") {
    if (!files?.length) return;
    await p.run("ugcup", async () => {
      const names: string[] = [];
      let i = 0;
      for (const f of Array.from(files)) {
        setUp(`${++i}/${files.length} upload hocche...`);
        const fd = new FormData();
        fd.set("file", f);
        names.push((await api("upload", { form: fd })).file);
      }
      setUp("");
      if (kind === "music") await api(`ugc/${b.id}`, { method: "PATCH", body: { music: names[0] } });
      else await api(`ugc/${b.id}`, { method: "PATCH", body: { [kind]: [...(kind === "reactions" ? reactions : demos), ...names] } });
      await load();
    }, "Upload hoyeche");
    setUp("");
  }

  const Clips = ({ list, kind, label, hint }: { list: string[]; kind: "reactions" | "demos"; label: string; hint: string }) => (
    <div>
      <label>{label} ({list.length})</label>
      <p className="small muted" style={{ margin: "0 0 6px" }}>{hint}</p>
      <div className="row" style={{ gap: 6 }}>
        {list.map((f) => (
          <div key={f} style={{ position: "relative" }}>
            <video src={`/api/media/${f}`} muted style={{ width: 72, height: 128, objectFit: "cover", borderRadius: 8, background: "#000" }} />
            <button className="btn danger" style={{ position: "absolute", top: 2, right: 2, padding: "0 6px" }} onClick={() => save({ [kind]: list.filter((x) => x !== f) })}>✕</button>
          </div>
        ))}
        <label className="btn" style={{ width: 72, height: 128, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text)", margin: 0 }}>
          + Add<input type="file" accept="video/*" multiple hidden onChange={(e) => uploadMany(e.target.files, kind)} />
        </label>
      </div>
    </div>
  );

  return (
    <div style={{ marginTop: 12 }}>
      <div className="grid g4">
        <div><label>Layout</label>
          <select value={b.layout} onChange={(e) => save({ layout: e.target.value })}>
            <option value="COMMAND">Likhe bolun, AI edit korbe (command)</option>
            <option value="SEQUENCE">2 ta video jora (1st record → 2nd clip)</option>
            <option value="SINGLE">Protiti clip theke alada video</option>
            <option value="STACK">2 ta video upore-niche ek sathe</option>
          </select></div>
        {!cmd && <>
        <div><label>Edit style</label>
          <select value={b.style} onChange={(e) => save({ style: e.target.value })}>
            <option value="UGC">UGC (zoom-cut + TikTok lekha)</option><option value="SIMPLE">Simple (box lekha, cut nai)</option>
          </select></div>
        <div><label>Video te lekha</label>
          <select value={b.textMode} onChange={(e) => save({ textMode: e.target.value })}>
            <option value="NONE">Kono lekha na (video shudhu)</option><option value="BOTH">Hook + CTA</option><option value="HOOK">Shudhu hook</option><option value="CTA">Shudhu CTA (shesh e)</option>
          </select></div>
        <div><label>Hook er jayga</label>
          <select value={b.textPos} disabled={b.textMode === "NONE" || b.textMode === "CTA"} onChange={(e) => save({ textPos: e.target.value })}>
            <option value="TOP">Upore</option><option value="MIDDLE">Majhe</option><option value="BOTTOM">Niche</option>
          </select></div>
        <div><label>Video er bhasha (lekha)</label>
          <select value={b.language} onChange={(e) => save({ language: e.target.value })}><option>English</option><option>Banglish</option></select></div>
        <div><label>{single || b.useFull ? "Hook koto second dekhabe" : "1st video koto second"}</label><input type="number" step="0.5" defaultValue={b.hookSec} onBlur={(e) => save({ hookSec: +e.target.value })} /></div>
        <div><label>{single ? "Video" : "2nd video"} koto second</label><input type="number" max={180} disabled={b.useFull} defaultValue={b.demoSec} onBlur={(e) => save({ demoSec: +e.target.value })} /></div>
        <div style={{ gridColumn: "span 2" }}><label>&nbsp;</label>
          <label className="row" style={{ gap: 8, margin: 0, cursor: "pointer" }}>
            <input type="checkbox" style={{ width: "auto" }} checked={b.useFull} onChange={(e) => save({ useFull: e.target.checked })} />
            <span className="small">{single ? "Clip pura length rakho" : "Duita video-i pura length rakho"} (kata na, max 3 minute protiti)</span>
          </label></div>
        </>}
        {cmd && <div><label>Lekha thakle bhasha</label>
          <select value={b.language} onChange={(e) => save({ language: e.target.value })}><option>English</option><option>Banglish</option></select></div>}
      </div>

      <div className={single ? "" : "grid g2"} style={{ marginTop: 12 }}>
        {!single && <Clips list={reactions} kind="reactions" label={cmd ? "Video (manush / record)" : "1st video: apnar record (shuru te)"} hint={b.useFull ? "Apnar kotha bola / reaction - pura video thakbe (max 3 min), hook prothom koek second." : `Apnar kotha bola / reaction - prothom ${b.hookSec} second nebe (pura chaile niche "pura length" e tik din).`} />}
        <Clips list={demos} kind="demos" label={cmd ? "Video (product / screen / onno)" : single ? "Video clip" : "2nd video: clip (pore)"} hint={single ? "Protiti clip theke ekta alada video hobe (5 ta clip = 5 ta alada video). Boro video o cholbe, max 500MB." : "Product/app screen/office/result - 1st video er por jora hobe, shesh e CTA."} />
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <span className="small">Background music: {b.music ? <>✓ ache <a href="#" onClick={(e) => { e.preventDefault(); save({ music: "" }); }}>muche din</a></> : "nai"}</span>
        <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Music upload (mp3)<input type="file" accept="audio/*" hidden onChange={(e) => uploadMany(e.target.files, "music")} /></label>
        {up && <span className="small muted">{up}</span>}
      </div>
      <p className="small muted">Shudhu nijer/license kora music din - Facebook/Instagram copyright music thakle video mute ba block kore.</p>

      {cmd ? (
        <CommandBox {...p} b={b} reactions={reactions} demos={demos} command={command ?? b.command ?? ""} setCommand={setCommand}
          rendering={b.status === "RENDERING"} onDone={async () => { await load(); await p.onChange(); }} />
      ) : (<>
      <div className="row between" style={{ marginTop: 14 }}>
        <h3 style={{ margin: 0 }}>Hook ({hooks.length})</h3>
        <button className="btn" disabled={!!p.busy} onClick={() => p.run("ugch", async () => { const r = await api(`ugc/${b.id}/hooks`, { body: { n: 20 } }); setHooksText(toText(parse(r.hooks))); await load(); })}>{p.busy === "ugch" ? "AI likhche..." : "AI diye 20 ta hook"}</button>
      </div>
      <p className="small muted">Protiti line: <code>Hook | CTA | Caption</code>. Video te English ba Banglish (Roman) - Bangla horof video te bhenge jay.</p>
      <textarea style={{ minHeight: 180, fontFamily: "monospace", fontSize: 13 }} value={hooksText} onChange={(e) => setHooksText(e.target.value)} />
      <button className="btn" style={{ marginTop: 6 }} disabled={!!p.busy} onClick={() => save({ hooks: fromText(hooksText, hooks) }, "Hook save")}>Hook save</button>
      </>)}

      <div className="card" style={{ marginTop: 14, background: "var(--panel2)" }}>
        <div className="row between">
          <div className="small">{cmd ? <b>Command mode</b> : <>Combination possible: <b>{single
            ? `${demos.length} clip${needHooks ? ` × ${hooks.length} hook` : ""} = ${possible}`
            : `${needHooks ? `${hooks.length} hook × ` : ""}${reactions.length} reaction × ${demos.length} demo = ${possible}`}</b></>}</div>
          <div className="small muted">Ekhon ache: {doneCount} ta video</div>
        </div>
        {b.status === "RENDERING" ? (
          <div style={{ marginTop: 10 }}>
            <div style={{ background: "var(--bg)", borderRadius: 99, height: 10, overflow: "hidden" }}>
              <div style={{ width: `${Math.min(100, ((b.done + b.failed) / Math.max(1, d.videos.length)) * 100)}%`, background: "var(--lime)", height: "100%" }} />
            </div>
            <div className="row between" style={{ marginTop: 6 }}>
              <span className="small">{b.done + b.failed}/{d.videos.length} hoyeche{b.failed ? ` (${b.failed} fail)` : ""} - page bondho korleo background e cholbe</span>
              <button className="btn danger" onClick={() => p.run("ugcstop", async () => { await api(`ugc/${b.id}/stop`, { body: {} }); await load(); })}>Thamao</button>
            </div>
          </div>
        ) : (
          cmd ? (
            <div className="row" style={{ marginTop: 10 }}>
              <span className="small muted">Upore command likhe "banao" chapun.</span>
              {d.videos.length > 0 && <button className="btn danger" disabled={!!p.busy} onClick={() => confirm(`Ei batch er shob ${d.videos.length} ta banano video muche felbo?`) && p.run("ugcclr", async () => { await api(`ugc/${b.id}/clear`, { body: {} }); await load(); await p.onChange(); }, "Shob video muche gese")}>Shob video muche felo</button>}
            </div>
          ) :
          <div style={{ marginTop: 10 }}>
            <label className="small">Koto ta video chan?</label>
            <div className="row" style={{ marginTop: 4 }}>
              <input type="number" min={1} max={200} style={{ width: 90 }} value={n} onChange={(e) => setWant(Math.max(1, Math.min(200, +e.target.value || 1)))} />
              {QUICK.map((q) => <button key={q} className={`btn ${n === q ? "primary" : ""}`} style={{ padding: "6px 12px" }} onClick={() => setWant(q)}>{q}</button>)}
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary" disabled={!!p.busy || !ready} onClick={() => (n <= 10 || confirm(`${Math.min(n, possible)} ta video banabo? Kichu shomoy lagbe (protiti ~5-30 second).`)) && make(n)}>{p.busy === "ugcr" ? "Shuru hocche..." : `${Math.min(n, possible)} ta video banao`}</button>
              {n > possible && <span className="small" style={{ color: "var(--amber)" }}>{possible} tar beshi alada video hobe na - aro hook ba clip din</span>}
              {d.videos.length > 0 && <button className="btn danger" disabled={!!p.busy} onClick={() => confirm(`Ei batch er shob ${d.videos.length} ta banano video muche felbo? (Clip ar hook thakbe)`) && p.run("ugcclr", async () => { await api(`ugc/${b.id}/clear`, { body: {} }); await load(); await p.onChange(); }, "Shob video muche gese")}>Shob video muche felo</button>}
            </div>
          </div>
        )}
        {b.lastError && <p className="small" style={{ color: "var(--red)" }}>Shesh error: {b.lastError}</p>}
      </div>

      {d.videos.some((v: Any) => v.status === "DONE") && (
        <div className="card" style={{ marginTop: 10 }}>
          <h3 style={{ marginTop: 0 }}>Post e pathao (Reels / Facebook video)</h3>
          <div className="row">
            <select style={{ width: 150 }} value={post.platform} onChange={(e) => setPost({ ...post, platform: e.target.value })}><option>FACEBOOK</option><option>INSTAGRAM</option></select>
            <input type="datetime-local" style={{ width: 230 }} value={post.start} onChange={(e) => setPost({ ...post, start: e.target.value })} />
            <label className="small">protiti</label>
            <input type="number" min={1} style={{ width: 70 }} value={post.everyHours} onChange={(e) => setPost({ ...post, everyHours: +e.target.value })} />
            <label className="small">ghonta por por</label>
            <button className="btn primary" disabled={!!p.busy} onClick={() => p.run("ugcp", async () => {
              const r = await api(`ugc/${b.id}/to-posts`, { body: { platform: post.platform, start: post.start ? new Date(post.start).toISOString() : "", everyHours: post.everyHours } });
              await load();
              p.notify(`${r.created} ta post ${post.start ? "schedule" : "draft"} hoyeche - Posts & Schedule e dekhun`);
            })}>{post.start ? "Schedule koro" : "Draft e rakho"}</button>
          </div>
          <p className="small muted">Time na dile shob Draft e jabe. Instagram Reels er jonno app public https (VPS) e thakte hobe.</p>
        </div>
      )}

      <div className="grid g4" style={{ marginTop: 12 }}>
        {d.videos.map((v: Any) => (
          <div key={v.id} className="card" style={{ margin: 0, padding: 10 }}>
            {v.status === "DONE" ? (
              <video src={`/api/media/${v.outFile}`} controls preload="metadata" style={{ width: "100%", aspectRatio: "9 / 16", background: "#000", borderRadius: 8 }} />
            ) : (
              <div style={{ aspectRatio: "9 / 16", background: "var(--bg)", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 10 }} className="small muted">
                {v.status === "FAILED" ? <span style={{ color: "var(--red)" }}>Fail: {v.error.slice(0, 120)}</span> : "Opekkha..."}
              </div>
            )}
            <div className="small" style={{ marginTop: 6 }}><b>#{v.idx}</b> {v.hook}</div>
            <div className="small muted">{v.angle}{v.postId ? " · post e gese" : ""}</div>
            <div className="row" style={{ marginTop: 6 }}>
              {v.status === "DONE" && <a className="btn" href={`/api/media/${v.outFile}?download=1`}>Download</a>}
              <button className="btn danger" onClick={() => confirm(v.postId ? "Ei video post e deya ache - muchle oi post e video thakbe na. Muchbo?" : "Video ta muche felbo?") && p.run("ugcvd" + v.id, async () => { await api(`ugc/video/${v.id}`, { method: "DELETE" }); await load(); await p.onChange(); })}>Muche felo</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const EXAMPLES = [
  "Prothome meyetar dukkhi mukh 3 second, tarpor app er screen 8 second, shesh e abar meyetar hashi. Majhe majhe zoom dao, gan aste.",
  "Shob video theke shobcheye valo 15 second banao, druto cut, warm color, kono lekha na.",
  "App screen ta 1.5x speed e dekhao, shuru te niche lekha: 'Shara din shudhu reply?', mot 12 second.",
];

function CommandBox(p: P & { b: Any; reactions: string[]; demos: string[]; command: string; setCommand: (s: string) => void; rendering: boolean; onDone: () => Promise<void> }) {
  const [count, setCount] = useState(1);
  const has = p.reactions.length + p.demos.length > 0;
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3 style={{ marginTop: 0 }}>Ki vabe edit korbe? Likhe bolun</h3>
      <p className="small muted">
        Bangla/Banglish/English - jemon khushi likhun: kon video age, koto second, zoom, speed, color, gan, lekha thakbe kina.
        AI apnar video gulo dekhe (koto second, awaj ache kina) edit plan banabe, tarpor app video banabe. Lekha chaile likhe bolun, na bolle video te kono lekha thakbe na.
        Video number: upore bam theke 1, 2, 3...
      </p>
      <textarea style={{ minHeight: 120 }} value={p.command} onChange={(e) => p.setCommand(e.target.value)} placeholder={EXAMPLES[0]} />
      <div className="row" style={{ marginTop: 6, gap: 6 }}>
        <span className="small muted">Udahoron:</span>
        {EXAMPLES.map((x, i) => <button key={i} className="btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={() => p.setCommand(x)}>{i + 1}</button>)}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <label className="small">Koto ta video (alada alada)</label>
        <input type="number" min={1} max={10} style={{ width: 70 }} value={count} onChange={(e) => setCount(Math.max(1, Math.min(10, +e.target.value || 1)))} />
        {[1, 2, 3, 5].map((q) => <button key={q} className={`btn ${count === q ? "primary" : ""}`} style={{ padding: "6px 12px" }} onClick={() => setCount(q)}>{q}</button>)}
        <button className="btn primary" disabled={!!p.busy || p.rendering || !has || !p.command.trim()} onClick={() => p.run("ugccmd", async () => {
          const r = await api(`ugc/${p.b.id}/command`, { body: { command: p.command, count } });
          await p.onDone();
          p.notify(`${r.queued} ta video banano shuru: ${r.titles.filter(Boolean).join(", ")}`);
        })}>{p.busy === "ugccmd" ? "AI plan korche..." : `Command onujayi ${count} ta banao`}</button>
      </div>
      {!has && <p className="small" style={{ color: "var(--amber)" }}>Age upore video upload korun.</p>}
    </div>
  );
}

function toText(hooks: Any[]) {
  return hooks.map((h) => [h.hook, h.cta, (h.caption || "").replace(/\n/g, " ")].join(" | ")).join("\n");
}
function fromText(text: string, old: Any[]) {
  return text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [hook, cta = "", ...cap] = l.split("|").map((x) => x.trim());
    const prev = old.find((o) => o.hook === hook);
    return { hook, cta, caption: cap.join(" | ") || prev?.caption || hook, angle: prev?.angle || "" };
  });
}
