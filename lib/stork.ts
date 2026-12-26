// Stork.ai: 1 ta chobi + audio -> mukh/matha nore, thot mile (haat/shorir nore na). WaveSpeed er cheye shosta.
// Chobi/audio Stork er nijer upload e jay (24 ghonta por muche jay).
import { randomUUID } from "crypto";
import { FalJobLost, type FalJob } from "./voice";

const API = "https://api.stork.ai/api/v1";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const isStork = (q: string) => q === "STORK" || q === "STORK_PRO";
/** Settings e boshano company r key; na thakle .env er ta */
export const storkKeyOf = (c: { storkKey?: string | null }) => (c.storkKey || process.env.STORK_API_KEY || "").trim();
/** USD, 720p (stork.ai er dam, Dec 2026): protita shuru howa 10 second dhore bill, kom kore 5 cent */
export const storkCost = (sec: number, q: string) => Math.max(0.05, (Math.ceil(sec / 10) * 10 * (q === "STORK_PRO" ? 0.4 : 0.2)) / 60);

const headers = (key: string) => ({ Authorization: `Bearer ${key}` });

function storkError(status: number, text: string) {
  let msg = text, code = "";
  try { const e = JSON.parse(text).error; msg = e?.message || (typeof e === "string" ? e : text); code = e?.code || ""; } catch { /* lekha */ }
  msg = String(msg).slice(0, 200);
  if (status === 401) return new Error("Stork key bhul - Settings e thik key boshan");
  if (status === 402 || code === "insufficient_credits") return new Error(`Stork e credit nai - stork.ai/credits e credit kinun (${msg})`);
  if (status === 429) return new Error(`Stork ekhon beshi request nicche na - ektu pore abar cheshta korun (${msg})`);
  return new Error(`Stork ${status}: ${msg}`);
}

/** Key thik ache kina + koto dollar ache (taka kate na) */
export async function storkBalance(key: string): Promise<number | null> {
  const res = await fetch(`${API}/talking-photo/estimate`, { method: "POST", headers: { ...headers(key), "Content-Type": "application/json" }, body: JSON.stringify({ seconds: 10, quality: "standard", resolution: "720p" }) });
  const text = await res.text();
  if (!res.ok) throw storkError(res.status === 403 ? 401 : res.status, text);
  const b = Number(JSON.parse(text)?.balance_credits ?? NaN);
  return Number.isFinite(b) ? b / 100 : null; // 1 credit = 1 cent
}

export async function storkUpload(key: string, buf: Buffer, mime: string): Promise<string> {
  const res = await fetch(`${API}/uploads`, { method: "POST", headers: { ...headers(key), "Content-Type": mime }, body: new Uint8Array(buf) });
  const text = await res.text();
  if (!res.ok) throw storkError(res.status, text);
  const url = JSON.parse(text)?.url;
  if (!url) throw new Error("Stork e file upload hoy nai");
  return url;
}

/** Video banano shuru. Net kete gele ek-i Idempotency-Key diye abar - tai duibar taka kate na */
export async function storkSubmit(key: string, q: string, input: { image: string; audio: string }): Promise<FalJob> {
  const init = {
    method: "POST", headers: { ...headers(key), "Content-Type": "application/json", "Idempotency-Key": randomUUID() },
    body: JSON.stringify({ image_url: input.image, audio_url: input.audio, quality: q === "STORK_PRO" ? "pro" : "standard", resolution: "720p", aspect_ratio: "original" }),
  };
  let res: Response | undefined, text = "";
  for (let i = 0; ; i++) {
    try { res = await fetch(`${API}/talking-photo`, init); text = await res.text(); break; } catch (e: any) {
      if (i >= 2) throw new Error(`Stork e connect hocche na: ${e.message}`);
      await sleep(3000);
    }
  }
  if (!res.ok) throw storkError(res.status, text);
  const id = JSON.parse(text)?.id;
  if (!id) throw new Error("Stork theke bhul uttor");
  const url = `${API}/talking-photo?id=${encodeURIComponent(id)}`;
  return { status_url: url, response_url: url };
}

/** Shesh howa porjonto opekkha. "Thamao" chaple theme jay, kaj ta oikhane cholte thake - pore abar dhora jay */
export async function storkWait(key: string, job: FalJob, alive: () => Promise<void>, timeoutMs: number): Promise<{ video: { url: string } }> {
  const end = Date.now() + timeoutMs;
  let bad = 0;
  while (Date.now() < end) {
    await alive();
    let res: Response, text: string;
    try {
      res = await fetch(job.status_url, { headers: headers(key) });
      text = await res.text();
    } catch (e: any) {
      if (++bad > 10) throw new Error(`Stork e connect hocche na: ${e.message}`);
      await sleep(5000);
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new FalJobLost("Stork e ei kaj ar nai");
    if (res.status === 401) throw storkError(res.status, text);
    if (res.ok) {
      bad = 0;
      const d = JSON.parse(text);
      if (d.status === "succeeded") {
        if (typeof d.video_url !== "string") throw new FalJobLost("Stork video dey nai");
        return { video: { url: d.video_url } };
      }
      if (d.status === "failed") throw new FalJobLost(`Stork video banate pare nai (credit ferot ashe): ${String(d.error?.message || d.error || "karon bole nai").slice(0, 200)}`);
    } else if (++bad > 20) throw storkError(res.status, text);
    await sleep(4000);
  }
  throw new Error("Stork onek shomoy nicche - ektu pore abar 'Video banao' chapun (kaj ta oikhane cholche, abar taka katbe na)");
}
