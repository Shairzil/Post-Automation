// AI voice (TTS). Free: Azure Speech (mashe 5 lakh character) ba Gemini TTS free tier. fal.ai shudhu USE_FAL="true" hole.
import { falOn } from "./ai";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const has = (k: string) => !!(process.env[k] || "").trim();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type TtsProvider = "azure" | "gemini" | "fal";
export type Gender = "FEMALE" | "MALE";

/** Kon kon voice provider cheshta korbe (age jeta, oita age) */
export function ttsProviders(): TtsProvider[] {
  const all = (["azure", "gemini", "fal"] as const).filter((p) => (p === "azure" ? has("AZURE_SPEECH_KEY") && has("AZURE_SPEECH_REGION") : p === "gemini" ? has("GEMINI_API_KEY") : falOn()));
  const pref = (process.env.TTS_PROVIDER || "").toLowerCase().trim();
  return [...all].sort((a, b) => (a === pref ? -1 : 0) - (b === pref ? -1 : 0));
}

// ---------------- fal.ai queue (lomba kaj: avatar, image-to-video) ----------------
export type FalJob = { status_url: string; response_url: string };

const falHeaders = () => ({ Authorization: `Key ${process.env.FAL_KEY}`, "Content-Type": "application/json" });

function falError(status: number, text: string) {
  if (status === 401) return new Error("fal.ai key bhul (.env e FAL_KEY check korun)");
  if (status === 402 || status === 403 || /balance|credit|insufficient|locked/i.test(text)) return new Error(`fal.ai e credit nai ba access nai - fal.ai > Billing e credit add korun (${text.slice(0, 160)})`);
  return new Error(`fal.ai ${status}: ${text.slice(0, 300)}`);
}

/** Je kaj ar pawa jabe na (fail/expire) - notun kore submit korte hobe */
export class FalJobLost extends Error {}

export async function falSubmit(model: string, input: unknown): Promise<FalJob> {
  if (!has("FAL_KEY")) throw new Error(".env e FAL_KEY din (fal.ai > Dashboard > Keys)");
  // submit e automatic retry nai: ek-i kaj duibar gele duibar taka kate
  const res = await fetch(`https://queue.fal.run/${model}`, { method: "POST", headers: falHeaders(), body: JSON.stringify(input) });
  const text = await res.text();
  if (!res.ok) throw falError(res.status, text);
  const d = JSON.parse(text);
  if (!d.status_url || !d.response_url) throw new Error("fal.ai theke bhul uttor");
  return { status_url: d.status_url, response_url: d.response_url };
}

/** Kaj shesh howa porjonto opekkha. alive() false hole theme jay (kaj fal e cholte thake, pore abar dhora jay) */
export async function falWait(job: FalJob, alive: () => Promise<void>, timeoutMs = 25 * 60_000): Promise<any> {
  const end = Date.now() + timeoutMs;
  let netFail = 0;
  while (Date.now() < end) {
    await alive();
    let res: Response, text: string;
    try {
      res = await fetch(job.status_url, { headers: falHeaders() });
      text = await res.text();
      netFail = 0;
    } catch (e: any) {
      if (++netFail > 10) throw new Error(`fal.ai e connect hocche na: ${e.message}`);
      await sleep(5000);
      continue;
    }
    if (res.status === 404 || res.status === 410) throw new FalJobLost("fal.ai te ei kaj ar nai");
    if (res.status === 401 || res.status === 402 || res.status === 403) throw falError(res.status, text);
    if (res.ok) {
      const s = JSON.parse(text);
      if (s.status === "COMPLETED") {
        const r = await fetch(job.response_url, { headers: falHeaders() });
        const body = await r.text();
        if (r.ok) return JSON.parse(body);
        if (r.status >= 500 || r.status === 429) { await sleep(5000); continue; }
        throw new FalJobLost(falError(r.status, body).message);
      }
    }
    await sleep(4000);
  }
  throw new Error("fal.ai onek shomoy nicche - ektu pore abar 'Video banao' chapun (kaj ta oikhane cholche, abar taka katbe na)");
}

export async function download(url: string): Promise<Buffer> {
  let last = "";
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return Buffer.from(await r.arrayBuffer());
      last = String(r.status);
    } catch (e: any) { last = e.message; }
    await sleep(2000 * (i + 1));
  }
  throw new Error(`File download hoy nai (${last})`);
}

// ---------------- Voice ----------------
/** 16-bit mono PCM -> WAV */
export function wav(pcm: Buffer, rate: number) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

// Protita model er free limit alada - ekta shesh hole porer ta
const GEMINI_TTS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"];
const gemini = { skip: new Map<string, number>(), shape: new Map<string, 0 | 1>() };

async function geminiTts(text: string, gender: Gender, tone: string): Promise<Buffer> {
  const voice = gender === "MALE" ? process.env.GEMINI_VOICE_MALE || "Puck" : process.env.GEMINI_VOICE_FEMALE || "Aoede";
  const own = (process.env.GEMINI_TTS_MODEL || "").trim();
  const models = [...new Set([own, ...GEMINI_TTS].filter(Boolean))].filter((m) => (gemini.skip.get(m) || 0) < Date.now());
  let last = "Gemini voice er free limit shesh - kichukkhon pore ba kal abar cheshta korun";
  for (const model of models) {
    let shape: 0 | 1 = gemini.shape.get(model) ?? (/gemini-(2|3\.1)/.test(model) ? 1 : 0);
    let swapped = false;
    // 3.8 model "text" er shob kichu pore shonay - tai dhoron (style) alada field e. Purono model e nirdesh ar lekha porishkar alada kora.
    const verbatim = /gemini-(3\.[5-9]|[4-9])/.test(model);
    const part = verbatim
      ? { text, speech_metadata: { style: tone } }
      : { text: `Read ONLY the transcript below aloud, exactly once. Do not read these instructions.\nStyle: ${tone}\n\n#### TRANSCRIPT\n${text}` };
    for (let i = 0; i < 4; i++) {
      const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
        method: "POST", headers: { "x-goog-api-key": String(process.env.GEMINI_API_KEY), "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [part] }],
          // notun model "voice", purono model "prebuiltVoiceConfig" ney - 400 hole onno ta cheshta
          generationConfig: { responseModalities: ["AUDIO"], maxOutputTokens: Math.round(maxSec(text) * 25 * 2 + 100), speechConfig: { voiceConfig: shape ? { prebuiltVoiceConfig: { voiceName: voice } } : { voice } } },
        }),
      });
      const body = await res.text();
      if (res.ok) {
        const part = (JSON.parse(body)?.candidates?.[0]?.content?.parts || []).map((p: any) => p.inlineData || p.inline_data).find((d: any) => d?.data);
        if (part) {
          gemini.shape.set(model, shape);
          const buf = Buffer.from(part.data, "base64");
          if (buf.subarray(0, 4).toString("latin1") === "RIFF") return buf;
          return wav(buf, Number(String(part.mimeType || part.mime_type || "").match(/rate=(\d+)/)?.[1]) || 24000);
        }
        last = "Gemini voice dey nai";
        await sleep(2000);
        continue;
      }
      last = `Gemini voice ${res.status}: ${body.replace(/\s+/g, " ").slice(0, 200)}`;
      if (/API_KEY_INVALID|API key not valid/i.test(body)) throw new Error("Gemini key bhul (.env e GEMINI_API_KEY)");
      if (res.status === 400 && !swapped) { swapped = true; shape = shape ? 0 : 1; continue; }
      if (res.status === 429) {
        // minute er limit hole opekkha, diner limit (ba free limit 0) hole porer model
        const wait = Number(body.match(/"retryDelay":\s*"(\d+)/)?.[1]) || 0;
        if (wait && wait <= 65 && i < 3 && !/PerDay|limit: 0/i.test(body)) { await sleep((wait + 1) * 1000); continue; }
        gemini.skip.set(model, Date.now() + 3600_000);
        break;
      }
      if (res.status < 500) break;
      await sleep(3000 * (i + 1));
    }
  }
  throw new Error(last);
}

/** Microsoft Azure Speech - ashol Bangladeshi Bangla voice (Nabanita / Pradeep), free F0 plan */
async function azureTts(text: string, gender: Gender, language: string, ugc: boolean): Promise<Buffer> {
  const en = language === "English", male = gender === "MALE";
  const voice = en ? (male ? "en-US-GuyNeural" : "en-US-JennyNeural") : male ? "bn-BD-PradeepNeural" : "bn-BD-NabanitaNeural";
  const safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const region = String(process.env.AZURE_SPEECH_REGION).toLowerCase().replace(/[^a-z0-9]/g, "");
  let last = "";
  for (let i = 0; i < 4; i++) {
    let res: Response;
    try {
      res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": String(process.env.AZURE_SPEECH_KEY).trim(), "Content-Type": "application/ssml+xml",
          "X-Microsoft-OutputFormat": "raw-24khz-16bit-mono-pcm", "User-Agent": "haeli-x-marketing",
        },
        body: `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${en ? "en-US" : "bn-BD"}'><voice name='${voice}'><prosody rate='${ugc ? "+8%" : "+4%"}'>${safe}</prosody></voice></speak>`,
      });
    } catch (e: any) {
      last = `Azure voice e connect hoy nai (AZURE_SPEECH_REGION "${region}" thik ache?): ${e.message}`;
      await sleep(2000);
      continue;
    }
    if (res.ok) {
      const pcm = Buffer.from(await res.arrayBuffer());
      if (pcm.length > 2000) return wav(pcm, 24000);
      last = "Azure voice khali eshche";
    } else {
      if (res.status === 401 || res.status === 403) throw new Error("Azure Speech key ba region bhul (.env e AZURE_SPEECH_KEY, AZURE_SPEECH_REGION)");
      last = `Azure voice ${res.status}: ${(await res.text()).slice(0, 160)}`;
      if (res.status < 500 && res.status !== 429) break;
    }
    await sleep(3000 * (i + 1));
  }
  throw new Error(last);
}

async function falTts(text: string, gender: Gender, language: string): Promise<Buffer> {
  const model = process.env.FAL_TTS_MODEL || "fal-ai/elevenlabs/tts/eleven-v3";
  const voice = gender === "MALE" ? process.env.FAL_VOICE_MALE || "Liam" : process.env.FAL_VOICE_FEMALE || "Sarah";
  const res = await fetch(`https://fal.run/${model}`, {
    method: "POST", headers: falHeaders(),
    body: JSON.stringify({ text, voice, stability: 0.5, language_code: language === "English" ? "en" : "bn" }),
  });
  const body = await res.text();
  if (!res.ok) throw falError(res.status, body);
  const url = JSON.parse(body)?.audio?.url;
  if (!url) throw new Error("fal.ai voice dey nai");
  return download(url);
}

/** Ei lekha porte shorbochcho koto second laga uchit (er beshi = model ek-i kotha duibar boleche ba onno kichu poreche) */
const maxSec = (text: string) => [...text.normalize("NFC")].filter((c) => /[\p{L}\p{N}]/u.test(c)).length / 6.5 + 1.2;

/** 16-bit mono WAV e ashol kothar shomoy (age-pore khali bade) */
export function spokenSec(b: Buffer) {
  if (b.subarray(0, 4).toString("latin1") !== "RIFF") return 0;
  const rate = b.readUInt32LE(24), at = b.indexOf("data") + 8, win = Math.round(rate / 50);
  const lv: number[] = [];
  for (let o = at; o + win * 2 <= b.length; o += win * 2) {
    let q = 0;
    for (let i = 0; i < win; i++) { const x = b.readInt16LE(o + i * 2); q += x * x; }
    lv.push(Math.sqrt(q / win));
  }
  const lim = Math.max(100, Math.max(0, ...lv) * 0.03);
  return Math.max(0, lv.findLastIndex((x) => x > lim) - lv.findIndex((x) => x > lim) + 1) / 50;
}

async function geminiCareful(text: string, gender: Gender, tone: string) {
  let best: Buffer | null = null, len = Infinity;
  for (let k = 0; k < 3; k++) {
    let b: Buffer;
    try { b = await geminiTts(text, gender, tone); } catch (e) { if (best) break; throw e; }
    const s = spokenSec(b);
    if (s > 0.3 && s < len) { best = b; len = s; }
    if (len <= maxSec(text)) break;
  }
  if (!best) throw new Error("Gemini voice khali eshche");
  return best;
}

export function speak(provider: TtsProvider, text: string, gender: Gender, language: string, ugc: boolean) {
  if (provider === "azure") return azureTts(text, gender, language, ugc);
  if (provider === "fal") return falTts(text, gender, language);
  const accent = language === "English" ? "" : ", natural Bangladeshi (Dhaka) accent";
  return geminiCareful(text, gender, (ugc ? "casual and friendly, like talking to a friend" : "warm, confident and conversational") + accent);
}
