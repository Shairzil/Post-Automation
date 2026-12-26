// Audio -> lekha + shomoy (Groq Whisper). Photo video er caption er jonno.
export type Line = { t0: number; t1: number; text: string };
type Stamp = { start: number; end: number };

const clean = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
const tidy = (s: unknown) => clean(s).replace(/\s+([,.!?।])/g, "$1");

/** Whisper er uttor -> chhoto chhoto line (max 7 word, ~3.5 second) */
export function toLines(r: any, dur: number): Line[] {
  const segs = (Array.isArray(r?.segments) ? r.segments : []).filter((s: any) => clean(s.text) && !(s.no_speech_prob > 0.8 && s.avg_logprob < -1)) as (Stamp & { text: string })[];
  const words = (Array.isArray(r?.words) ? r.words : []).filter((w: any) => clean(w.word)) as (Stamp & { word: string })[];
  const flat = (s: string) => s.replace(/[\s,.!?।"'-]/g, "");
  // Bangla horof majhe majhe word e bhenge ashe - tokhon word er shomoy na niye puro segment er shomoy nei
  const ok = words.length > 0 && !words.some((w) => w.word.includes("\ufffd")) && flat(words.map((w) => w.word).join("")) === flat(clean(r.text));
  const toks: (Stamp & { w: string })[] = ok
    ? words.map((w) => ({ w: clean(w.word), start: w.start, end: w.end }))
    : segs.flatMap((s) => {
        const ws = clean(s.text).split(" "), all = ws.reduce((t, w) => t + w.length + 1, 0);
        let at = s.start;
        return ws.map((w) => { const len = ((w.length + 1) / all) * (s.end - s.start); const x = { w, start: at, end: at + len }; at += len; return x; });
      });
  const out: Line[] = [];
  let cur: typeof toks = [];
  const flush = () => { if (cur.length) out.push({ t0: cur[0].start, t1: cur[cur.length - 1].end, text: tidy(cur.map((x) => x.w).join(" ")) }); cur = []; };
  for (const k of toks) {
    const last = cur[cur.length - 1];
    if (last && (cur.length >= 7 || k.start - last.end > 0.6 || k.end - cur[0].start > 3.5)) flush();
    cur.push(k);
    if (/[.!?।]$/.test(k.w)) flush();
  }
  flush();
  // audio er baire na jay, ar ekta line onno tar upor na uthe
  return out
    .map((l, i) => {
      const t0 = Math.max(0, Math.min(dur, l.t0)), next = Math.min(dur, out[i + 1]?.t0 ?? dur);
      const r2 = (x: number) => Math.round(x * 100) / 100;
      return { ...l, t0: r2(t0), t1: r2(Math.max(t0, Math.min(next, l.t1 + 0.35))) };
    })
    .filter((l) => l.t1 - l.t0 > 0.05);
}

export async function transcribe(mp3: Buffer, dur: number, language: string, hint: string): Promise<Line[]> {
  const key = (process.env.GROQ_API_KEY || "").trim();
  if (!key) throw new Error("Caption er jonno .env e GROQ_API_KEY din (ba Caption tik tule din)");
  let last = "";
  for (let i = 0; i < 3; i++) {
    const fd = new FormData();
    fd.set("file", new Blob([new Uint8Array(mp3)], { type: "audio/mpeg" }), "voice.mp3");
    fd.set("model", process.env.GROQ_WHISPER_MODEL || "whisper-large-v3");
    fd.set("language", language === "English" ? "en" : "bn");
    fd.set("response_format", "verbose_json");
    fd.set("temperature", "0");
    if (hint) fd.set("prompt", hint.slice(0, 200));
    fd.append("timestamp_granularities[]", "word");
    fd.append("timestamp_granularities[]", "segment");
    try {
      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
      const text = await res.text();
      if (res.ok) return toLines(JSON.parse(text), dur);
      if (res.status === 401) throw new Error("Groq key bhul (.env check korun)");
      last = `Groq Whisper ${res.status}: ${text.slice(0, 200)}`;
      if (res.status < 500 && res.status !== 429) break;
    } catch (e: any) {
      if (/key bhul/.test(e.message)) throw e;
      last = `Groq Whisper: ${e.message}`;
    }
    await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
  }
  throw new Error(last);
}
