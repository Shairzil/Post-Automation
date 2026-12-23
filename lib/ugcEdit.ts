// "Command diye edit": apni lekhen ki chan ("prothome meyeta 3 second, tarpor app screen, zoom, 15 second, gan aste"),
// AI (Groq) apnar clip gulo dekhe ekta edit plan (JSON) banay, FFmpeg sei plan onujayi video banay. Kono per-video khoroch nai.
import { promises as fs } from "fs";
import path from "path";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { audioFmt, captionPng, cover, probe, run } from "./ugc";

const W = 1080, H = 1920;
const MAX_TOTAL = 180;

export type Segment = { clip: number; start: number; end: number; speed?: number; zoom?: "none" | "in" | "out" | "punch" };
export type TextItem = { text: string; start: number; end: number; pos?: "top" | "middle" | "bottom" };
export type EditPlan = {
  title?: string;
  segments: Segment[];
  texts?: TextItem[];
  music?: { use: boolean; volume: number };
  originalVolume?: number;
  filter?: "none" | "bright" | "warm" | "cool" | "bw" | "contrast";
  fade?: boolean;
  caption?: string;
};

export type ClipInfo = { index: number; file: string; dur: number; audio: boolean; role: string };

export async function clipInfo(reactions: string[], demos: string[], dir: string): Promise<ClipInfo[]> {
  const list = [...reactions.map((f) => ({ f, role: "1st list (record/manush)" })), ...demos.map((f) => ({ f, role: "2nd list (clip/product/screen)" }))];
  const out: ClipInfo[] = [];
  for (let i = 0; i < list.length; i++) {
    const p = await probe(path.join(dir, list[i].f));
    out.push({ index: i + 1, file: list[i].f, dur: Math.round(p.dur * 10) / 10, audio: p.audio, role: list[i].role });
  }
  return out;
}

const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);

/** AI er plan ke nirapod kora: clip/time/speed er shima */
export function cleanPlan(raw: any, clips: ClipInfo[]): EditPlan {
  const segs: Segment[] = [];
  let total = 0;
  for (const s of Array.isArray(raw?.segments) ? raw.segments : []) {
    const c = clips.find((x) => x.index === Math.round(num(s.clip, 0)));
    if (!c || !c.dur) continue;
    const start = Math.max(0, Math.min(c.dur - 0.3, num(s.start, 0)));
    const end = Math.max(start + 0.3, Math.min(c.dur, num(s.end, c.dur)));
    const speed = Math.max(0.5, Math.min(2, num(s.speed, 1)));
    const len = (end - start) / speed;
    if (total + len > MAX_TOTAL) break;
    total += len;
    segs.push({ clip: c.index, start, end, speed, zoom: ["in", "out", "punch"].includes(s.zoom) ? s.zoom : "none" });
    if (segs.length >= 20) break;
  }
  if (!segs.length) {
    // AI bujhte na parle: shob clip pashapashi
    for (const c of clips) if (c.dur && total < 60) { const e = Math.min(c.dur, 60 - total); segs.push({ clip: c.index, start: 0, end: e, speed: 1, zoom: "none" }); total += e; }
  }
  const texts: TextItem[] = (Array.isArray(raw?.texts) ? raw.texts : [])
    .map((t: any) => ({
      text: String(t.text || "").trim().slice(0, 80),
      start: Math.max(0, Math.min(total, num(t.start, 0))),
      end: Math.max(0, Math.min(total, num(t.end, total))),
      pos: (["top", "middle", "bottom"].includes(t.pos) ? t.pos : "bottom") as TextItem["pos"],
    }))
    .filter((t: TextItem) => t.text && t.end > t.start)
    .slice(0, 8);
  return {
    title: String(raw?.title || "").slice(0, 80),
    segments: segs,
    texts,
    music: { use: raw?.music?.use !== false, volume: Math.max(0, Math.min(1, num(raw?.music?.volume, 0.18))) },
    originalVolume: Math.max(0, Math.min(2, num(raw?.originalVolume, 1))),
    filter: ["bright", "warm", "cool", "bw", "contrast"].includes(raw?.filter) ? raw.filter : "none",
    fade: !!raw?.fade,
    caption: String(raw?.caption || "").slice(0, 600),
  };
}

/** Apnar lekha nirdesh + clip er tottho -> N ta edit plan */
export async function planFromCommand(companyId: string, command: string, clips: ClipInfo[], n: number, language: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const count = Math.max(1, Math.min(10, n));
  const clipText = clips.map((x) => `Clip ${x.index}: ${x.dur}s, ${x.audio ? "awaj ache" : "awaj nai"}, ${x.role}`).join("\n");
  const r = await chatJSON<{ plans: any[] }>(
    `Tumi ekjon pro short-video editor (Reels/TikTok, 9:16). User er nirdesh hubohu manbe. Je clip/shomoy/order bole, oi vabe. ` +
      `Nirdesh e na thakle: valo UGC flow (shuru te manush/reaction, tarpor product/screen), mot 10-20 second, choto choto cut (1.5-4 second). ` +
      `Clip er duration er baire time dibe na. Lekha (texts) shudhu tokhon dibe jokhon user lekha/caption/text chay - na chaile texts khali []. ` +
      `Lekha hole ${language === "Banglish" ? "Banglish (Roman horofe)" : "English"} - Bangla horof NA.`,
    `Business: ${c.name} - ${c.offer}
Clip gulo:
${clipText}

User er nirdesh: """${command}"""

${count} ta plan dao${count > 1 ? " - protiti ektu alada (order/cut/zoom), kintu shob nirdesh mene" : ""}.
JSON: {"plans":[{"title":"chhoto nam","segments":[{"clip":1,"start":0,"end":3,"speed":1,"zoom":"none|in|out|punch"}],
"texts":[{"text":"","start":0,"end":3,"pos":"top|middle|bottom"}],"music":{"use":true,"volume":0.2},"originalVolume":1,
"filter":"none|bright|warm|cool|bw|contrast","fade":false,"caption":"post caption + 3-5 hashtag"}]}
(zoom: in = dhire kache jay, out = dhire dure, punch = hothat 12% boro; speed 0.5-2; texts er start/end puro video er shomoy)`,
    0.5
  );
  const plans = (r.plans || []).slice(0, count).map((p) => cleanPlan(p, clips));
  if (!plans.length) plans.push(cleanPlan({}, clips));
  while (plans.length < count) plans.push(plans[plans.length % Math.max(1, plans.length)]);
  return plans;
}

const FILTERS: Record<string, string> = {
  bright: "eq=brightness=0.06:saturation=1.15",
  warm: "colorbalance=rs=0.08:gs=0.02:bs=-0.08,eq=saturation=1.1",
  cool: "colorbalance=rs=-0.06:bs=0.08",
  bw: "hue=s=0",
  contrast: "eq=contrast=1.18:saturation=1.1",
};

/** Plan onujayi FFmpeg diye video */
export async function renderPlan(plan: EditPlan, o: { clips: string[]; music?: string; color: string; outFile: string; tmpDir: string }) {
  await fs.mkdir(o.tmpDir, { recursive: true });
  const infos = new Map<number, { dur: number; audio: boolean }>();
  for (const s of plan.segments) {
    if (!infos.has(s.clip)) {
      const file = o.clips[s.clip - 1];
      if (!file) throw new Error(`Clip ${s.clip} pawa jay nai`);
      infos.set(s.clip, await probe(file));
    }
  }
  const args: string[] = ["-y", "-hide_banner"];
  let n = 0;
  const add = (...a: string[]) => { args.push(...a); return n++; };
  const f: string[] = [];
  const parts: string[] = [];
  let total = 0;
  plan.segments.forEach((s, k) => {
    const idx = add("-i", o.clips[s.clip - 1]);
    const info = infos.get(s.clip)!;
    const sp = s.speed || 1;
    const len = (s.end - s.start) / sp;
    const frames = Math.max(1, Math.round(len * 30));
    let v = `[${idx}:v]trim=${s.start.toFixed(2)}:${s.end.toFixed(2)},setpts=(PTS-STARTPTS)/${sp},${cover(W, H)}`;
    if (s.zoom === "punch") v += `,scale=${Math.round(W * 1.12 / 2) * 2}:${Math.round(H * 1.12 / 2) * 2},crop=${W}:${H}`;
    if (s.zoom === "in") v += `,zoompan=z='min(1+0.12*on/${frames},1.12)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${W}x${H}:fps=30`;
    if (s.zoom === "out") v += `,zoompan=z='max(1.12-0.12*on/${frames},1)':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=${W}x${H}:fps=30`;
    if (plan.fade) v += `,fade=t=in:st=0:d=0.25,fade=t=out:st=${Math.max(0, len - 0.25).toFixed(2)}:d=0.25`;
    v += `,setsar=1,format=yuv420p,trim=0:${len.toFixed(2)}[v${k}]`;
    f.push(v);
    const ov = plan.originalVolume ?? 1;
    if (info.audio && ov > 0) {
      f.push(`[${idx}:a]atrim=${s.start.toFixed(2)}:${s.end.toFixed(2)},asetpts=PTS-STARTPTS${sp !== 1 ? `,atempo=${sp}` : ""},${audioFmt},volume=${ov},apad,atrim=0:${len.toFixed(2)}[a${k}]`);
    } else {
      f.push(`anullsrc=r=44100:cl=stereo,atrim=0:${len.toFixed(2)}[a${k}]`);
    }
    parts.push(`[v${k}][a${k}]`);
    total += len;
  });
  f.push(`${parts.join("")}concat=n=${plan.segments.length}:v=1:a=1[cv][ca]`);
  let cur = "cv";
  if (plan.filter && plan.filter !== "none" && FILTERS[plan.filter]) { f.push(`[${cur}]${FILTERS[plan.filter]}[fv]`); cur = "fv"; }
  // lekha (shudhu user chaile)
  for (let i = 0; i < (plan.texts || []).length; i++) {
    const t = plan.texts![i];
    const png = path.join(o.tmpDir, `t${i}.png`);
    await fs.writeFile(png, await captionPng(t.text, "hook", o.color, "UGC"));
    const ti = add("-i", png);
    const y = t.pos === "top" ? 220 : t.pos === "middle" ? Math.round(H / 2 - 260) : H - 760;
    f.push(`[${cur}][${ti}:v]overlay=0:${y}:enable='between(t,${t.start.toFixed(2)},${t.end.toFixed(2)})'[tx${i}]`);
    cur = `tx${i}`;
  }
  let aout = "ca";
  if (o.music && plan.music?.use !== false) {
    args.push("-stream_loop", "-1");
    const mi = add("-i", o.music);
    f.push(`[${mi}:a]${audioFmt},volume=${(plan.music?.volume ?? 0.18).toFixed(2)},atrim=0:${total.toFixed(2)}[m]`);
    f.push(`[ca][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[am]`);
    aout = "am";
  }
  args.push(
    "-filter_complex", f.join(";"),
    "-map", `[${cur}]`, "-map", `[${aout}]`, "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", o.outFile
  );
  await run(args, 30 * 60_000);
  return { total };
}
