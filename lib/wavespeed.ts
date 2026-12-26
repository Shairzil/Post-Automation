// WaveSpeed (InfiniteTalk): 1 ta chobi + audio -> manush ta oi audio te kotha bole (lip-sync video).
// Chobi/audio WaveSpeed er nijer upload e jay (7 din por nije muche jay) - tai alada storage (R2) lage na.
import { FalJobLost, type FalJob } from "./voice";

const API = "https://api.wavespeed.ai/api/v3";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Settings e boshano company r key; na thakle .env er ta */
export const waveKeyOf = (c: { waveKey?: string | null }) => (c.waveKey || process.env.WAVESPEED_API_KEY || "").trim();

export type Quality = "FAST" | "480" | "720";
/** USD protiti second (wavespeed.ai er dam, Dec 2026). Dam bodlale ekhane bodlaben. */
const RATE: Record<Quality, number> = { FAST: 0.015, "480": 0.03, "720": 0.06 };
export const quality = (q: string): Quality => (q === "FAST" || q === "720" ? q : "480");
export const waveCost = (sec: number, q: string) => Math.max(5, Math.ceil(sec)) * RATE[quality(q)];

const headers = (key: string) => ({ Authorization: `Bearer ${key}` });

function waveError(status: number, text: string) {
  let msg = text;
  try { msg = JSON.parse(text).message || text; } catch { /* lekha */ }
  msg = String(msg).slice(0, 200);
  if (status === 401) return new Error("WaveSpeed key bhul - Settings e thik key boshan");
  if (status === 402 || /balance|credit|insufficient|top.?up/i.test(msg)) return new Error(`WaveSpeed e balance nai - wavespeed.ai > Billing e dollar add korun (${msg})`);
  if (status === 429) return new Error(`WaveSpeed ekhon beshi request nicche na - ektu pore abar cheshta korun (${msg})`);
  return new Error(`WaveSpeed ${status}: ${msg}`);
}

/** Key thik ache kina + koto dollar ache (taka kate na) */
export async function waveBalance(key: string): Promise<number | null> {
  let res = await fetch(`${API}/balance`, { headers: headers(key) });
  if (res.status === 404) res = await fetch(`${API}/account/balance`, { headers: headers(key) });
  const text = await res.text();
  if (res.status === 403) throw waveError(401, text);
  if (!res.ok) throw waveError(res.status, text);
  const b = Number(JSON.parse(text)?.data?.balance ?? NaN);
  return Number.isFinite(b) ? b : null;
}

/** File WaveSpeed e pathay, link ferot dey */
export async function waveUpload(key: string, buf: Buffer, name: string, mime: string): Promise<string> {
  const fd = new FormData();
  fd.set("file", new Blob([new Uint8Array(buf)], { type: mime }), name);
  const res = await fetch(`${API}/media/upload/binary`, { method: "POST", headers: headers(key), body: fd });
  const text = await res.text();
  if (!res.ok) throw waveError(res.status, text);
  const url = JSON.parse(text)?.data?.download_url;
  if (!url) throw new Error("WaveSpeed e file upload hoy nai");
  return url;
}

/** Video banano shuru. Automatic retry nai: ek-i kaj duibar gele duibar taka kate */
export async function waveSubmit(key: string, q: string, input: { image: string; audio: string; prompt: string }): Promise<FalJob> {
  const k = quality(q);
  const model = k === "FAST" ? "infinitetalk-fast" : "infinitetalk";
  const res = await fetch(`${API}/wavespeed-ai/${model}`, {
    method: "POST", headers: { ...headers(key), "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, seed: -1, ...(k === "FAST" ? {} : { resolution: `${k}p` }) }),
  });
  const text = await res.text();
  if (!res.ok) throw waveError(res.status, text);
  const id = JSON.parse(text)?.data?.id;
  if (!id || !/^[\w-]+$/.test(id)) throw new Error("WaveSpeed theke bhul uttor");
  const url = `${API}/predictions/${id}/result`;
  return { status_url: url, response_url: url };
}

/** Shesh howa porjonto opekkha. "Thamao" chaple theme jay, kintu kaj ta oikhane cholte thake - pore abar dhora jay */
export async function waveWait(key: string, job: FalJob, alive: () => Promise<void>, timeoutMs: number): Promise<{ video: { url: string } }> {
  const end = Date.now() + timeoutMs;
  let bad = 0;
  while (Date.now() < end) {
    await alive();
    let res: Response, text: string;
    try {
      res = await fetch(job.status_url, { headers: headers(key) });
      text = await res.text();
    } catch (e: any) {
      if (++bad > 10) throw new Error(`WaveSpeed e connect hocche na: ${e.message}`);
      await sleep(5000);
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new FalJobLost("WaveSpeed e ei kaj ar nai");
    if (res.status === 401 || res.status === 402) throw waveError(res.status, text);
    if (res.ok) {
      bad = 0;
      const d = JSON.parse(text)?.data || {};
      if (d.status === "completed") {
        const url = d.outputs?.[0];
        if (typeof url !== "string") throw new FalJobLost("WaveSpeed video dey nai");
        return { video: { url } };
      }
      if (["failed", "cancelled", "timeout", "deleted"].includes(d.status)) throw new FalJobLost(`WaveSpeed video banate pare nai: ${String(d.error || d.status).slice(0, 200)}`);
    } else if (++bad > 20) throw waveError(res.status, text);
    await sleep(4000);
  }
  throw new Error("WaveSpeed onek shomoy nicche - ektu pore abar 'Video banao' chapun (kaj ta oikhane cholche, abar taka katbe na)");
}
