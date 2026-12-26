// UGC Video Factory: kom khoroche onek UGC-style 9:16 video
//  - apni kichu "reaction" clip (manush kotha bolche / obak hocche) ar "demo" clip (product/app/office) den
//  - AI 20-25 ta hook + CTA + caption lekhe
//  - FFmpeg protita combination (hook x reaction x demo) theke alada video banay - kono per-video API khoroch nai
// FFmpeg: npm package "ffmpeg-static" (nije ashe), ba .env e FFMPEG_PATH
import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import React from "react";
import { ImageResponse } from "next/og";
import { prisma } from "./db";
import { chatJSON, uploadDir, safeMediaName } from "./ai";
import { log } from "./agents";
import { loadFonts } from "./template";

const W = 1080, H = 1920;

export type Hook = { hook: string; cta: string; caption: string; angle: string };

// ---------------- FFmpeg ----------------
let ffPath: string | null = null;
async function ffmpegBin() {
  if (ffPath) return ffPath;
  if (process.env.FFMPEG_PATH) return (ffPath = process.env.FFMPEG_PATH);
  try {
    const mod: any = await import("ffmpeg-static");
    const p = mod.default || mod;
    if (p) { await fs.access(p); return (ffPath = p as string); }
  } catch { /* fall back */ }
  return (ffPath = "ffmpeg"); // system e install thakle
}

export function run(args: string[], timeoutMs = 10 * 60_000, allowFail = false, cwd?: string): Promise<string> {
  return new Promise(async (resolve, reject) => {
    const bin = await ffmpegBin();
    const p = spawn(bin, args, { windowsHide: true, cwd });
    let err = "";
    p.stderr.on("data", (d) => { err += d.toString(); if (err.length > 200_000) err = err.slice(-100_000); });
    const t = setTimeout(() => { p.kill("SIGKILL"); reject(new Error("FFmpeg timeout")); }, timeoutMs);
    p.on("error", (e) => { clearTimeout(t); reject(new Error(`FFmpeg chalu hoy nai (${e.message}). npm install korun ba .env e FFMPEG_PATH din`)); });
    p.on("close", (code) => {
      clearTimeout(t);
      if (code === 0 || allowFail) resolve(err);
      else reject(new Error(`FFmpeg error: ${err.split("\n").filter((l) => /error|invalid|no such|not found|failed/i.test(l)).slice(-3).join(" | ") || err.slice(-300)}`));
    });
  });
}

/** Clip er duration ar audio ache kina (ffmpeg -i er output theke) */
export async function probe(file: string) {
  // "ffmpeg -i" output file chara error dey, kintu stream er tottho stderr e thake
  const out = await run(["-hide_banner", "-i", file], 60_000, true);
  const m = out.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const dur = m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0;
  return { dur, audio: /Stream #\S+.*Audio:/.test(out), video: /Stream #\S+.*Video:/.test(out) };
}

export async function ffmpegOk() {
  try { await run(["-hide_banner", "-version"], 20_000); return true; } catch { return false; }
}

// ---------------- Caption chobi (transparent PNG) ----------------
export async function captionPng(text: string, kind: "hook" | "cta", brandColor: string, style = "UGC") {
  const fonts = await loadFonts();
  const display = fonts.some((f) => f.name === "Display") ? "Display" : "HX";
  const isHook = kind === "hook";
  const h = isHook ? 520 : 300;
  let inner: React.CSSProperties;
  if (isHook && style === "UGC") {
    // TikTok/Reels er moto: box chara shada mota lekha, kalo border
    const o = 5;
    const stroke = [[-o, -o], [o, -o], [-o, o], [o, o], [0, -o], [0, o], [-o, 0], [o, 0]].map(([x, y]) => `${x}px ${y}px 0 #000`).join(", ");
    inner = {
      display: "flex", textAlign: "center", justifyContent: "center", color: "#ffffff",
      fontFamily: display, fontSize: text.length > 45 ? 70 : 84, lineHeight: 1.12, maxWidth: W - 120,
      textShadow: `${stroke}, 0 8px 24px rgba(0,0,0,0.55)`,
    };
  } else {
    inner = {
      display: "flex", textAlign: "center", justifyContent: "center",
      background: isHook ? "#ffffff" : brandColor, color: "#0b0d10",
      fontFamily: display, fontSize: isHook ? (text.length > 45 ? 64 : 76) : 56, lineHeight: 1.15,
      padding: isHook ? "28px 36px" : "22px 40px", borderRadius: 26, maxWidth: W - 140,
      boxShadow: "0 10px 40px rgba(0,0,0,0.35)",
    };
  }
  const el = React.createElement(
    "div",
    { style: { width: W, height: h, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 60px" } },
    React.createElement("div", { style: inner }, text)
  );
  const res = new ImageResponse(el, { width: W, height: h, fonts: fonts as any });
  return Buffer.from(await res.arrayBuffer());
}

// ---------------- AI hook matrix ----------------
export async function writeHooks(companyId: string, i: { product: string; audience: string; language: string; n: number }): Promise<Hook[]> {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const n = Math.max(5, Math.min(30, i.n));
  const lang = i.language === "Banglish" ? "Banglish (Bangla kotha Roman horofe, jemon 'Ei vul ta ar korben na')" : "English";
  const r = await chatJSON<{ hooks: Hook[] }>(
    "Tumi TikTok/Reels UGC ad er hook writer. Ekjon shadharon manush nijer phone e jemon bole - first person, casual, bondhu ke bolar moto (jemon 'Ami vablam eta kaj korbe na...', 'Keu amake age bole nai keno?'). Brand er advertisement er bhasha na. Prothom 2 second e thamate hobe. Hook chhoto (max 55 character), clickbait mithya na. Banano result/dam/guarantee na. Bangla script NA (video te Bangla horof bhange) - shudhu English ba Roman horofe Banglish.",
    `Company: ${c.name}\nProduct/offer: ${i.product || c.offer}\nAudience: ${i.audience || c.audience}\nFAQ/tottho: ${c.faq.slice(0, 1500)}
Language: ${lang}
${n} ta alada hook dao, 5 ta angle mishiye: pain point, curiosity, myth/vul dharona, result/before-after (shotti), objection/dam.
JSON: {"hooks":[{"hook":"<=55 char","cta":"<=28 char, jemon 'Link in bio' / 'Inbox e 'IELTS' likhun'","caption":"post caption 1-2 line + 3-5 hashtag","angle":"pain|curiosity|myth|result|objection"}]}`,
    0.8
  );
  return (r.hooks || [])
    .map((h) => ({ hook: String(h.hook || "").trim().slice(0, 70), cta: String(h.cta || "").trim().slice(0, 40), caption: String(h.caption || "").slice(0, 600), angle: String(h.angle || "") }))
    .filter((h) => h.hook)
    .slice(0, n);
}

// ---------------- Matrix: kon video te kon clip + hook ----------------
// SINGLE: protiti clip theke alada video (5 ta clip = 5 ta alada video, tarpor hook bodle aro)
export function planVideos(count: number, hooks: Hook[], reactions: string[], demos: string[], layout = "SEQUENCE") {
  const noText = !hooks.length;
  const hk: Hook[] = noText ? [{ hook: "", cta: "", caption: "", angle: "" }] : hooks;
  if (layout === "SINGLE") {
    if (!demos.length) throw new Error("Kompokkhe 1 ta video clip upload korun");
    const total = hk.length * demos.length;
    const n = Math.min(count, total);
    const out: { idx: number; hook: Hook; reaction: string; demo: string }[] = [];
    for (let i = 0; i < n; i++) {
      // age protiti clip ekbar kore (alada video), tarpor porer hook gulo
      const clip = demos[i % demos.length];
      const round = Math.floor(i / demos.length);
      out.push({ idx: i + 1, hook: hk[(i + round) % hk.length], reaction: "", demo: clip });
    }
    return { list: out, possible: total };
  }
  if (!reactions.length || !demos.length) throw new Error("Kompokkhe 1 ta reaction ar 1 ta demo clip upload korun");
  const total = hk.length * reactions.length * demos.length;
  const n = Math.min(count, total);
  const out: { idx: number; hook: Hook; reaction: string; demo: string }[] = [];
  for (let i = 0; i < n; i++) {
    const h = hk[i % hk.length];
    const round = Math.floor(i / hk.length);
    out.push({
      idx: i + 1, hook: h,
      reaction: reactions[(i + round) % reactions.length],
      demo: demos[(i + round * 2 + Math.floor(i / reactions.length)) % demos.length],
    });
  }
  return { list: out, possible: total };
}

// ---------------- Ekta video render ----------------
export const cover = (w: number, h: number) => `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,fps=30,format=yuv420p`;
export const audioFmt = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo";
export const MAX_FULL_SEC = 180; // "pura video" hole max 3 minute

export type RenderOpts = {
  reactionFile: string; demoFile: string; hook: string; cta: string; music?: string;
  layout: string; hookSec: number; demoSec: number; color: string; outFile: string; tmpDir: string;
  textMode?: string; // BOTH | HOOK | CTA | NONE
  textPos?: string;  // TOP | MIDDLE | BOTTOM (hook er jayga)
  useFull?: boolean; // demo/clip pura length (max 3 min)
  style?: string;    // UGC (zoom-cut + TikTok lekha) | SIMPLE
};

/** UGC edit: protiti ~2.4 second e "jump zoom" (1x <-> 1.12x), phone e edit kora video er moto */
function jumpCut(src: string, dst: string, dur: number, w: number, h: number, tag: string) {
  const seg = 2.4;
  const n = Math.max(1, Math.min(60, Math.ceil(dur / seg)));
  if (n === 1) return [`[${src}]null[${dst}]`];
  const out: string[] = [`[${src}]split=${n}${Array.from({ length: n }, (_, i) => `[${tag}s${i}]`).join("")}`];
  for (let i = 0; i < n; i++) {
    const a = i * seg, e = Math.min(dur, (i + 1) * seg);
    const z = i % 2 ? 1.12 : 1;
    const zoom = z === 1 ? "" : `,scale=${Math.round(w * z / 2) * 2}:${Math.round(h * z / 2) * 2},crop=${w}:${h}`;
    out.push(`[${tag}s${i}]trim=${a.toFixed(2)}:${e.toFixed(2)},setpts=PTS-STARTPTS${zoom},setsar=1,format=yuv420p[${tag}c${i}]`);
  }
  out.push(`${Array.from({ length: n }, (_, i) => `[${tag}c${i}]`).join("")}concat=n=${n}:v=1:a=0[${dst}]`);
  return out;
}

/** Pure render: file path theke ekta mp4 (DB chara - test korao jay) */
export async function renderFiles(o: RenderOpts) {
  const single = o.layout === "SINGLE";
  const dp = await probe(o.demoFile);
  const rp = single ? { dur: 0, audio: false, video: true } : await probe(o.reactionFile);
  if (!rp.video) throw new Error(`Reaction clip e video nai`);
  if (!dp.video) throw new Error(`${single ? "Clip" : "Demo clip"} e video nai`);
  const mode = o.textMode || "BOTH";
  const showHook = !!o.hook && (mode === "BOTH" || mode === "HOOK");
  const showCta = !!o.cta && (mode === "BOTH" || mode === "CTA");
  const hookY = o.textPos === "BOTTOM" ? H - 760 : o.textPos === "MIDDLE" ? Math.round(H / 2 - 260) : 220;
  await fs.mkdir(o.tmpDir, { recursive: true });
  const hookPng = path.join(o.tmpDir, "hook.png"), ctaPng = path.join(o.tmpDir, "cta.png");
  const style = o.style || "UGC";
  const ugc = style === "UGC";
  if (showHook) await fs.writeFile(hookPng, await captionPng(o.hook, "hook", o.color, style));
  if (showCta) await fs.writeFile(ctaPng, await captionPng(o.cta, "cta", o.color, style));
  const clipLen = (dur: number, want: number) => Math.max(1, Math.min(o.useFull ? MAX_FULL_SEC : want, dur || want));

  const args: string[] = ["-y", "-hide_banner"];
  let n = 0;
  const add = (...a: string[]) => { args.push(...a); return n++; };
  const ri = single ? -1 : add("-i", o.reactionFile);
  const di = add("-i", o.demoFile);
  const hi = showHook ? add("-i", hookPng) : -1;
  const ci = showCta ? add("-i", ctaPng) : -1;
  let mi = -1;
  if (o.music) { args.push("-stream_loop", "-1"); mi = add("-i", o.music); }
  const f: string[] = [];
  let total = 0;
  // hook ar CTA boshano (na thakle shudhu "null" filter)
  const overlayHook = (src: string, dst: string, until?: number) =>
    hi >= 0 ? `[${src}][${hi}:v]overlay=0:${hookY}${until ? `:enable='lte(t,${until.toFixed(2)})'` : ""}[${dst}]` : `[${src}]null[${dst}]`;
  const overlayCta = (src: string, dst: string, len: number, y: number) =>
    ci >= 0 ? `[${src}][${ci}:v]overlay=0:${y}:enable='gte(t,${Math.max(0, len - 2.5).toFixed(2)})'[${dst}]` : `[${src}]null[${dst}]`;

  if (single) {
    // ekta clip: pura screen, hook prothom koek second, shesh e CTA
    const D = clipLen(dp.dur, o.demoSec);
    total = D;
    f.push(`[${di}:v]trim=0:${D.toFixed(2)},setpts=PTS-STARTPTS,${cover(W, H)}[c0]`);
    f.push(...(ugc ? jumpCut("c0", "c", D, W, H, "j") : [`[c0]null[c]`]));
    f.push(overlayHook("c", "c2", Math.min(D, Math.max(o.hookSec, 2))));
    f.push(overlayCta("c2", "v", D, H - 520));
    f.push(dp.audio ? `[${di}:a]atrim=0:${D.toFixed(2)},asetpts=PTS-STARTPTS,${audioFmt},apad,atrim=0:${D.toFixed(2)}[a0]` : `anullsrc=r=44100:cl=stereo,atrim=0:${D.toFixed(2)}[a0]`);
  } else if (o.layout === "STACK") {
    // upore reaction, niche demo
    const D = Math.max(3, clipLen(dp.dur, o.demoSec + o.hookSec));
    total = D;
    f.push(`[${ri}:v]${cover(W, H / 2)}[t]`, `[${di}:v]trim=0:${D.toFixed(2)},setpts=PTS-STARTPTS,${cover(W, H / 2)}[d]`, `[t][d]vstack=inputs=2[s]`);
    f.push(overlayHook("s", "s2", Math.min(D, Math.max(o.hookSec, 3))));
    f.push(overlayCta("s2", "v", D, H - 420));
    f.push(rp.audio ? `[${ri}:a]${audioFmt},apad,atrim=0:${D.toFixed(2)}[a0]` : `anullsrc=r=44100:cl=stereo,atrim=0:${D.toFixed(2)}[a0]`);
  } else {
    // SEQUENCE (2 ta video jora): 1st video (apnar record, hook shoho) -> 2nd video (clip, shesh e CTA)
    // "pura length" hole 1st video o pura thake, hook shudhu prothom koek second
    const h = o.useFull ? clipLen(rp.dur, o.hookSec) : Math.max(1, Math.min(o.hookSec, rp.dur || o.hookSec));
    const d2 = clipLen(dp.dur, o.demoSec);
    total = h + d2;
    f.push(`[${ri}:v]trim=0:${h.toFixed(2)},setpts=PTS-STARTPTS,${cover(W, H)}[r0]`);
    f.push(...(ugc ? jumpCut("r0", "r", h, W, H, "k") : [`[r0]null[r]`]));
    f.push(overlayHook("r", "rv", o.useFull ? Math.min(h, Math.max(o.hookSec, 2)) : undefined));
    f.push(`[${di}:v]trim=0:${d2.toFixed(2)},setpts=PTS-STARTPTS,${cover(W, H)}[d0]`);
    f.push(...(ugc ? jumpCut("d0", "d", d2, W, H, "j") : [`[d0]null[d]`]));
    f.push(overlayCta("d", "dv", d2, H - 520));
    f.push(rp.audio ? `[${ri}:a]atrim=0:${h.toFixed(2)},asetpts=PTS-STARTPTS,${audioFmt},apad,atrim=0:${h.toFixed(2)}[ra]` : `anullsrc=r=44100:cl=stereo,atrim=0:${h.toFixed(2)}[ra]`);
    f.push(dp.audio ? `[${di}:a]atrim=0:${d2.toFixed(2)},asetpts=PTS-STARTPTS,${audioFmt},apad,atrim=0:${d2.toFixed(2)}[da]` : `anullsrc=r=44100:cl=stereo,atrim=0:${d2.toFixed(2)}[da]`);
    f.push(`[rv][ra][dv][da]concat=n=2:v=1:a=1[v][a0]`);
  }
  if (mi >= 0) {
    f.push(`[${mi}:a]${audioFmt},volume=0.18,atrim=0:${total.toFixed(2)}[m]`);
    f.push(`[a0][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`);
  } else f.push(`[a0]anull[a]`);

  args.push(
    "-filter_complex", f.join(";"),
    "-map", "[v]", "-map", "[a]", "-t", total.toFixed(2),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", o.outFile
  );
  await run(args, 30 * 60_000);
  return { total };
}

export async function renderOne(videoId: string) {
  const v = await prisma.ugcVideo.findUniqueOrThrow({ where: { id: videoId }, include: { batch: { include: { company: true } } } });
  const b = v.batch;
  const dir = path.join(uploadDir(), ".ugc-tmp", v.id);
  const name = `${Date.now()}-ugc${String(v.idx).padStart(3, "0")}-${v.id.slice(-6)}.mp4`;
  try {
    if (v.plan) {
      const { renderPlan } = await import("./ugcEdit");
      await renderPlan(JSON.parse(v.plan), {
        clips: [...JSON.parse(b.reactions || "[]"), ...JSON.parse(b.demos || "[]")].map((f: string) => path.join(uploadDir(), safeMediaName(f))),
        music: b.music ? path.join(uploadDir(), safeMediaName(b.music)) : "",
        color: (b.company.brandColors.match(/#[0-9a-fA-F]{6}/) || ["#B6F23C"])[0],
        outFile: path.join(uploadDir(), name), tmpDir: dir,
      });
      await prisma.ugcVideo.update({ where: { id: v.id }, data: { status: "DONE", outFile: name, error: "" } });
      return name;
    }
    await renderFiles({
      reactionFile: v.reaction ? path.join(uploadDir(), safeMediaName(v.reaction)) : "",
      demoFile: path.join(uploadDir(), safeMediaName(v.demo)),
      music: b.music ? path.join(uploadDir(), safeMediaName(b.music)) : "",
      hook: v.hook, cta: v.cta, layout: b.layout, hookSec: b.hookSec, demoSec: b.demoSec,
      textMode: b.textMode, textPos: b.textPos, useFull: b.useFull, style: b.style,
      color: (b.company.brandColors.match(/#[0-9a-fA-F]{6}/) || ["#B6F23C"])[0],
      outFile: path.join(uploadDir(), name), tmpDir: dir,
    });
    await prisma.ugcVideo.update({ where: { id: v.id }, data: { status: "DONE", outFile: name, error: "" } });
    return name;
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Banano video file disk theke muche dewa */
export async function removeOutputs(where: { batchId?: string; id?: string; companyId: string }) {
  const vids = await prisma.ugcVideo.findMany({ where, select: { id: true, outFile: true } });
  for (const v of vids) {
    if (v.outFile) await fs.rm(path.join(uploadDir(), safeMediaName(v.outFile)), { force: true }).catch(() => {});
  }
  await prisma.ugcVideo.deleteMany({ where: { id: { in: vids.map((v) => v.id) } } });
  return vids.length;
}

// ---------------- Batch chalano (background, ek sathe ekta) ----------------
const g = globalThis as unknown as { hxUgcRunning?: Set<string>; hxUgcQueue?: Promise<void> };
g.hxUgcRunning ||= new Set();

export function isRunning(batchId: string) {
  return g.hxUgcRunning!.has(batchId);
}

export function startBatch(batchId: string) {
  if (g.hxUgcRunning!.has(batchId)) return;
  g.hxUgcRunning!.add(batchId);
  // ek shomoy e ektai batch (CPU bachate)
  g.hxUgcQueue = (g.hxUgcQueue || Promise.resolve()).then(() => runBatch(batchId)).catch(() => {}).finally(() => g.hxUgcRunning!.delete(batchId));
}

async function runBatch(batchId: string) {
  const b = await prisma.ugcBatch.findUnique({ where: { id: batchId } });
  if (!b) return;
  await prisma.ugcBatch.update({ where: { id: b.id }, data: { status: "RENDERING", lastError: "" } });
  let lastError = "";
  for (;;) {
    const fresh = await prisma.ugcBatch.findUnique({ where: { id: b.id } });
    if (!fresh || fresh.status !== "RENDERING") return; // thamano hoyeche ba muche gese
    const next = await prisma.ugcVideo.findFirst({ where: { batchId: b.id, status: "PENDING" }, orderBy: { idx: "asc" } });
    if (!next) break;
    try {
      await renderOne(next.id);
    } catch (e: any) {
      lastError = String(e.message || e).slice(0, 500);
      await prisma.ugcVideo.update({ where: { id: next.id }, data: { status: "FAILED", error: lastError } });
    }
    const [done, failed] = await Promise.all([
      prisma.ugcVideo.count({ where: { batchId: b.id, status: "DONE" } }),
      prisma.ugcVideo.count({ where: { batchId: b.id, status: "FAILED" } }),
    ]);
    await prisma.ugcBatch.update({ where: { id: b.id }, data: { done, failed, lastError } });
    // prothom 2 tai fail hole thamao (clip/ffmpeg e shomossha)
    if (failed >= 2 && done === 0) {
      await prisma.ugcBatch.update({ where: { id: b.id }, data: { status: "FAILED" } });
      await log(b.companyId, "UGC", `Video banano bondho: ${lastError}`);
      return;
    }
  }
  const done = await prisma.ugcVideo.count({ where: { batchId: b.id, status: "DONE" } });
  await prisma.ugcBatch.update({ where: { id: b.id }, data: { status: "DONE", done } });
  await log(b.companyId, "UGC", `"${b.name}": ${done} ta video ready`);
}

/** Scheduler: server restart er por adha-shesh batch abar chalu */
export async function resumeBatches() {
  const list = await prisma.ugcBatch.findMany({ where: { status: "RENDERING" }, select: { id: true } });
  for (const b of list) if (!isRunning(b.id)) startBatch(b.id);
}

/** Notun video list toiri (age PENDING/FAILED gulo muche, DONE rekhe) */
export async function queueVideos(batchId: string, upto: number) {
  const b = await prisma.ugcBatch.findUniqueOrThrow({ where: { id: batchId } });
  const hooks = JSON.parse(b.hooks || "[]") as Hook[];
  const reactions = JSON.parse(b.reactions || "[]") as string[];
  const demos = JSON.parse(b.demos || "[]") as string[];
  const { list, possible } = planVideos(Math.min(upto, b.count), hooks, reactions, demos, b.layout);
  const existing = await prisma.ugcVideo.findMany({ where: { batchId }, select: { idx: true, status: true } });
  const have = new Set(existing.filter((x) => x.status === "DONE").map((x) => x.idx));
  await prisma.ugcVideo.deleteMany({ where: { batchId, status: { in: ["PENDING", "FAILED"] } } });
  const todo = list.filter((x) => !have.has(x.idx));
  if (todo.length) {
    await prisma.ugcVideo.createMany({
      data: todo.map((x) => ({
        batchId, companyId: b.companyId, idx: x.idx, hook: x.hook.hook, cta: x.hook.cta, caption: x.hook.caption, angle: x.hook.angle,
        reaction: x.reaction, demo: x.demo,
      })),
    });
  }
  await prisma.ugcBatch.update({ where: { id: batchId }, data: { status: "RENDERING", failed: 0 } });
  startBatch(batchId);
  return { queued: todo.length, possible };
}

/** COMMAND layout: apnar lekha nirdesh theke AI plan -> notun video (age bananogulo thake) */
export async function queueCommand(batchId: string, command: string, count: number) {
  const b = await prisma.ugcBatch.findUniqueOrThrow({ where: { id: batchId } });
  const reactions = JSON.parse(b.reactions || "[]") as string[];
  const demos = JSON.parse(b.demos || "[]") as string[];
  if (!reactions.length && !demos.length) throw new Error("Age video upload korun");
  if (!command.trim()) throw new Error("Ki vabe edit korbe, likhun (command)");
  const { clipInfo, planFromCommand } = await import("./ugcEdit");
  const clips = await clipInfo(reactions, demos, uploadDir());
  const plans = await planFromCommand(b.companyId, command, clips, count, b.language);
  const last = await prisma.ugcVideo.findFirst({ where: { batchId }, orderBy: { idx: "desc" }, select: { idx: true } });
  let idx = last?.idx || 0;
  await prisma.ugcVideo.deleteMany({ where: { batchId, status: { in: ["PENDING", "FAILED"] } } });
  await prisma.ugcVideo.createMany({
    data: plans.map((p) => ({
      batchId, companyId: b.companyId, idx: ++idx, hook: p.title || command.slice(0, 60), cta: "", caption: p.caption || "", angle: "command",
      reaction: "", demo: clips[p.segments[0].clip - 1]?.file || "", plan: JSON.stringify(p),
    })),
  });
  await prisma.ugcBatch.update({ where: { id: batchId }, data: { status: "RENDERING", failed: 0, command: command.slice(0, 2000) } });
  startBatch(batchId);
  return { queued: plans.length, plans };
}
