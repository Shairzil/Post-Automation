// AI Video Maker: apni shudhu content likhen, baki shob app kore
//  CREATIVE: script -> protiti scene er chobi (ba nijer chobi/clip) -> motion -> voice -> caption -> end card
//  UGC: AI presenter (ba nijer chobi, onumoti shoho) camera r shamne kotha bole + majhe product/scene er cut
//  PHOTO: nijer chobi + nijer audio -> chobir manush oi audio te kotha bole (Stork / WaveSpeed), ba chobi te zoom/pan (free)
// Protiti voice/chobi/clip "assets" e joma thake: abar banale ba fail hole ager gulo te notun kore taka kate na.
import { createHash } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import type { AiVideo, Company } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON, falOn, generateImage, imageMode, mediaMime, readMedia, safeMediaName, saveMedia, uploadDir } from "./ai";
import { log } from "./agents";
import { cleanLogo, loadFonts } from "./template";
import { transcribe } from "./transcribe";
import { probe, run } from "./ugc";
import { isStork, storkCost, storkKeyOf, storkSubmit, storkUpload, storkWait } from "./stork";
import { download, falSubmit, falWait, FalJobLost, speak, ttsProviders, wav, type FalJob, type Gender, type TtsProvider } from "./voice";
import { waveCost, waveKeyOf, waveSubmit, waveUpload, waveWait } from "./wavespeed";

export type Scene = {
  shot: "presenter" | "visual";
  say: string;      // voice ja bolbe (Bangla/Banglish hole Bangla horof e)
  caption: string;  // screen er lekha
  headline: string; // boro lekha (optional)
  visual: string;   // chobir English prompt
  motion: string;   // AI motion er English prompt
  media: number;    // 0 = AI chobi, 1..n = nijer upload kora chobi/clip
  seed?: number;    // "notun chobi" chaple bare
  t0?: number;      // PHOTO: audio er kon second theke kon second
  t1?: number;
};
export type Script = { title: string; caption: string; cta: string; scenes: Scene[]; take?: number };
type Asset = { file?: string; job?: FalJob; dur?: number };
type Assets = Record<string, Asset>;

const FPS = 30;
const END_SEC = 2.6;
export const PHOTO_MAX_SEC = 120;
export const SIZES: Record<string, [number, number]> = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] };
const AVATAR_MODEL = () => process.env.FAL_AVATAR_MODEL || "fal-ai/kling-video/ai-avatar/v2/standard";
const I2V_MODEL = () => process.env.FAL_I2V_MODEL || "fal-ai/bytedance/seedance/v1/pro/fast/image-to-video";
const parse = <T,>(s: string, d: T): T => { try { return (JSON.parse(s) as T) ?? d; } catch { return d; } };
const isVideo = (f: string) => mediaMime(f).startsWith("video/");
const full = (f: string) => path.join(uploadDir(), safeMediaName(f));
const hash = (...x: unknown[]) => createHash("sha1").update(JSON.stringify(x)).digest("hex").slice(0, 16);
const accentOf = (c: Company) =>
  (c.brandColors.match(/#[0-9a-fA-F]{6}/g) || []).find((x) => parseInt(x.slice(1, 3), 16) + parseInt(x.slice(3, 5), 16) + parseInt(x.slice(5, 7), 16) > 300) || "#B6F23C";

// ---------------- Script ----------------
const str = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/** PHOTO: scene = caption er ekta line, shomoy shoho. Khali hole caption chara video */
function cleanPhotoScript(raw: any): Script {
  const sec = (x: unknown) => Math.max(0, Math.min(PHOTO_MAX_SEC, Number(x) || 0));
  const scenes = (Array.isArray(raw?.scenes) ? raw.scenes : []).slice(0, 200).map((s: any) => ({
    shot: "visual", say: str(s.say, 300), caption: str(s.caption, 300), headline: "", visual: "", motion: "", media: 0, t0: sec(s.t0), t1: sec(s.t1),
  } as Scene)).filter((s: Scene) => s.caption && s.t1! > s.t0!);
  return { title: str(raw?.title, 80), caption: String(raw?.caption ?? "").trim().slice(0, 1500), cta: str(raw?.cta, 40), scenes, take: Math.max(0, Math.round(Number(raw?.take) || 0)) };
}

export function cleanScript(raw: any, mode: string, mediaCount: number): Script {
  if (mode === "PHOTO") return cleanPhotoScript(raw);
  const scenes: Scene[] = (Array.isArray(raw?.scenes) ? raw.scenes : []).slice(0, 16).map((s: any) => ({
    shot: mode === "UGC" && s.shot === "presenter" ? "presenter" : "visual",
    say: str(s.say, 300), caption: str(s.caption, 300) || str(s.say, 300), headline: str(s.headline, 60),
    visual: str(s.visual, 700), motion: str(s.motion, 300),
    media: Math.max(0, Math.min(mediaCount, Math.round(Number(s.media) || 0))),
    seed: Math.max(0, Math.round(Number(s.seed) || 0)),
  } as Scene)).filter((s: Scene) => s.say || s.caption || s.headline);
  if (!scenes.length) throw new Error("Script e kono scene nai - abar cheshta korun");
  // fal.ai chara kotha bola AI presenter hoy na: UGC = phone-style voice-over
  if (!falOn()) for (const s of scenes) s.shot = "visual";
  else if (mode === "UGC" && !scenes.some((s) => s.shot === "presenter")) scenes[0].shot = "presenter";
  return { title: str(raw?.title, 80), caption: String(raw?.caption ?? "").trim().slice(0, 1500), cta: str(raw?.cta, 40), scenes };
}

/** PHOTO: audio shune caption (Whisper), tarpor banan thik kora + post caption (Groq) */
async function writePhotoScript(v: AiVideo, c: Company): Promise<Script> {
  const tmp = path.join(uploadDir(), ".ugc-tmp", `tr-${v.id}`);
  await fs.mkdir(tmp, { recursive: true });
  let lines: Awaited<ReturnType<typeof transcribe>> = [];
  try {
    const mp3 = path.join(tmp, "a.mp3");
    await run(["-y", "-hide_banner", "-i", full(v.audioFile), "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", mp3]);
    lines = await transcribe(await fs.readFile(mp3), (await probe(mp3)).dur, v.language, c.name);
  } catch (e) {
    if (v.captions) throw e; // caption na chaile lekha chara o video hoy
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
  const old = parse<Script | null>(v.script, null);
  const script: Script = {
    title: "", caption: "", cta: "", take: old?.take || 0,
    scenes: lines.map((l) => ({ shot: "visual", say: l.text, caption: l.text, headline: "", visual: "", motion: "", media: 0, t0: l.t0, t1: l.t1 })),
  };
  if (!lines.length && !v.content.trim()) return cleanPhotoScript(script);
  try {
    const r = await chatJSON<any>(
      `Tumi video caption editor. "lines" holo audio theke machine er lekha - banan bhul thakte pare.
- "lines": thik ${lines.length} ta line, ek-i order e. ${v.language === "Banglish" ? "Protiti line Roman horof e (Banglish) lekho." : "Shudhu banan thik koro."} Notun kotha jog, bad, ba ortho bodlano JABE NA.
- "title", "caption" (social post, 2-4 line + 4-6 hashtag), "cta" (max 5 word): shudhu audio/content e ja bola hoyeche ta theke. Dam, result, guarantee banabe na. Bhasha: ${v.language}.`,
      `Company: ${c.name} (${c.industry}). Offer: ${c.offer}
User er note: ${v.content.slice(0, 1500) || "nai"}
lines: ${JSON.stringify(lines.map((l) => l.text))}
JSON: {"title":"","caption":"","cta":"","lines":["..."]}`,
      0.2
    );
    script.title = r.title; script.caption = r.caption; script.cta = r.cta;
    // line shonkha na mille Whisper er lekha-i thake (shomoy jate na shore)
    if (Array.isArray(r.lines) && r.lines.length === lines.length) script.scenes.forEach((s, i) => { s.caption = str(r.lines[i], 300) || s.caption; });
  } catch { /* AI na paileo Whisper er lekha diye video hobe */ }
  return cleanPhotoScript(script);
}

export async function writeScript(v: AiVideo, c: Company): Promise<Script> {
  if (v.mode === "PHOTO") return writePhotoScript(v, c);
  const media = parse<string[]>(v.media, []);
  const ugc = v.mode === "UGC", talk = ugc && falOn();
  const words = Math.round(v.seconds * (v.language === "English" ? 2.5 : 2.2));
  const n = Math.max(3, Math.min(14, Math.round(v.seconds / (talk ? 4.5 : 3.5))));
  const lang = {
    Bangla: `"say" ar "caption" duitai shohoj, kothito Bangla, Bangla horof e (hubohu ek-i lekha). "headline", "cta" o Bangla horof e.`,
    Banglish: `"say" Bangla horof e (voice thik uchcharon korar jonno), ar "caption" oi ek-i kotha Roman horof e (Banglish). "headline", "cta" o Banglish.`,
    English: `"say" ar "caption" simple spoken English (exactly the same text). "headline", "cta" o English.`,
  }[v.language] || "";
  const r = await chatJSON<any>(
    `Tumi ekjon senior short-video creative director (Reels/TikTok ad). User er content theke puro video script banao.
Niyom:
- User er content er tottho, dam, tarikh, nam hubohu rakhbe. Ja content ba company tottho te nai (dam, result, guarantee, sonkhya, review) ta BANABE NA.
- Content jodi already pura script hoy, oi kotha gulo-i rakho, shudhu scene e bhag koro.
- Prothom scene: 2 second e thamanor moto hook. Shesh scene: porishkar CTA.
- "say" hobe mukher bhasha, jemon dokane bondhu ke bole. Boi/newspaper er bhasha na. Kharap: "ইনভেন্টরি এখন স্মার্ট, সফলতা বাড়ে". Bhalo: "স্টকের হিসাব নিয়ে আর চিন্তা নেই।" Protiti line purno bakyo, ager line er shathe golpo r moto jora.
- Ek-i kotha ba line duibar likhbe na. Company r nam shorbochcho 2 bar.
- Protiti scene er "say" chhoto: 5-14 word. Shongkha/short form kothay likho (jemon "7.5" -> "শাড়ে সাত").
- "visual" English e, ekta chobir detailed prompt: ke/ki, kothay, alo, camera angle. Kono lekha/logo/UI text chobi te thakbe na. Shob scene e ek-i color mood ar ek-i charitro (bornona protibar likhe dao).
- "motion" English e, 1 line: subject ar camera ki vabe norbe.
- ${lang}
${ugc && !talk ? `- Eta UGC-style voice-over: keu ekjon phone e video kore bondhu r moto golpo kore bolche, tar mukh dekha jay na. Shob shot "visual". "visual" e: haat e phone, desk, ghor, product use kora, pichon theke manush, POV angle - shadharon phone e tola chobir moto. Upload kora clip/chobi thakle jotota shombhob oigula use koro.
- Awaj ta AI, shotti customer NA: "ami use korechi", "amar score 8" - emon mithya experience/testimonial likhbe na. Bodole dorshok er shomossha, tothyo, ar kivabe kaj kore bolo.
- "headline" shudhu prothom scene e, 2-5 word, baki te "".` : ugc ? `- Eta UGC-style: ekjon AI presenter phone er camera r shamne bondhu r moto kotha bole. shot "presenter" = mukh dekha jay, "visual" = presenter er awaj cholbe kintu screen e product/scene. Prothom ar shesh scene presenter, majhe 40-60% visual.
- Presenter ekjon AI, shotti customer NA: "ami use korechi", "amar score 8 hoyeche", "amar jibon bodle gese" - emon mithya experience ba testimonial likhbe na. Bodole dorshok er shomossha ("Apnar o ki...?"), tothyo, ar kivabe kaj kore bolo.` : `- Shob scene shot "visual". "headline" 2-5 word er boro lekha, shudhu 2-4 ta important scene e, baki te "".`}`,
    `Company: ${c.name} (${c.industry}). Offer: ${c.offer}. Audience: ${c.audience}. Voice: ${c.brandVoice}
Company tottho: ${c.faq.slice(0, 1200)}
Chobir style: ${v.look || c.visualStyle}
Nijer upload kora chobi/clip: ${media.length ? media.map((m, i) => `${i + 1} = ${isVideo(m) ? "video clip" : "chobi"}`).join(", ") + ` (product/app/office). Je scene e product ba app dekhano dorkar, shekhane "media" te number dao; protita ontoto ekbar use koro. Baki te 0.` : `nai - shob "media" 0`}

USER ER CONTENT:
"""${v.content.slice(0, 5000)}"""

Mot ~${v.seconds} second = shob "say" mile ~${words} word, ${n} ta scene.
JSON: {"title":"video er chhoto nam","caption":"social post caption 2-4 line + 4-6 hashtag","cta":"end card er lekha, max 5 word","scenes":[{"shot":"${talk ? "presenter|visual" : "visual"}","say":"","caption":"","headline":"","visual":"","motion":"","media":0}]}`,
    0.7
  );
  return cleanScript(r, v.mode, media.length);
}

// ---------------- Khoroch er andaj (USD) ----------------
const say2sec = (s: Scene, lang: string) => Math.max(1.6, (s.say || s.caption).split(/\s+/).length / (lang === "English" ? 2.5 : 2.2));
export function estimate(v: AiVideo) {
  const script = parse<Script | null>(v.script, null);
  const media = parse<string[]>(v.media, []);
  const assets = parse<Assets>(v.assets, {});
  const items: { label: string; usd: number }[] = [];
  if (v.mode === "PHOTO") {
    const have = assets[talkKey(v, script?.take)];
    const usd = v.motion === "AI" && !have?.file && !have?.job ? (isStork(v.quality) ? storkCost : waveCost)(v.seconds, v.quality) : 0;
    if (usd) items.push({ label: `Chobi kotha bolbe ~${v.seconds}s (${isStork(v.quality) ? "Stork" : "WaveSpeed"})`, usd });
    return { items, total: Math.ceil(usd * 100) / 100 };
  }
  const scenes = script?.scenes || [];
  let avatar = 0, i2v = 0, img = 0, chars = 0;
  scenes.forEach((s) => {
    const sec = say2sec(s, v.language);
    if (v.voice !== "NONE" && !ttsProviders().some((p) => assets[voiceKey(v, s, p)]?.file)) chars += s.say.length;
    if (s.shot === "presenter") {
      if (!Object.keys(assets).some((k) => k.startsWith(`avatar:${avatarHash(v, s)}`))) avatar += Math.max(2.2, sec);
      return;
    }
    if (media[s.media - 1]) return;
    if (!assets[imgKey(v, s)]?.file) img++;
    if (v.motion === "AI" && falOn() && !assets[i2vKey(v, s)]) i2v += Math.max(3, Math.ceil(sec));
  });
  if (v.mode === "UGC" && falOn() && !v.presenterFile) img++;
  if (avatar) items.push({ label: `AI presenter ~${Math.round(avatar)}s`, usd: avatar * 0.0562 });
  if (i2v) items.push({ label: `AI motion ~${i2v}s`, usd: i2v * 0.022 });
  if (chars) items.push({ label: ttsProviders()[0] === "fal" ? "Voice" : "Voice (free limit)", usd: ttsProviders()[0] === "fal" ? (chars / 1000) * 0.1 : 0 });
  if (img) items.push({ label: `${img} ta AI chobi${imageMode() === "cloudflare" ? " (free)" : ""}`, usd: imageMode() === "fal" ? img * 0.04 : 0 });
  return { items, total: Math.round(items.reduce((t, x) => t + x.usd, 0) * 100) / 100 };
}

/** Banano shuru korar age: dorkari key/onumoti ache kina */
export function missing(v: AiVideo, c: { waveKey?: string | null; storkKey?: string | null }): string {
  if (v.mode === "PHOTO") {
    if (!v.presenterFile) return "Chobi upload korun";
    if (!v.audioFile) return "Audio upload korun";
    if (v.motion === "AI" && !(isStork(v.quality) ? storkKeyOf(c) : waveKeyOf(c))) return `Chobi ke kotha bolate Settings e ${isStork(v.quality) ? "Stork" : "WaveSpeed"} API key boshan - ba "Shudhu zoom / pan" bachun, oita free`;
    if (v.captions && !(process.env.GROQ_API_KEY || "").trim()) return "Caption er jonno .env e GROQ_API_KEY din - ba Caption tik tule din";
    return "";
  }
  if (v.mode === "UGC" && v.voice === "NONE") return "UGC video te voice lage - Female ba Male din";
  if (v.voice !== "NONE" && !ttsProviders().length) return "Free voice er jonno .env e AZURE_SPEECH_KEY + AZURE_SPEECH_REGION (ba GEMINI_API_KEY) din - ba Voice 'Nai' din";
  if (!imageMode() && parse<Script | null>(v.script, null)?.scenes.some((s) => s.shot === "visual" && !s.media)) return "Free chobir jonno .env e CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN din";
  return "";
}

// ---------------- Asset key (ek-i jinish duibar banano hoy na) ----------------
const voiceKey = (v: AiVideo, s: Scene, p: TtsProvider) => `voice:${hash("v2", p, process.env[`GEMINI_VOICE_${v.voice}`] || "", v.voice, v.language, v.mode, s.say)}`;
const imgKey = (v: AiVideo, s: Scene) => `img:${hash(s.visual || s.caption, v.look, v.aspect, s.seed || 0)}`;
const i2vKey = (v: AiVideo, s: Scene) => `i2v:${hash(imgKey(v, s), s.motion)}`;
const avatarHash = (v: AiVideo, s: Scene) => hash(v.presenterFile, s.say, v.voice, v.language, s.seed || 0);

const talkKey = (v: AiVideo, take = 0) => `talk:${hash(v.presenterFile, v.audioFile, v.aspect, v.quality, take, ...(v.look.trim() && !isStork(v.quality) ? [v.look.trim()] : []))}`;

class Stopped extends Error {}

type Job = { v: AiVideo; c: Company; script: Script; media: string[]; assets: Assets; used: Set<string>; tmp: string; W: number; H: number };

const alive = async (id: string) => {
  const s = await prisma.aiVideo.findUnique({ where: { id }, select: { status: true } });
  if (s?.status !== "RENDERING") throw new Stopped();
};
const step = (id: string, text: string, progress: number) => prisma.aiVideo.updateMany({ where: { id, status: "RENDERING" }, data: { step: text, progress } });

// asset lekha ek ekta kore (parallel kaj e jate hariye na jay)
let writeChain: Promise<unknown> = Promise.resolve();
function putAsset(j: Job, key: string, a: Asset) {
  j.assets[key] = a;
  const p = writeChain.then(() => prisma.aiVideo.updateMany({ where: { id: j.v.id }, data: { assets: JSON.stringify(j.assets) } }));
  writeChain = p.catch(() => {});
  return p;
}
async function cached(j: Job, key: string) {
  j.used.add(key);
  const f = j.assets[key]?.file;
  if (!f) return "";
  try { await fs.access(full(f)); return f; } catch { return ""; }
}

type VideoApi = { submit: (model: string, input: any) => Promise<FalJob>; wait: (job: FalJob, alive: () => Promise<void>) => Promise<any> };
const FAL: VideoApi = { submit: falSubmit, wait: falWait };

/** fal/WaveSpeed er lomba kaj: job URL joma rakhe, tai app restart/stop holeo ek-i kaj e duibar taka kate na */
async function falVideo(j: Job, key: string, model: string, input: () => Promise<unknown>, api: VideoApi = FAL) {
  const have = await cached(j, key);
  if (have) return have;
  let job = j.assets[key]?.job;
  for (let round = 0; ; round++) {
    const resumed = !!job;
    if (!job) {
      await alive(j.v.id);
      const body = await input();
      await alive(j.v.id);
      job = await api.submit(model, body);
      await putAsset(j, key, { job });
    }
    try {
      const out = await api.wait(job, () => alive(j.v.id));
      const url = out?.video?.url;
      if (!url) throw new FalJobLost("AI video ashe nai");
      const file = await saveMedia(await download(url), "mp4");
      await putAsset(j, key, { file });
      return file;
    } catch (e) {
      if (!(e instanceof FalJobLost)) throw e;
      await putAsset(j, key, {});
      job = undefined;
      if (!resumed || round) throw e; // purono kaj hariye gele shudhu ekbar notun kore
    }
  }
}

/** Koyekta kaj ek sathe (max `limit`). Ekta fail korle notun ar shuru hoy na, cholti gulo shesh hote dey */
async function pool<T>(items: T[], limit: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0, err: unknown;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && !err) {
      const i = next++;
      try { await fn(items[i], i); } catch (e) { err ??= e; }
    }
  }));
  if (err) throw err;
}

// ---------------- 1. Voice ----------------
const RATE = 44100;
/** Age-pore khali awaj kata + shob scene er volume shoman (16-bit mono PCM) */
export function tidyVoice(b: Buffer): Buffer | null {
  const win = Math.round(RATE * 0.02), n = Math.floor(b.length / 2 / win);
  const rms: number[] = [];
  for (let k = 0; k < n; k++) {
    let q = 0;
    for (let i = 0; i < win; i++) { const x = b.readInt16LE((k * win + i) * 2) / 32768; q += x * x; }
    rms.push(Math.sqrt(q / win));
  }
  const loud = Math.max(0, ...rms);
  if (loud < 0.003) return null;
  const on = (r: number) => r > Math.max(0.003, loud * 0.03);
  const first = Math.max(0, rms.findIndex(on) - 3), last = Math.min(n - 1, rms.findLastIndex(on) + 5);
  const out = Buffer.from(b.subarray(first * win * 2, (last + 1) * win * 2));
  if (out.length / 2 / RATE < 0.3) return null;
  const voiced = rms.filter((r) => r > loud * 0.1);
  let peak = 0;
  for (let i = 0; i < out.length; i += 2) peak = Math.max(peak, Math.abs(out.readInt16LE(i)) / 32768);
  const gain = Math.min(0.14 / Math.sqrt(voiced.reduce((t, r) => t + r * r, 0) / voiced.length), 0.95 / peak, 12);
  for (let i = 0; i < out.length; i += 2) out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out.readInt16LE(i) * gain))), i);
  return out;
}
async function makeVoices(j: Job): Promise<{ wavs: string[]; durs: number[] }> {
  const { v, script } = j;
  const wavs: string[] = [], durs: number[] = [];
  if (v.voice === "NONE") {
    for (const s of script.scenes) { wavs.push(""); durs.push(Math.max(2, Math.min(7, (s.caption || s.headline).split(/\s+/).length / 2.4 + 0.6))); }
    return { wavs, durs };
  }
  const providers = ttsProviders();
  let raw: string[] = [], ok = false;
  const errs: string[] = [];
  for (const p of providers) {
    // ek video te ek-i voice: majhkhane fail hole puro ta onno provider e
    raw = new Array(script.scenes.length).fill("");
    try {
      await pool(script.scenes, p === "gemini" ? 1 : 2, async (s, i) => {
        if (!s.say) return;
        const key = voiceKey(v, s, p);
        let f = await cached(j, key);
        if (!f) {
          await alive(v.id);
          const buf = await speak(p, s.say, v.voice as Gender, v.language, v.mode === "UGC");
          f = await saveMedia(buf, buf.subarray(0, 4).toString("latin1") === "RIFF" ? "wav" : "mp3");
          await putAsset(j, key, { file: f });
        }
        raw[i] = f;
      });
      ok = true;
      break;
    } catch (e) {
      if (e instanceof Stopped) throw e;
      errs.push(String((e as Error)?.message || e));
    }
  }
  if (!ok) throw new Error(errs.join(" | "));
  for (let i = 0; i < raw.length; i++) {
    const s = script.scenes[i];
    const min = s.shot === "presenter" ? 2.2 : 1.4;
    if (!raw[i]) { wavs.push(""); durs.push(Math.max(min, 2)); continue; }
    // age-pore khali awaj kata, shoman volume, sheshe ektu nishshash
    const pcm = path.join(j.tmp, `t${i}.pcm`), out = path.join(j.tmp, `v${i}.wav`);
    await run(["-y", "-hide_banner", "-i", full(raw[i]), "-vn", "-ac", "1", "-ar", String(RATE), "-f", "s16le", pcm]);
    const voice = tidyVoice(await fs.readFile(pcm));
    if (!voice) throw new Error(`Scene ${i + 1} er voice khali eshche - abar "Video banao" chapun`);
    const d = Math.ceil(Math.max(min, voice.length / 2 / RATE + 0.18) * FPS) / FPS;
    await fs.writeFile(out, wav(Buffer.concat([voice, Buffer.alloc(Math.max(0, Math.round(d * RATE) * 2 - voice.length))]), RATE));
    wavs.push(out); durs.push(d);
  }
  return { wavs, durs };
}

// ---------------- 2. Chobi / presenter ----------------
async function jpegCover(file: string, w: number, h: number) {
  const sharp = (await import("sharp")).default;
  return sharp(await readMedia(file)).rotate().resize(w, h, { fit: "cover", position: "attention" }).flatten({ background: "#fff" }).jpeg({ quality: 90 }).toBuffer();
}
const jpegUri = async (file: string, w: number, h: number) => `data:image/jpeg;base64,${(await jpegCover(file, w, h)).toString("base64")}`;

async function sceneImage(j: Job, s: Scene) {
  const key = imgKey(j.v, s);
  const have = await cached(j, key);
  if (have) return have;
  await alive(j.v.id);
  const orient = j.v.aspect === "9:16" ? "vertical 9:16 composition" : j.v.aspect === "16:9" ? "wide 16:9 composition" : "square composition";
  const img = await generateImage(
    `${s.visual || s.caption}. Style: ${j.v.look || j.c.visualStyle}. ${j.v.mode === "UGC" ? "Looks like a real, candid smartphone photo, natural light." : "Premium commercial photography, cinematic light, high detail."} ${orient}, main subject in the center, clean area in the lower third. Bangladeshi context if people appear, adults only. No text, no letters, no logo, no watermark.`,
    { aspectRatio: j.v.aspect }
  );
  const f = await saveMedia(img.buffer, img.ext);
  await putAsset(j, key, { file: f });
  return f;
}

/** Presenter er chobi na dile AI ekjon kalponik manush banay */
export async function makePresenter(v: AiVideo): Promise<string> {
  const who = v.presenterDesc || (v.voice === "MALE" ? "a friendly Bangladeshi man in his late twenties, casual shirt" : "a friendly Bangladeshi woman in her late twenties, simple modern outfit");
  const img = await generateImage(
    `Realistic smartphone selfie-video frame of a fictional adult person (25+ years old): ${who}. Looking straight into the camera, mouth relaxed, face fully visible and centered, head and shoulders framing, hands out of frame, natural window light, cozy real room background slightly out of focus, natural skin texture, not a celebrity, not a real identifiable person. ${v.aspect} composition. No text, no phone visible, no logo, no watermark.`,
    { aspectRatio: v.aspect }
  );
  return saveMedia(img.buffer, img.ext);
}

type Visual = { file: string; kind: "image" | "own" | "video" | "avatar" };

async function makeVisuals(j: Job, wavs: string[], durs: number[]): Promise<Visual[]> {
  const { v, script, media, W, H } = j;
  const out: Visual[] = new Array(script.scenes.length);
  let done = 0;
  const [pw, ph] = [Math.round((W * 2) / 3 / 2) * 2, Math.round((H * 2) / 3 / 2) * 2]; // 720p
  const portrait = script.scenes.some((s) => s.shot === "presenter") ? await jpegUri(v.presenterFile, pw, ph) : "";
  await pool(script.scenes, 3, async (s, i) => {
    if (s.shot === "presenter") {
      const key = `avatar:${avatarHash(v, s)}:${hash(await fs.readFile(wavs[i]).then((b) => createHash("sha1").update(b).digest("hex")))}`;
      const file = await falVideo(j, key, AVATAR_MODEL(), async () => {
        const mp3 = path.join(j.tmp, `a${i}.mp3`);
        await run(["-y", "-hide_banner", "-i", wavs[i], "-b:a", "128k", mp3]);
        return {
          image_url: portrait, audio_url: `data:audio/mpeg;base64,${(await fs.readFile(mp3)).toString("base64")}`,
          prompt: "A person talking naturally to the phone camera, friendly expression, small natural head movement, handheld selfie video, no text on screen",
        };
      });
      out[i] = { file, kind: "avatar" };
    } else if (media[s.media - 1]) {
      const f = media[s.media - 1];
      out[i] = { file: f, kind: isVideo(f) ? "video" : "own" };
    } else {
      const img = await sceneImage(j, s);
      if (v.motion === "AI" && falOn()) {
        const file = await falVideo(j, i2vKey(v, s), I2V_MODEL(), async () => ({
          image_url: await jpegUri(img, pw, ph), prompt: `${s.motion || "slow cinematic push-in, subtle natural movement"}. No text appears.`,
          duration: String(Math.max(3, Math.min(12, Math.ceil(durs[i])))), resolution: "720p", aspect_ratio: v.aspect,
        }));
        out[i] = { file, kind: "video" };
      } else out[i] = { file: img, kind: "image" };
    }
    done++;
    await step(v.id, `Chobi/clip: ${done}/${script.scenes.length} ready`, 25 + Math.round((done / script.scenes.length) * 45));
  });
  return out;
}

// ---------------- 3. Protiti scene -> clip ----------------
const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-r", String(FPS)];

async function sceneClip(j: Job, vis: Visual, dur: number, i: number, takeNo: number) {
  const { W, H } = j;
  const out = path.join(j.tmp, `s${i}.mp4`);
  const frames = Math.round(dur * FPS);
  const cover = (w: number, h: number) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
  if (vis.kind === "video" || vis.kind === "avatar") {
    // presenter er protita porer take e ektu zoom (UGC jump cut)
    const z = vis.kind === "avatar" && takeNo % 2 ? 1.14 : 1;
    const loop = vis.kind === "video" ? ["-stream_loop", "-1"] : [];
    const zoom = z > 1 ? `,scale=${Math.round((W * z) / 2) * 2}:${Math.round((H * z) / 2) * 2},crop=${W}:${H}:(iw-ow)/2:(ih-oh)/3` : "";
    await run(["-y", "-hide_banner", ...loop, "-i", full(vis.file), "-an", "-vf", `fps=${FPS},${cover(W, H)}${zoom},tpad=stop_mode=clone:stop_duration=30`, "-frames:v", String(frames), ...enc, out]);
    return out;
  }
  const sharp = (await import("sharp")).default;
  const still = path.join(j.tmp, `p${i}.jpg`);
  const src = await sharp(await readMedia(vis.file)).rotate().toBuffer();
  const [bw, bh] = [W * 2, H * 2]; // 2x: dhire zoom e chobi kapa bondho
  if (vis.kind === "own") {
    // nijer screenshot/product: kata porbe na - pechone blur
    const m = await sharp(src).metadata();
    const ratio = (m.width || 1) / (m.height || 1) / (W / H);
    if (ratio > 0.85 && ratio < 1.18) await sharp(src).resize(bw, bh, { fit: "cover" }).flatten({ background: "#fff" }).jpeg({ quality: 92 }).toFile(still);
    else {
      const bg = await sharp(src).flatten({ background: "#fff" }).resize(Math.round(bw / 8), Math.round(bh / 8), { fit: "cover" }).blur(14).modulate({ brightness: 0.55 }).png().toBuffer();
      const fg = await sharp(src).resize(Math.round(bw * 0.88), Math.round(bh * 0.66), { fit: "inside" }).png().toBuffer();
      const fm = await sharp(fg).metadata();
      await sharp(await sharp(bg).resize(bw, bh, { fit: "fill" }).toBuffer()).composite([{ input: fg, left: Math.round((bw - fm.width!) / 2), top: Math.round((bh - fm.height!) * 0.42) }]).jpeg({ quality: 92 }).toFile(still);
    }
  } else await sharp(src).resize(bw, bh, { fit: "cover", position: "attention" }).jpeg({ quality: 92 }).toFile(still);
  const t = `(on/${Math.max(1, frames - 1)})`;
  const c = "iw/2-(iw/zoom/2)", m = "ih/2-(ih/zoom/2)";
  const moves = vis.kind === "own"
    ? [`z='1+0.06*${t}':x='${c}':y='${m}'`, `z='1.06-0.06*${t}':x='${c}':y='${m}'`]
    : [
        `z='1+0.16*${t}':x='${c}':y='${m}'`,
        `z='1.14':x='(iw-iw/zoom)*${t}':y='${m}'`,
        `z='1.18-0.16*${t}':x='${c}':y='${m}'`,
        `z='1.14':x='(iw-iw/zoom)*(1-${t})':y='${m}'`,
        `z='1.14':x='${c}':y='(ih-ih/zoom)*(1-${t})'`,
      ];
  await run(["-y", "-hide_banner", "-i", still, "-vf", `zoompan=${moves[i % moves.length]}:d=${frames}:s=${W}x${H}:fps=${FPS},setsar=1`, "-frames:v", String(frames), ...enc, out]);
  return out;
}

async function endClip(j: Job) {
  const { W, H, c } = j;
  const out = path.join(j.tmp, "end.mp4");
  const sharp = (await import("sharp")).default;
  const card = path.join(j.tmp, "end.png");
  const layers: { input: Buffer; left: number; top: number }[] = [];
  if (c.logoFile) {
    const raw = await readMedia(c.logoFile).catch(() => null);
    const logo = raw && ((await cleanLogo(raw).catch(() => null)) || raw);
    if (logo) {
      const l = await sharp(logo).resize(Math.round(W * 0.5), Math.round(H * 0.16), { fit: "inside" }).png().toBuffer().catch(() => null);
      if (l) { const m = await sharp(l).metadata(); layers.push({ input: l, left: Math.round((W - m.width!) / 2), top: Math.round(H * 0.34 - m.height! / 2) }); }
    }
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: "#0B0D10" } }).composite(layers).png().toFile(card);
  await run(["-y", "-hide_banner", "-loop", "1", "-framerate", String(FPS), "-i", card, "-vf", "fade=t=in:d=0.25", "-frames:v", String(Math.round(END_SEC * FPS)), ...enc, out]);
  return { file: out, hasLogo: layers.length > 0 };
}

// ---------------- 4. Caption (ASS: Bangla juktakkhor thik ashe) ----------------
const ts = (s: number) => { const c = Math.max(0, Math.round(s * 100)); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, "0")}:${String(Math.floor(c / 100) % 60).padStart(2, "0")}.${String(c % 100).padStart(2, "0")}`; };
const assText = (s: string) => s.replace(/[{}\\]/g, "").replace(/\s+/g, " ").trim();
const assColor = (hex: string) => `&H00${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}`.toUpperCase();
const glyphs = (s: string) => [...s.normalize("NFC")].filter((ch) => !/\p{M}/u.test(ch)).length;

/** Lekha ke 2-4 word er tukra (ek tukra = screen e ek bar) */
export function chunkWords(text: string, maxLen: number) {
  const out: string[][] = [];
  let cur: string[] = [];
  for (const w of assText(text).split(" ").filter(Boolean)) {
    if (cur.length && (cur.length >= 4 || glyphs([...cur, w].join(" ")) > maxLen)) { out.push(cur); cur = []; }
    cur.push(w);
    if (/[.!?।,]$/.test(w) && cur.length > 1) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
}

export function buildAss(o: {
  W: number; H: number; scenes: Scene[]; durs: number[]; voiced: boolean; captions: boolean; aiLabel: boolean; accent: string; brand: string; cta: string; hasLogo: boolean; website: string;
  total: number; // end card er age mot second
}) {
  const { W, H } = o;
  const u = Math.min(W, H) / 1080;
  const ac = assColor(o.accent), white = "&H00FFFFFF";
  const st = (name: string, size: number, color: string, outline: number, align: number, mv: number, box = false) =>
    `Style: ${name},Noto Sans Bengali,${Math.round(size * u)},${color},${color},${box ? ac : "&H00000000"},${box ? ac : "&H80000000"},-1,0,0,0,100,100,0,0,${box ? 3 : 1},${Math.round(outline * u)},${box ? 0 : Math.round(3 * u)},${align},${Math.round(70 * u)},${Math.round(70 * u)},${mv},1`;
  const L: string[] = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${W}`, `PlayResY: ${H}`, "WrapStyle: 0", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    st("Cap", 104, white, 7, 2, Math.round(H * (H > W ? 0.24 : 0.1))),
    st("Head", 140, ac, 8, 8, Math.round(H * (H > W ? 0.13 : 0.08))),
    st("Label", 36, white, 2, 9, Math.round(H * (H > W ? 0.06 : 0.04))),
    st("Brand", 92, white, 0, 5, 0), st("Cta", 72, "&H00100D0B", 26, 5, 0, true), st("Web", 40, "&H00B0B0B0", 0, 5, 0), "",
    "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
  ];
  const ev = (layer: number, a: number, b: number, style: string, text: string) => { if (b - a > 0.02) L.push(`Dialogue: ${layer},${ts(a)},${ts(b)},${style},,0,0,0,,${text}`); };
  let t = 0;
  o.scenes.forEach((s, i) => {
    // PHOTO: line er nijer shomoy ache (Whisper)
    const timed = s.t1 !== undefined;
    if (timed) t = s.t0!;
    const d = timed ? s.t1! - s.t0! : o.durs[i];
    if (s.headline) ev(1, t + 0.05, t + d, "Head", `{\\fscx60\\fscy60\\t(0,160,\\fscx106\\fscy106)\\t(160,260,\\fscx100\\fscy100)\\fad(60,80)}${assText(s.headline)}`);
    if (o.captions && s.caption) {
      const chunks = chunkWords(s.caption, W > H ? 30 : 18);
      const weight = (w: string) => glyphs(w) + 1.5 + (/[.!?।]$/.test(w) ? 3 : /,$/.test(w) ? 1.5 : 0);
      const all = chunks.flat().reduce((x, w) => x + weight(w), 0) || 1;
      const talk = o.voiced ? Math.max(0.5, d - 0.18) : d;
      let at = t;
      chunks.forEach((ch, ci) => {
        const len = (ch.reduce((x, w) => x + weight(w), 0) / all) * talk;
        const end = ci === chunks.length - 1 ? t + d : at + len;
        let wt = at;
        ch.forEach((w, wi) => {
          const we = wi === ch.length - 1 ? end : wt + (weight(w) / all) * talk;
          const pop = wi === 0 ? "{\\fscx82\\fscy82\\t(0,90,\\fscx100\\fscy100)}" : "";
          ev(2, wt, we, "Cap", pop + (o.voiced ? ch.map((x, k) => (k === wi ? `{\\c${ac}&}${x}{\\c${white}&}` : x)).join(" ") : ch.join(" ")));
          wt = we;
        });
        at = end;
      });
    }
    t += d;
  });
  t = o.total;
  if (o.aiLabel) ev(3, 0, t, "Label", "{\\alpha&H40&}AI-generated");
  const mid = (y: number) => `\\pos(${W / 2},${Math.round(H * y)})`;
  ev(1, t + 0.1, t + END_SEC, "Brand", `{${mid(o.hasLogo ? 0.49 : 0.4)}\\fad(200,0)}${assText(o.brand)}`);
  if (o.cta) ev(1, t + 0.3, t + END_SEC, "Cta", `{${mid(0.62)}\\fscx70\\fscy70\\t(0,180,\\fscx104\\fscy104)\\t(180,280,\\fscx100\\fscy100)}${assText(o.cta)}`);
  if (o.website) ev(1, t + 0.5, t + END_SEC, "Web", `{${mid(0.74)}\\fad(200,0)}${assText(o.website.replace(/^https?:\/\//, "").replace(/\/$/, ""))}`);
  return L.join("\n") + "\n";
}

// ---------------- 5. Shob jora ----------------
async function assemble(j: Job, clips: string[], wavs: string[], durs: number[], hasLogo: boolean) {
  const { v, c, tmp } = j;
  const total = durs.reduce((a, b) => a + b, 0) + END_SEC;
  await loadFonts(); // uploads/.fonts e font namay
  const font = path.join(uploadDir(), ".fonts", "NotoSansBengali-700.ttf");
  await fs.mkdir(path.join(tmp, "fonts"), { recursive: true });
  await fs.copyFile(font, path.join(tmp, "fonts", "b.ttf")).catch(() => { throw new Error("Caption er font namano jay nai - internet check kore abar cheshta korun"); });
  await fs.writeFile(path.join(tmp, "c.ass"), buildAss({
    W: j.W, H: j.H, scenes: j.script.scenes, durs, voiced: v.voice !== "NONE", captions: v.captions, aiLabel: v.aiLabel, accent: accentOf(c), brand: c.name, cta: j.script.cta, hasLogo, website: c.website, total: total - END_SEC,
  }), "utf8");
  await fs.writeFile(path.join(tmp, "v.txt"), clips.map((x) => `file '${path.basename(x)}'`).join("\n"));
  const args = ["-y", "-hide_banner", "-f", "concat", "-safe", "0", "-i", "v.txt"];
  const f: string[] = ["[0:v]ass=c.ass:fontsdir=fonts[v]"];
  // protiti scene er awaj thik oi scene er length e
  let n = 1;
  const parts: string[] = [];
  durs.forEach((d, i) => {
    if (wavs[i]) { args.push("-i", path.basename(wavs[i])); f.push(`[${n}:a]aformat=sample_rates=44100:channel_layouts=stereo,atrim=0:${d.toFixed(4)},asetpts=PTS-STARTPTS[a${i}]`); n++; }
    else f.push(`anullsrc=r=44100:cl=stereo,atrim=0:${d.toFixed(4)}[a${i}]`);
    parts.push(`[a${i}]`);
  });
  f.push(`anullsrc=r=44100:cl=stereo,atrim=0:${END_SEC}[ae]`, `${parts.join("")}[ae]concat=n=${parts.length + 1}:v=0:a=1[voice]`);
  if (v.music) {
    args.push("-stream_loop", "-1", "-i", full(v.music));
    f.push(`[${n}:a]aresample=44100,aformat=channel_layouts=stereo,loudnorm=I=-18:TP=-2,aresample=44100,volume=${v.voice === "NONE" ? 1 : 0.28},atrim=0:${total.toFixed(3)},afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2[m]`, "[voice][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]");
  } else f.push("[voice]anull[a]");
  const name = `${Date.now()}-aivideo-${v.id.slice(-6)}.mp4`;
  await run([...args, "-filter_complex", f.join(";"), "-map", "[v]", "-map", "[a]", "-t", total.toFixed(3),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-movflags", "+faststart", path.join(uploadDir(), name)], 30 * 60_000, false, tmp);
  return name;
}

// ---------------- PHOTO: nijer chobi + audio ----------------
const TALK_PROMPT = "The person in the photo talks naturally to the camera, friendly expression, small natural head movement, steady camera";

/** User er prompt (Bangla/Banglish/English) -> model er bojhar moto chhoto English. Fail hole error (bhul prompt e taka na katar jonno) */
async function talkPrompt(text: string) {
  if (!text.trim()) return TALK_PROMPT;
  const r = await chatJSON<{ prompt: string }>(
    `Convert the user's note (Bangla, Banglish or English) into ONE short English prompt (max 45 words) for a photo-to-talking-video model.
Keep only: facial expression, mood, head/hand gestures, posture, camera movement. Start with "The person in the photo talks to the camera".
Drop anything else: spoken words, on-screen text, clothing/background/body changes, other people, anything sexual, violent or humiliating. Add nothing the user did not ask for.`,
    `Note: """${text.slice(0, 400)}"""\nJSON: {"prompt":""}`,
    0.2
  );
  return str(r.prompt, 400) || TALK_PROMPT;
}

async function photoClips(j: Job) {
  const { v, W, H, tmp } = j;
  const voice = path.join(tmp, "voice.wav");
  // awaj er volume thik kora; shomoy bodlay na (caption er shathe mil thake)
  await run(["-y", "-hide_banner", "-i", full(v.audioFile), "-vn", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", String(RATE), voice]);
  const sec = ((await fs.stat(voice)).size - 44) / 2 / RATE;
  if (sec < 0.5) throw new Error("Audio khali - onno file din");
  if (sec > PHOTO_MAX_SEC + 1) throw new Error(`Audio max ${PHOTO_MAX_SEC} second`);
  const frames = Math.ceil(sec * FPS), dur = frames / FPS;
  if (v.motion === "AI") {
    const stork = isStork(v.quality), key = stork ? storkKeyOf(j.c) : waveKeyOf(j.c);
    await step(v.id, `Chobi ke kotha bolano hocche (${stork ? "Stork" : "WaveSpeed"}, koyek minute lage)...`, 25);
    const file = await falVideo(j, talkKey(v, j.script.take), v.quality, async () => {
      const mp3 = path.join(tmp, "voice.mp3");
      await run(["-y", "-hide_banner", "-i", voice, "-b:a", "128k", mp3]);
      const [pw, ph] = [Math.round(W / 3) * 2, Math.round(H / 3) * 2]; // 720p
      if (stork) {
        const [image, audio] = await Promise.all([
          storkUpload(key, await jpegCover(v.presenterFile, pw, ph), "image/jpeg"),
          storkUpload(key, await fs.readFile(mp3), "audio/mpeg"),
        ]);
        return { image, audio };
      }
      const prompt = await talkPrompt(v.look);
      const [image, audio] = await Promise.all([
        waveUpload(key, await jpegCover(v.presenterFile, pw, ph), "photo.jpg", "image/jpeg"),
        waveUpload(key, await fs.readFile(mp3), "voice.mp3", "audio/mpeg"),
      ]);
      return { image, audio, prompt };
    }, {
      submit: (q, input) => (stork ? storkSubmit(key, q, input) : waveSubmit(key, q, input)),
      wait: (job, live) => (stork ? storkWait : waveWait)(key, job, live, Math.max(25, dur) * 60_000),
    });
    await step(v.id, "Edit hocche...", 80);
    return { clips: [await sceneClip(j, { file, kind: "avatar" }, dur, 0, 0)], voice, dur };
  }
  // free: protiti ~5 second e notun zoom/pan; beshi chobi dile ghuriye ghuriye
  const pics = [v.presenterFile, ...j.media.filter((m) => !isVideo(m))];
  const n = Math.max(1, Math.round(dur / 5), Math.min(pics.length, Math.floor(dur / 2)));
  const clips: string[] = [];
  for (let i = 0, at = 0; i < n; i++) {
    await alive(v.id);
    await step(v.id, `Edit: ${i + 1}/${n}`, 20 + Math.round((i / n) * 65));
    const to = Math.round(((i + 1) * frames) / n);
    clips.push(await sceneClip(j, { file: pics[i % pics.length], kind: "own" }, (to - at) / FPS, i, 0));
    at = to;
  }
  return { clips, voice, dur };
}

const rmFile = (f?: string) => (f ? fs.rm(full(f), { force: true }).catch(() => {}) : Promise.resolve());

async function render(id: string) {
  const row = await prisma.aiVideo.findUniqueOrThrow({ where: { id }, include: { company: true } });
  const { company: c, ...v } = row;
  const [W, H] = SIZES[v.aspect] || SIZES["9:16"];
  const media = parse<string[]>(v.media, []);
  const tmp = path.join(uploadDir(), ".ugc-tmp", `ai-${v.id}`);
  await fs.rm(tmp, { recursive: true, force: true });
  await fs.mkdir(tmp, { recursive: true });
  try {
    if (!v.script) {
      await step(id, v.mode === "PHOTO" ? "Audio shune caption likhche..." : "Script likhche...", 5);
      v.script = JSON.stringify(await writeScript(v, c));
      await alive(id);
      await prisma.aiVideo.update({ where: { id }, data: { script: v.script } });
    }
    const m = missing(v, c);
    if (m) throw new Error(m);
    const script = cleanScript(parse(v.script, {}), v.mode, media.length);
    const j: Job = { v, c, script, media, assets: parse<Assets>(v.assets, {}), used: new Set(), tmp, W, H };
    let wavs: string[], durs: number[];
    const clips: string[] = [];
    if (v.mode === "PHOTO") {
      const p = await photoClips(j);
      clips.push(...p.clips);
      wavs = [p.voice]; durs = [p.dur];
    } else {
      await step(id, "Voice banacche...", 10);
      ({ wavs, durs } = await makeVoices(j));
      if (script.scenes.some((s) => s.shot === "presenter")) {
        const bad = script.scenes.findIndex((s) => s.shot === "presenter" && !s.say);
        if (bad >= 0) throw new Error(`Scene ${bad + 1} e presenter er kotha khali - "Voice bolbe" te likhun`);
        if (!v.presenterFile) {
          await step(id, "AI presenter banacche...", 20);
          await alive(id);
          v.presenterFile = await makePresenter(v);
          await prisma.aiVideo.update({ where: { id }, data: { presenterFile: v.presenterFile } });
        }
      }
      await step(id, falOn() && (v.mode === "UGC" || v.motion === "AI") ? "Chobi ar AI clip banacche (koyek minute lagte pare)..." : "Chobi banacche...", 25);
      const vis = await makeVisuals(j, wavs, durs);
      let take = 0;
      for (let i = 0; i < vis.length; i++) {
        await alive(id);
        await step(id, `Edit: scene ${i + 1}/${vis.length}`, 70 + Math.round((i / vis.length) * 18));
        clips.push(await sceneClip(j, vis[i], durs[i], i, vis[i].kind === "avatar" ? take++ : 0));
      }
    }
    const end = await endClip(j);
    clips.push(end.file);
    await step(id, "Caption, voice ar music joracche...", 90);
    const name = await assemble(j, clips, wavs, durs, end.hasLogo);
    const left = await prisma.aiVideo.updateMany({ where: { id, status: "RENDERING" }, data: { status: "DONE", outFile: name, error: "", step: "", progress: 100, postId: "" } });
    if (!left.count) { await rmFile(name); throw new Stopped(); }
    // purono video post e deya thakle file ta rekhe dei
    if (v.outFile && !(await prisma.post.count({ where: { videoFile: v.outFile } }))) await rmFile(v.outFile);
    // je chobi/clip ar lagche na, disk theke muche fela
    const keep: Assets = {};
    for (const [k, a] of Object.entries(j.assets)) { if (j.used.has(k)) keep[k] = a; else await rmFile(a.file); }
    await prisma.aiVideo.updateMany({ where: { id }, data: { assets: JSON.stringify(keep) } });
    await log(v.companyId, "AI Video", `"${v.name}" video ready`);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}

// ---------------- Background queue (ek shomoy e ekta) ----------------
const g = globalThis as unknown as { hxAiVid?: Set<string>; hxAiVidQ?: Promise<void> };
g.hxAiVid ||= new Set();
export const aiVideoBusy = (id: string) => g.hxAiVid!.has(id);

export function startAiVideo(id: string) {
  if (g.hxAiVid!.has(id)) return;
  g.hxAiVid!.add(id);
  g.hxAiVidQ = (g.hxAiVidQ || Promise.resolve()).then(async () => {
    try {
      await alive(id);
      await render(id);
    } catch (e: any) {
      if (e instanceof Stopped) return;
      const error = String(e?.message || e).slice(0, 500);
      const r = await prisma.aiVideo.updateMany({ where: { id, status: "RENDERING" }, data: { status: "FAILED", error, step: "" } });
      const v = r.count ? await prisma.aiVideo.findUnique({ where: { id } }) : null;
      if (v) await log(v.companyId, "AI Video", `"${v.name}" hoy nai: ${error}`);
    }
  }).catch(() => {}).finally(() => { g.hxAiVid!.delete(id); });
}

/** Scheduler: server restart er por adha-shesh video abar chalu */
export async function resumeAiVideos() {
  for (const v of await prisma.aiVideo.findMany({ where: { status: "RENDERING" }, select: { id: true } })) startAiVideo(v.id);
}

export async function removeAiVideo(v: AiVideo) {
  await prisma.aiVideo.delete({ where: { id: v.id } });
  if (!(await prisma.post.count({ where: { videoFile: v.outFile } }))) await rmFile(v.outFile);
  for (const a of Object.values(parse<Assets>(v.assets, {}))) await rmFile(a.file);
}
