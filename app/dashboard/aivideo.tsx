"use client";
// AI Video Maker: content likhun -> app puro video banay (Creative, UGC presenter), ba nijer chobi + audio din (Photo)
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
const parse = (s: string, d: Any) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const isVid = (f: string) => /\.(mp4|mov|webm)$/i.test(f);
async function upload(file: File): Promise<string> {
  const fd = new FormData();
  fd.set("file", file);
  return (await api("upload", { form: fd })).file;
}

const MODES = [
  { id: "CREATIVE", title: "Creative video", text: "Ad er moto: protiti scene er AI chobi, motion, voiceover, boro lekha. Kom khoroch." },
  { id: "UGC", title: "UGC video", text: "AI presenter phone er camera r shamne kotha bole, majhe product er cut. fal.ai credit lage." },
  { id: "PHOTO", title: "Photo video", text: "Chobi + audio + prompt din: chobir manush oi audio te kotha bolbe. Caption, logo, music app boshabe." },
];
const MODE_NAME: Record<string, string> = { CREATIVE: "Creative", UGC: "UGC", PHOTO: "Photo" };
const TAKA = 122; // $1 = koto taka (andaj)
const money = (usd: number) => `~$${usd.toFixed(2)} / ${Math.round(usd * TAKA)} taka`;
const EMPTY = {
  content: "", mode: "CREATIVE", language: "Bangla", seconds: 20, aspect: "9:16", voice: "FEMALE", motion: "PHOTO", captions: true, aiLabel: true,
  look: "", presenterFile: "", presenterDesc: "", presenterOk: false, media: [] as string[], music: "",
  audioFile: "", quality: "STORK",
};

function Thumb({ file, onRemove, w = 64, h = 96 }: { file: string; onRemove?: () => void; w?: number; h?: number }) {
  const st = { width: w, height: h, objectFit: "cover" as const, borderRadius: 8, background: "#000", display: "block" };
  return (
    <div style={{ position: "relative" }}>
      {isVid(file) ? <video src={`/api/media/${file}`} muted preload="metadata" style={st} /> : <img src={`/api/media/${file}`} alt="" style={st} />}
      {onRemove && <button className="btn danger" aria-label="Muche felo" style={{ position: "absolute", top: 2, right: 2, padding: "0 6px" }} onClick={onRemove}>✕</button>}
    </div>
  );
}

/** Nijer chobi/clip, presenter, music - notun form ar edit duitai te */
function Extras({ p, f, set, faces }: { p: P; f: Any; set: (x: Any) => void; faces: string[] }) {
  const pick = (files: FileList | null, done: (names: string[]) => void) => {
    const list = Array.from(files || []);
    if (list.length) p.run("aivup", async () => { const n: string[] = []; for (const x of list) n.push(await upload(x)); done(n); }, "Upload hoyeche");
  };
  return (
    <>
      {f.mode === "UGC" && p.me.ai?.fal && (
        <div style={{ marginTop: 12 }}>
          <label>Presenter (ke kotha bolbe)</label>
          <div className="row" style={{ alignItems: "flex-start" }}>
            {f.presenterFile && <Thumb file={f.presenterFile} onRemove={() => set({ presenterFile: "", presenterOk: false })} />}
            <div style={{ flex: 1, minWidth: 240 }}>
              <input value={f.presenterDesc} disabled={!!f.presenterFile} onChange={(e) => set({ presenterDesc: e.target.value })} placeholder="Khali rakhle AI nije banabe. Ba likhun (English): a young teacher with glasses, blue shirt" />
              <div className="row" style={{ marginTop: 6 }}>
                <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Nijer chobi din<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files, ([n]) => set({ presenterFile: n, presenterOk: false }))} /></label>
                {faces.filter((x) => x !== f.presenterFile).slice(0, 5).map((x) => (
                  <button key={x} className="btn" style={{ padding: 2 }} title="Ager presenter abar use koro" onClick={() => set({ presenterFile: x, presenterOk: false })}><img src={`/api/media/${x}`} alt="Ager presenter" style={{ width: 30, height: 40, objectFit: "cover", borderRadius: 6, display: "block" }} /></button>
                ))}
              </div>
              {f.presenterFile && !faces.includes(f.presenterFile) && (
                <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={!!f.presenterOk} onChange={(e) => set({ presenterOk: e.target.checked })} />Chobir manush ti 18+ ar AI video te use korar onumoti diyeche</label>
              )}
            </div>
          </div>
        </div>
      )}
      <div style={{ marginTop: 12 }}>
        <label>Nijer product / app er chobi ba clip (optional, max 12)</label>
        <div className="row">
          {f.media.map((m: string) => <Thumb key={m} file={m} onRemove={() => set({ media: f.media.filter((x: string) => x !== m) })} />)}
          <label className="btn" style={{ width: 64, height: 96, margin: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text)" }}>+ Add<input type="file" accept="image/*,video/*" multiple hidden onChange={(e) => pick(e.target.files, (n) => set({ media: [...f.media, ...n].slice(0, 12) }))} /></label>
        </div>
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <span className="small">Background music: {f.music ? <>✓ ache <a href="#" onClick={(e) => { e.preventDefault(); set({ music: "" }); }}>muche din</a></> : "nai"}</span>
        <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Music upload (mp3)<input type="file" accept="audio/*" hidden onChange={(e) => pick(e.target.files, ([n]) => set({ music: n }))} /></label>
        <span className="small muted">Shudhu nijer/license kora music din.</span>
      </div>
    </>
  );
}

const KEYS = {
  stork: { name: "Stork", field: "storkKey", url: "https://www.stork.ai/dashboard/api", link: "stork.ai > Dashboard > API", pay: "Credit kinte: stork.ai/credits" },
  wavespeed: { name: "WaveSpeed", field: "waveKey", url: "https://wavespeed.ai/accesskey", link: "wavespeed.ai > API Keys", pay: "Age oikhane dollar add korte hobe" },
};
const isStork = (q: string) => q === "STORK" || q === "STORK_PRO";
/** Stork / WaveSpeed API key boshano (Settings ar Photo video duitai te). Key pore ar dekhano hoy na, shudhu shesh 4 ta horof */
export function VideoKey({ p, id }: { p: P; id: keyof typeof KEYS }) {
  const k = KEYS[id];
  const [key, setKey] = useState("");
  const [bal, setBal] = useState<number | null>(null);
  const saved: string = p.me.company[k.field] || "";
  const on = !!p.me.ai?.[id], owner = p.me.user.role === "OWNER";
  const call = (bid: string, fn: () => Promise<Any>, ok: string) => p.run(bid, async () => { const r = await fn(); setBal(r.balance ?? null); setKey(""); await p.loadMe(); }, ok);
  return (
    <div>
      <p className="small" style={{ margin: "0 0 8px" }}>{k.name} (Photo video): <b style={{ color: on ? "var(--lime)" : "var(--red)" }}>{saved ? `key ache (${saved})` : on ? "key ache (.env)" : "key nai"}</b>
        {bal !== null && <> · Balance: <b>${bal.toFixed(2)}</b> ({Math.round(bal * TAKA)} taka)</>}</p>
      {owner ? (
        <div className="row">
          <input type="password" autoComplete="new-password" aria-label={`${k.name} API key`} style={{ flex: 1, minWidth: 220 }} value={key} onChange={(e) => setKey(e.target.value)} placeholder={on ? "Notun key boshale purano ta bodle jabe" : `${k.name} API key ekhane paste korun`} />
          <button className="btn primary" disabled={!!p.busy || !key.trim()} onClick={() => call(`ks${id}`, () => api(id, { body: { key: key.trim() } }), "Key thik ache, save hoyeche")}>{p.busy === `ks${id}` ? "Test hocche..." : "Test kore save"}</button>
          {on && <button className="btn" disabled={!!p.busy} onClick={() => call(`kb${id}`, () => api(id), "Key thik ache")}>Balance dekho</button>}
          {saved && <button className="btn danger" disabled={!!p.busy} onClick={() => confirm(`${k.name} key muche felbo?`) && call(`kd${id}`, () => api(id, { method: "DELETE" }), "Key muche fela hoyeche")}>Muche felo</button>}
        </div>
      ) : <p className="small muted">Shudhu owner key boshate pare.</p>}
      <p className="small muted" style={{ margin: "8px 0 0" }}>Key pabe: <a href={k.url} target="_blank" rel="noreferrer">{k.link}</a>. {k.pay}.</p>
    </div>
  );
}

/** Photo video: chobi + audio + prompt */
function PhotoInputs({ p, f, set, faces }: { p: P; f: Any; set: (x: Any) => void; faces: string[] }) {
  const pick = (files: FileList | null, done: (names: string[]) => void) => {
    const list = Array.from(files || []);
    if (list.length) p.run("aivup", async () => { const n: string[] = []; for (const x of list) n.push(await upload(x)); done(n); }, "Upload hoyeche");
  };
  const talk = f.motion === "AI";
  const maker = isStork(f.quality) ? "stork" : "wavespeed";
  return (
    <>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div>
          <label>1. Chobi</label>
          <div className="row" style={{ alignItems: "flex-start" }}>
            {f.presenterFile && <Thumb file={f.presenterFile} onRemove={() => set({ presenterFile: "", presenterOk: false })} />}
            <label className="btn" style={{ margin: 0, color: "var(--text)" }}>{f.presenterFile ? "Chobi bodlan" : "Chobi upload"}<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files, ([n]) => set({ presenterFile: n, presenterOk: false }))} /></label>
            {faces.filter((x) => x !== f.presenterFile).slice(0, 4).map((x) => (
              <button key={x} className="btn" style={{ padding: 2 }} title="Ager chobi abar use koro" onClick={() => set({ presenterFile: x, presenterOk: false })}><img src={`/api/media/${x}`} alt="Ager chobi" style={{ width: 30, height: 40, objectFit: "cover", borderRadius: 6, display: "block" }} /></button>
            ))}
          </div>
          <div className="small muted" style={{ marginTop: 6 }}>{talk ? "Ekjon manush, mukh porishkar ar shamner dike hole shobcheye valo hoy." : "Product, app, office ba manush - jekono chobi."}</div>
        </div>
        <div>
          <label>2. Audio (max 2 minute)</label>
          {f.audioFile && <audio key={f.audioFile} src={`/api/media/${f.audioFile}`} controls preload="metadata" style={{ width: "100%", marginBottom: 6 }} />}
          <label className="btn" style={{ margin: 0, display: "inline-block", color: "var(--text)" }}>{f.audioFile ? "Audio bodlan" : "Audio upload"}<input type="file" accept="audio/*" hidden onChange={(e) => pick(e.target.files, ([n]) => set({ audioFile: n }))} /></label>
          <div className="small muted" style={{ marginTop: 6 }}>Porishkar awaj din, pichone music chara. Music niche alada dewa jay.</div>
        </div>
      </div>
      {f.presenterFile && !faces.includes(f.presenterFile) && (
        <label className="check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!f.presenterOk} onChange={(e) => set({ presenterOk: e.target.checked })} />Chobi ar awaj er manush 18+ ar ei video te use korar onumoti diyeche (manush na thakleo tik din)</label>
      )}
      {talk && (
        <div style={{ marginTop: 12 }}>
          <label>3. Prompt: kemon kore bolbe (optional, Bangla / Banglish / English)</label>
          <textarea style={{ minHeight: 70 }} maxLength={400} value={f.look} onChange={(e) => set({ look: e.target.value })} placeholder="Jemon: hasimukhe bolbe, halka matha narbe, haat diye bujhabe, camera sthir thakbe" />
          <div className="small muted">Mukher bhab, matha/haat nora ar camera bola jay. Kotha ashbe audio theke; background ar jama chobi te ja ache tai thakbe.</div>
          {isStork(f.quality) && (
            <div className="row" style={{ marginTop: 6 }}>
              <span className="small" style={{ color: "var(--amber)" }}>Stork prompt ney na - shudhu audio shune mukh ar matha norabe. Prompt kaje lagate WaveSpeed lagbe.</span>
              <button className="btn" onClick={() => set({ quality: "FAST" })}>WaveSpeed Fast nin (~27 taka)</button>
            </div>
          )}
        </div>
      )}
      <div className="grid g3" style={{ marginTop: 4 }}>
        <div><label>Video kemon hobe</label><select value={f.motion} onChange={(e) => set({ motion: e.target.value, aiLabel: e.target.value === "AI" })}><option value="AI">Chobir manush kotha bolbe</option><option value="PHOTO">Shudhu zoom / pan (free)</option></select></div>
        {talk && <div><label>Quality (15 second er khoroch)</label><select value={f.quality} onChange={(e) => set({ quality: e.target.value })}><option value="STORK">Stork 720p (~8 taka) - mukh ar matha nore</option><option value="STORK_PRO">Stork Pro 720p (~16 taka) - mukh ar matha nore</option><option value="FAST">WaveSpeed Fast (~27 taka) - haat-shorir o nore</option><option value="480">WaveSpeed 480p (~55 taka)</option><option value="720">WaveSpeed HD 720p (~110 taka)</option></select></div>}
        <div><label>Size</label><select value={f.aspect} onChange={(e) => set({ aspect: e.target.value })}><option value="9:16">Reels / TikTok (9:16)</option><option value="1:1">Square (1:1)</option><option value="16:9">YouTube (16:9)</option></select></div>
        <div><label>Audio r bhasha / caption</label><select value={f.language} onChange={(e) => set({ language: e.target.value })}><option value="Bangla">Bangla</option><option value="Banglish">Bangla audio + Banglish caption</option><option value="English">English</option></select></div>
      </div>
      {talk && !p.me.ai?.[maker] && <div className="card" style={{ background: "var(--panel2)", margin: "12px 0 0" }}><VideoKey key={maker} p={p} id={maker} /></div>}
      {!talk && (
        <div style={{ marginTop: 12 }}>
          <label>Aro chobi (optional, ghuriye ghuriye dekhabe)</label>
          <div className="row">
            {f.media.map((m: string) => <Thumb key={m} file={m} onRemove={() => set({ media: f.media.filter((x: string) => x !== m) })} />)}
            <label className="btn" style={{ width: 64, height: 96, margin: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text)" }}>+ Add<input type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files, (n) => set({ media: [...f.media, ...n].slice(0, 12) }))} /></label>
          </div>
        </div>
      )}
      <div className="row" style={{ marginTop: 10 }}>
        <span className="small">Background music: {f.music ? <>✓ ache <a href="#" onClick={(e) => { e.preventDefault(); set({ music: "" }); }}>muche din</a></> : "nai"}</span>
        <label className="btn" style={{ margin: 0, color: "var(--text)" }}>Music upload (mp3)<input type="file" accept="audio/*" hidden onChange={(e) => pick(e.target.files, ([n]) => set({ music: n }))} /></label>
        <span className="small muted">Shudhu nijer/license kora music din.</span>
      </div>
      <div style={{ marginTop: 10 }}>
        <label className="check"><input type="checkbox" checked={f.captions} onChange={(e) => set({ captions: e.target.checked })} />Caption (audio shune nije likhbe)</label>
        <label className="check"><input type="checkbox" checked={f.aiLabel} onChange={(e) => set({ aiLabel: e.target.checked })} />&quot;AI-generated&quot; chinho</label>
        {talk && !f.aiLabel && <span className="small" style={{ color: "var(--amber)" }}>Facebook/Instagram/TikTok realistic AI video te label chay - post korar shomoy AI label on korben.</span>}
      </div>
    </>
  );
}

function Options({ f, set, fal }: { f: Any; set: (x: Any) => void; fal: boolean }) {
  const Sel = (q: { k: string; label: string; opts: [string, string][] }) => (
    <div><label>{q.label}</label><select value={String(f[q.k])} onChange={(e) => set({ [q.k]: q.k === "seconds" ? +e.target.value : e.target.value })}>{q.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
  );
  return (
    <>
      <div className="grid g3">
        {Sel({ k: "language", label: "Bhasha", opts: [["Bangla", "Bangla"], ["Banglish", "Bangla voice + Banglish lekha"], ["English", "English"]] })}
        {Sel({ k: "seconds", label: "Koto lomba", opts: [["10", "~10 second"], ["15", "~15 second"], ["20", "~20 second"], ["30", "~30 second"], ["45", "~45 second"], ["60", "~60 second"]] })}
        {Sel({ k: "aspect", label: "Size", opts: [["9:16", "Reels / TikTok (9:16)"], ["1:1", "Square (1:1)"], ["16:9", "YouTube (16:9)"]] })}
        {Sel({ k: "voice", label: "Voice", opts: [["FEMALE", "Female"], ["MALE", "Male"], ...(f.mode === "UGC" ? [] : [["NONE", "Nai (shudhu lekha + music)"] as [string, string]])] })}
        {fal && Sel({ k: "motion", label: "Chobir motion", opts: [["PHOTO", "Zoom / pan (free)"], ["AI", "AI motion (fal.ai credit)"]] })}
        <div><label>Chobir style (optional)</label><input value={f.look} onChange={(e) => set({ look: e.target.value })} placeholder="bright, colorful, modern office" /></div>
      </div>
      <div style={{ marginTop: 10 }}>
        <label className="check"><input type="checkbox" checked={f.captions} onChange={(e) => set({ captions: e.target.checked })} />Caption (word by word)</label>
        <label className="check"><input type="checkbox" checked={f.aiLabel} onChange={(e) => set({ aiLabel: e.target.checked })} />&quot;AI-generated&quot; chinho</label>
        {!f.aiLabel && <span className="small" style={{ color: "var(--amber)" }}>Facebook/Instagram/TikTok realistic AI video te label chay - post korar shomoy AI label on korben.</span>}
      </div>
    </>
  );
}

export function AiVideoMaker(p: P) {
  const [list, setList] = useState<Any[]>([]);
  const [open, setOpen] = useState("");
  const [f, setF] = useState<Any>(EMPTY);
  const set = (x: Any) => setF((o: Any) => ({ ...o, ...x }));
  const load = useCallback(async () => { const r = await api("aivideo"); setList(r); return r; }, []);
  useEffect(() => { load().catch((e) => p.notify(`${e.message} - "npx prisma db push" chalano hoyeche to?`, true)); }, [load]); // eslint-disable-line
  const working = list.some((v) => v.status === "RENDERING");
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => load().catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [working, load]);
  const faces: string[] = [...new Set(list.map((v) => v.presenterFile).filter(Boolean))] as string[];

  const create = (go: boolean) => p.run(go ? "aivgo" : "aivscript", async () => {
    const v = await api("aivideo", { body: f });
    setOpen(v.id);
    setF({ ...f, content: "", media: [], presenterOk: false, ...(f.mode === "PHOTO" ? { presenterFile: "", audioFile: "" } : {}) });
    try {
      const s = await api(`aivideo/${v.id}/script`, { body: {} });
      if (go) {
        // khoroch age dekhano: taka lagle ekbar jiggesh kore
        if (s.estimate.total < 0.05 || confirm(`Ei video te andaj ${money(s.estimate.total)} khoroch hobe:\n${s.estimate.items.map((x: Any) => `- ${x.label}: $${x.usd.toFixed(2)}`).join("\n")}\n\nBanabo?`)) await api(`aivideo/${v.id}/render`, { body: {} });
      }
    } finally { await load(); }
  }, go ? undefined : f.mode === "PHOTO" ? "Caption ready - dekhe 'Video banao' chapun" : "Script ready - dekhe 'Video banao' chapun");

  const photo = f.mode === "PHOTO";
  const ready = photo ? !!f.presenterFile && !!f.audioFile && (f.presenterOk || faces.includes(f.presenterFile)) : !!f.content.trim();
  const need = !photo ? [] : [!f.presenterFile && "Chobi upload korun", !f.audioFile && "\"2. Audio\" te kothar audio din (Background music alada jinish)", f.presenterFile && !f.presenterOk && !faces.includes(f.presenterFile) && "Chobir niche onumoti r ghore tik din"].filter(Boolean);
  const wait = photo ? "Audio shunche..." : "Script likhche...";
  // dhoron bodlale oi dhoron er default
  const pickMode = (id: string) => id !== f.mode && set({ mode: id, presenterFile: "", presenterOk: false, media: [], look: "", motion: id === "PHOTO" ? "AI" : "PHOTO", aiLabel: true, ...(id === "UGC" && f.voice === "NONE" ? { voice: "FEMALE" } : {}) });
  return (
    <>
      <div className="top"><h1>AI Video Maker</h1></div>
      <div className="card">
        <div className="grid g3">
          {MODES.map((m) => (
            <button key={m.id} aria-pressed={f.mode === m.id} onClick={() => pickMode(m.id)}
              style={{ textAlign: "left", font: "inherit", color: "var(--text)", cursor: "pointer", padding: 14, borderRadius: 10, background: f.mode === m.id ? "var(--panel2)" : "var(--bg)", border: `1px solid ${f.mode === m.id ? "var(--lime)" : "var(--line)"}` }}>
              <b style={{ color: f.mode === m.id ? "var(--lime)" : undefined }}>{m.title}</b><div className="small muted" style={{ marginTop: 4 }}>{m.id === "UGC" && !p.me.ai?.fal ? "Phone e tola video r moto: bondhu r moto voice-over, apnar nijer clip ba AI chobi. Nijer phone e tola clip dile shobcheye valo hoy." : m.text}</div>
            </button>
          ))}
        </div>
        {photo && <PhotoInputs p={p} f={f} set={set} faces={faces} />}
        {!photo && <><label style={{ marginTop: 14 }}>Apnar content likhun (idea, offer, ba pura script)</label>
        <textarea style={{ minHeight: 140 }} maxLength={5000} value={f.content} onChange={(e) => set({ content: e.target.value })}
          placeholder="Jemon: Amader IELTS app e AI diye speaking practice kora jay, bhul gulo sathe sathe dekhay. Student ra ghore boshei practice korte parbe. Free te shuru kora jay." />
        <Options f={f} set={set} fal={!!p.me.ai?.fal} />
        <Extras p={p} f={f} set={set} faces={faces} /></>}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" disabled={!!p.busy || !ready} onClick={() => create(true)}>{p.busy === "aivgo" ? wait : "Video banao"}</button>
          <button className="btn" disabled={!!p.busy || !ready} onClick={() => create(false)}>{p.busy === "aivscript" ? wait : photo ? "Age caption dekhbo" : "Age script dekhbo"}</button>
        </div>
        {p.busy === "aivup" ? <p className="small muted">Upload hocche...</p> : need.length > 0 && <p className="small" style={{ color: "var(--amber)" }}>Baki ache: {need.join(" · ")}</p>}
      </div>
      {list.map((v) => <VideoCard key={v.id} p={p} v={v} faces={faces} open={open === v.id} toggle={() => setOpen(open === v.id ? "" : v.id)} reload={load} />)}
    </>
  );
}

function VideoCard({ p, v, faces, open, toggle, reload }: { p: P; v: Any; faces: string[]; open: boolean; toggle: () => void; reload: () => Promise<unknown> }) {
  const [post, setPost] = useState({ platform: "FACEBOOK", at: "" });
  const [edit, setEdit] = useState(false);
  const busy = v.status === "RENDERING";
  const script = parse(v.script, null);
  const photo = v.mode === "PHOTO";
  const act = (key: string, fn: () => Promise<unknown>, ok?: string) => p.run(key + v.id, async () => { try { await fn(); } finally { await reload(); } }, ok);
  const cost = v.estimate?.total || 0;
  const render = () => {
    if (cost >= 0.05 && !confirm(`Andaj ${money(cost)} khoroch hobe (${v.estimate.items.map((x: Any) => x.label).join(", ")}). Banabo?`)) return;
    act("aivr", () => api(`aivideo/${v.id}/render`, { body: {} }));
  };
  return (
    <div className="card">
      <div className="row between">
        <div><b>{v.name}</b> <span className={`tag ${v.status === "DONE" ? "PUBLISHED" : busy ? "APPROVED" : v.status === "FAILED" ? "FAILED" : "DRAFT"}`}>{v.status}</span> <span className="small muted">{MODE_NAME[v.mode] || v.mode} · {v.language} · ~{v.seconds}s</span></div>
        <div className="row">
          <button className="btn" onClick={toggle}>{open ? "Bondho" : "Khulun"}</button>
          <button className="btn danger" aria-label="Muche felo" onClick={() => confirm(`"${v.name}" muche felbo?`) && act("aivd", () => api(`aivideo/${v.id}`, { method: "DELETE" }))}>✕</button>
        </div>
      </div>
      {busy && (
        <div style={{ marginTop: 10 }}>
          <div style={{ background: "var(--bg)", borderRadius: 99, height: 10, overflow: "hidden" }}><div style={{ width: `${v.progress}%`, background: "var(--lime)", height: "100%", transition: "width .5s" }} /></div>
          <div className="row between" style={{ marginTop: 6 }}><span className="small">{v.step} (page bondho korleo cholbe)</span><button className="btn danger" onClick={() => act("aivs", () => api(`aivideo/${v.id}/stop`, { body: {} }))}>Thamao</button></div>
        </div>
      )}
      {v.error && <p className="small" style={{ color: "var(--red)" }}>{v.error}</p>}
      {open && (
        <div className="row" style={{ marginTop: 12, alignItems: "flex-start", gap: 16 }}>
          {v.outFile && (
            <div style={{ width: 260 }}>
              <video key={v.outFile} src={`/api/media/${v.outFile}`} controls preload="metadata" style={{ width: "100%", aspectRatio: v.aspect.replace(":", " / "), background: "#000", borderRadius: 10 }} />
              <a className="btn" style={{ display: "inline-block", marginTop: 6 }} href={`/api/media/${v.outFile}?download=1`}>Download</a>
            </div>
          )}
          <div style={{ flex: 1, minWidth: 280 }}>
            {!busy && (
              <div className="row">
                {!script && <button className="btn primary" disabled={!!p.busy} onClick={() => act("aivw", () => api(`aivideo/${v.id}/script`, { body: {} }))}>{p.busy === "aivw" + v.id ? "Likhche..." : photo ? "Caption lekho" : "Script lekho"}</button>}
                {script && <button className="btn primary" disabled={!!p.busy || edit} onClick={render}>{v.outFile ? "Abar banao" : "Video banao"}{cost ? ` (${money(cost)})` : ""}</button>}
                <button className="btn" onClick={() => setEdit(!edit)}>{edit ? "Edit bondho" : photo ? "Caption / setting edit" : "Script / scene edit"}</button>
                {script && <button className="btn" disabled={!!p.busy || edit} onClick={() => confirm(photo ? "Audio shune abar caption likhbo? Apnar edit muche jabe." : "Notun script likhbo? Ekhon ja ache bodle jabe.") && act("aivw", () => api(`aivideo/${v.id}/script`, { body: {} }), photo ? "Notun caption" : "Notun script")}>{photo ? "Abar caption lekho" : "Notun script"}</button>}
              </div>
            )}
            {v.missing && !busy && <p className="small" style={{ color: "var(--amber)" }}>{v.missing}</p>}
            {edit && !busy ? photo ? <PhotoEditor p={p} v={v} faces={faces} done={async () => { await reload(); setEdit(false); }} /> : <Editor p={p} v={v} faces={faces} done={async () => { await reload(); setEdit(false); }} /> : script && photo ? <p className="small">{script.scenes.map((s: Any) => s.caption).join(" ") || "Caption nai"}</p> : script && (
              <ol className="small" style={{ paddingLeft: 18 }}>
                {script.scenes.map((s: Any, i: number) => <li key={i} style={{ marginBottom: 6 }}>{s.headline && <b>{s.headline}: </b>}{s.caption || s.say} <span className="muted">[{s.shot === "presenter" ? "presenter" : s.media ? `nijer chobi ${s.media}` : "AI chobi"}]</span></li>)}
              </ol>
            )}
            {v.status === "DONE" && !edit && (
              <div className="card" style={{ background: "var(--panel2)", margin: "10px 0 0" }}>
                <div className="row">
                  <select aria-label="Platform" style={{ width: 130 }} value={post.platform} onChange={(e) => setPost({ ...post, platform: e.target.value })}><option>FACEBOOK</option><option>INSTAGRAM</option></select>
                  <input aria-label="Post er shomoy" type="datetime-local" style={{ width: 210 }} value={post.at} onChange={(e) => setPost({ ...post, at: e.target.value })} />
                  <button className="btn primary" disabled={!!p.busy} onClick={() => act("aivp", () => api(`aivideo/${v.id}/to-post`, { body: { platform: post.platform, at: post.at ? new Date(post.at).toISOString() : "" } }), post.at ? "Schedule hoyeche - Posts & Schedule e dekhun" : "Draft e gese - Posts & Schedule e dekhun")}>{post.at ? "Schedule koro" : "Draft e rakho"}</button>
                  {v.postId && <span className="small muted">post e gese</span>}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function PhotoEditor({ p, v, faces, done }: { p: P; v: Any; faces: string[]; done: () => Promise<unknown> }) {
  const [f, setF] = useState<Any>({ ...v, media: parse(v.media, []), presenterOk: false });
  const [s, setS] = useState<Any>(parse(v.script, null));
  const set = (x: Any) => setF((o: Any) => ({ ...o, ...x }));
  const line = (i: number, caption: string) => setS({ ...s, scenes: s.scenes.map((c: Any, k: number) => (k === i ? { ...c, caption } : c)) });
  const rewrite = f.audioFile !== v.audioFile || f.language !== v.language;
  const oldTake = parse(v.script, {})?.take || 0;
  const save = () => p.run("aive", async () => {
    const { aspect, motion, quality, language, captions, aiLabel, look, media, music, audioFile, presenterFile, presenterOk } = f;
    await api(`aivideo/${v.id}`, { method: "PATCH", body: { aspect, motion, quality, language, captions, aiLabel, look, media, music, audioFile, ...(presenterFile !== v.presenterFile ? { presenterFile, presenterOk } : {}), ...(s && !rewrite ? { script: s } : {}) } });
    await done();
  }, "Save hoyeche");
  return (
    <div style={{ marginTop: 10 }}>
      <PhotoInputs p={p} f={f} set={set} faces={faces} />
      {rewrite && <p className="small" style={{ color: "var(--amber)" }}>Audio/bhasha bodleche - audio shune notun caption lekha hobe.</p>}
      {s && !rewrite && (<>
        <div className="grid g2">
          <div><label>End card lekha (CTA)</label><input maxLength={40} value={s.cta} onChange={(e) => setS({ ...s, cta: e.target.value })} /></div>
          <div><label>Post caption</label><textarea style={{ minHeight: 60 }} value={s.caption} onChange={(e) => setS({ ...s, caption: e.target.value })} /></div>
        </div>
        {s.scenes.length > 0 && <label>Video r caption (banan bhul thakle thik korun, khali rakhle oi line dekhabe na)</label>}
        {s.scenes.map((c: Any, i: number) => (
          <div key={i} className="row" style={{ marginBottom: 6, flexWrap: "nowrap" }}>
            <span className="small muted" style={{ width: 48 }}>{Number(c.t0).toFixed(1)}s</span>
            <input aria-label={`Caption ${i + 1}`} maxLength={300} value={c.caption} onChange={(e) => line(i, e.target.value)} />
          </div>
        ))}
        {f.motion === "AI" && v.outFile && <label className="check"><input type="checkbox" checked={(s.take || 0) !== oldTake} onChange={(e) => setS({ ...s, take: oldTake + (e.target.checked ? 1 : 0) })} />Mukh nora valo hoy nai - notun kore banao (abar taka lagbe)</label>}
      </>)}
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" disabled={!!p.busy || !f.presenterFile || !f.audioFile} onClick={save}>{p.busy === "aive" ? "Save hocche..." : "Save"}</button></div>
    </div>
  );
}

function Editor({ p, v, faces, done }: { p: P; v: Any; faces: string[]; done: () => Promise<unknown> }) {
  const [f, setF] = useState<Any>({ ...v, media: parse(v.media, []), presenterOk: false });
  const [s, setS] = useState<Any>(parse(v.script, null));
  const [face, setFace] = useState(false);
  const set = (x: Any) => setF((o: Any) => ({ ...o, ...x }));
  const scene = (i: number, x: Any) => setS({ ...s, scenes: s.scenes.map((c: Any, k: number) => (k === i ? { ...c, ...x } : c)) });
  // egulo bodlale AI notun script likhbe
  const rewrite = ["content", "mode", "language", "seconds"].some((k) => f[k] !== v[k]);
  // nijer chobi muchle scene er number thik rakha
  const setExtras = (x: Any) => {
    if (x.media && s) setS({ ...s, scenes: s.scenes.map((c: Any) => ({ ...c, media: c.media ? x.media.indexOf(f.media[c.media - 1]) + 1 : 0 })) });
    set(x);
  };
  const body = () => {
    const { content, mode, language, seconds, aspect, voice, motion, captions, aiLabel, look, presenterDesc, presenterFile, presenterOk, media, music } = f;
    return { content, mode, language, seconds, aspect, voice, motion, captions, aiLabel, look, presenterDesc, media, music, ...(presenterFile !== v.presenterFile ? { presenterFile, presenterOk } : {}), ...(s && !rewrite ? { script: s } : {}) };
  };
  const save = () => p.run("aive", async () => { await api(`aivideo/${v.id}`, { method: "PATCH", body: body() }); await done(); }, "Save hoyeche");
  return (
    <div style={{ marginTop: 10 }}>
      <label>Content</label>
      <textarea value={f.content} onChange={(e) => set({ content: e.target.value })} />
      <Options f={f} set={set} fal={!!p.me.ai?.fal} />
      <Extras p={p} f={f} set={setExtras} faces={[...faces, ...(face ? [f.presenterFile] : [])]} />
      {f.mode === "UGC" && p.me.ai?.fal && !f.presenterFile && (
        <button className="btn" style={{ marginTop: 8 }} disabled={!!p.busy || rewrite} onClick={() => p.run("aivf", async () => {
          await api(`aivideo/${v.id}`, { method: "PATCH", body: { presenterDesc: f.presenterDesc, voice: f.voice, aspect: f.aspect } });
          const r = await api(`aivideo/${v.id}/presenter`, { body: {} });
          v.presenterFile = r.presenterFile; setFace(true); set({ presenterFile: r.presenterFile });
        })}>{p.busy === "aivf" ? "Banacche..." : "AI presenter banao (age dekhe nin)"}</button>
      )}
      {rewrite && <p className="small" style={{ color: "var(--amber)" }}>Content/bhasha/length bodleche - save korar por notun script lekha hobe.</p>}
      {s && !rewrite && (<>
        <div className="grid g2">
          <div><label>End card lekha (CTA)</label><input maxLength={40} value={s.cta} onChange={(e) => setS({ ...s, cta: e.target.value })} /></div>
          <div><label>Post caption</label><textarea style={{ minHeight: 60 }} value={s.caption} onChange={(e) => setS({ ...s, caption: e.target.value })} /></div>
        </div>
        {s.scenes.map((c: Any, i: number) => (
          <div key={i} className="card" style={{ margin: "10px 0 0", background: "var(--panel2)" }}>
            <div className="row between">
              <b className="small">Scene {i + 1}</b>
              <div className="row">
                <select aria-label="Scene e ki dekhabe" style={{ width: 170 }} value={c.shot === "presenter" ? "p" : String(c.media)} onChange={(e) => scene(i, e.target.value === "p" ? { shot: "presenter", media: 0 } : { shot: "visual", media: +e.target.value })}>
                  {f.mode === "UGC" && p.me.ai?.fal && <option value="p">Presenter kotha bole</option>}
                  <option value="0">AI chobi</option>
                  {f.media.map((_: string, k: number) => <option key={k} value={k + 1}>Nijer chobi/clip {k + 1}</option>)}
                </select>
                {s.scenes.length > 1 && <button className="btn danger" aria-label="Scene muche felo" onClick={() => setS({ ...s, scenes: s.scenes.filter((_: Any, k: number) => k !== i) })}>✕</button>}
              </div>
            </div>
            {f.voice !== "NONE" && <><label>Voice bolbe{f.language === "Banglish" ? " (Bangla horof e)" : ""}</label><textarea style={{ minHeight: 50 }} maxLength={300} value={c.say} onChange={(e) => scene(i, { say: e.target.value, ...(f.language !== "Banglish" && c.caption === c.say ? { caption: e.target.value } : {}) })} /></>}
            <div className="grid g2">
              <div><label>Caption</label><input maxLength={300} value={c.caption} onChange={(e) => scene(i, { caption: e.target.value })} /></div>
              <div><label>Boro lekha (optional)</label><input maxLength={60} value={c.headline} onChange={(e) => scene(i, { headline: e.target.value })} /></div>
            </div>
            {c.shot !== "presenter" && !c.media && (<>
              <label>Chobi te ki thakbe (English)</label><textarea style={{ minHeight: 50 }} maxLength={700} value={c.visual} onChange={(e) => scene(i, { visual: e.target.value })} />
              <label className="check"><input type="checkbox" checked={(c.seed || 0) !== (parse(v.script, { scenes: [] }).scenes[i]?.seed || 0)} onChange={(e) => scene(i, { seed: (c.seed || 0) + (e.target.checked ? 1 : -1) })} />Ei scene er notun chobi banao</label>
            </>)}
          </div>
        ))}
        <button className="btn" style={{ marginTop: 10 }} disabled={s.scenes.length >= 16} onClick={() => setS({ ...s, scenes: [...s.scenes, { shot: "visual", say: "", caption: "", headline: "", visual: "", motion: "", media: 0 }] })}>+ Scene</button>
      </>)}
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" disabled={!!p.busy} onClick={save}>{p.busy === "aive" ? "Save hocche..." : "Save"}</button></div>
    </div>
  );
}
