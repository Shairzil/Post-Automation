// Free design: Cloudflare (FLUX) background + app nije headline/point/logo boshay (Haeli-X template)
import { ImageResponse } from "next/og";
import { promises as fs } from "fs";
import path from "path";
import { uploadDir } from "./ai";
import { darkDesign } from "./darkDesigns";

export const SIZES: Record<string, [number, number]> = {
  "1:1": [1080, 1080],
  "4:5": [1080, 1350],
  "3:4": [1080, 1440],
  "9:16": [1080, 1920],
  "16:9": [1600, 900],
};

// ---------------- Editorial er 32 ta design ----------------
// 0 Classic, 1 Chobi upore, 2 Center, 3 Boro number, 4 Pashapashi (split), 5 Checklist, 6 Lime block, 7 Boro headline
// 8-19 (darkDesigns.tsx): 8 Boro chobi, 9 Alert card, 10 Terminal, 11 Orbit, 12 3 dhap, 13 Side rail,
// 14 Window, 15 Bottom sheet, 16 Lime tape, 17 Bento, 18 Quote, 19 Control panel
// 20 Giant type, 21 Outline icon, 22 Phone, 23 Radar, 24 Boro list, 25 Tircha band, 26 Spotlight,
// 27 Ticket, 28 Chat, 29 Magazine cover, 30 Flow chart, 31 Lime background
export const DESIGN_COUNT = 32;
/** ei design gulay AI chobi lage na (icon ba shudhu lekha) */
export const NO_ART = new Set([20, 21, 23, 24, 30]);
/** Din din kon design ashbe - porpor duita post jate dekhte onek alada hoy */
export const DESIGN_ROTATION = [0, 20, 8, 26, 6, 21, 10, 27, 4, 23, 11, 28, 1, 24, 15, 29, 7, 25, 13, 30, 2, 22, 17, 31, 5, 16, 3, 18, 9, 14, 12, 19];

/** Kon design e majher chobi koto boro aakte hobe: [width, height, object koto jayga nibe] */
export function heroBox(layout: number, aspect: string): [number, number, number] {
  const [W, H] = SIZES[aspect] || SIZES["4:5"];
  if (W > H) return [W * 0.52, H * 0.62, 0.46];
  const tall = H > W, k = layout % DESIGN_COUNT;
  if (k >= 8) { // [width, height er ongsho (lomba, choukona), object koto jayga]
    const [bw, ht, hs, fill] = (k >= 20 ? ([
      [1, 0.4, 0.34, 0.46], [1, 0.4, 0.34, 0.46], [0.6, 0.3, 0.24, 0.8], [1, 0.4, 0.34, 0.46],
      [1, 0.4, 0.34, 0.46], [1, 0.42, 0.34, 0.46], [0.76, 0.43, 0.37, 0.66], [1, 0.42, 0.34, 0.46],
      [0.74, 0.3, 0.22, 0.7], [1, 0.44, 0.34, 0.5], [1, 0.4, 0.34, 0.46], [0.87, 0.44, 0.36, 0.56],
    ] as const)[k - 20] : ([
      [1, 0.5, 0.42, 0.56], [1, 0.3, 0.25, 0.46], [1, 0.34, 0.28, 0.46], [1, 0.5, 0.4, 0.4],
      [1, 0.36, 0.32, 0.46], [0.89, 0.46, 0.4, 0.52], [0.9, 0.4, 0.36, 0.46], [1, 0.52, 0.42, 0.5],
      [1, 0.42, 0.34, 0.46], [0.52, 0.5, 0.44, 0.8], [1, 0.36, 0.28, 0.46], [1, 0.34, 0.28, 0.46],
    ] as const)[k - 8]);
    return [W * bw, H * (tall ? ht : hs), fill];
  }
  if (k === 4) return [W * 0.56, H * (tall ? 0.5 : 0.46), 0.78];
  const ratio = (tall ? [0.45, 0.45, 0.45, 0.4, 0, 0.34, 0.4, 0.36] : [0.42, 0.42, 0.42, 0.34, 0, 0.3, 0.34, 0.3])[k];
  return [W, H * ratio, 0.46];
}

// ---------------- Fonts (ekbar download kore uploads/.fonts e rakhe) ----------------
const OLD_UA = "Mozilla/5.0 (Macintosh; U; Intel Mac OS X 10_6_8; de-at) AppleWebKit/533.21.1 (KHTML, like Gecko) Version/5.0.5 Safari/533.21.1";
type FontDef = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" };
const g = globalThis as unknown as { hxFonts3?: FontDef[] };

async function googleFont(family: string, weight: number): Promise<ArrayBuffer | null> {
  const dir = path.join(uploadDir(), ".fonts");
  const file = path.join(dir, `${family.replace(/\W/g, "")}-${weight}.ttf`);
  try {
    const b = await fs.readFile(file);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
  } catch { /* download */ }
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}`, { headers: { "User-Agent": OLD_UA } })).text();
    const url = css.match(/src:\s*url\(([^)]+)\)\s*format\('(truetype|opentype)'\)/)?.[1];
    if (!url) return null;
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(file, buf);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
  } catch {
    return null;
  }
}

export async function loadFonts(): Promise<FontDef[]> {
  if (g.hxFonts3?.length) return g.hxFonts3;
  const out: FontDef[] = [];
  const add = async (family: string, weight: 400 | 700 | 800, name = "HX") => {
    const d = await googleFont(family, weight);
    if (d) out.push({ name, data: d, weight, style: "normal" });
  };
  await add("Space Grotesk", 700);
  await add("Inter", 400);
  await add("Inter", 800);
  await add("Noto Sans Bengali", 400);
  await add("Noto Sans Bengali", 700);
  // editorial (brand) font: chowra mota headline + typewriter label
  await add("Archivo Black", 400, "Display");
  await add("Noto Sans Bengali", 700, "Display");
  await add("Space Mono", 400, "Mono");
  await add("Space Mono", 700, "Mono");
  await add("Source Serif 4", 400, "Serif");
  // shob font na ashle cache korbo na - porer bar abar chesta
  if (out.some((f) => f.name === "Display") && out.some((f) => f.name === "Mono")) g.hxFonts3 = out;
  return out;
}

// ---------------- Template ----------------
export type TemplateInput = {
  background?: Buffer | null; // Cloudflare er chobi
  bgMime?: string;
  headline: string;
  subline?: string;
  points?: string[];
  brand: string;
  website?: string;
  logo?: Buffer | null;
  logoMime?: string;
  colors?: string; // "#0B0D10, #B6F23C"
  aspect: string;
  layout?: number; // editorial: 0-31 (DESIGN_ROTATION), sadharon template: 0-2
  // ---- editorial (Haeli-X brand) ----
  editorial?: boolean;
  accentLine?: string; // headline er lime line (twist)
  series?: string; // "METHOD"
  seriesNo?: number; // 8 -> "08"
  tagline?: string[]; // nicher choto 2 line
  cta?: string; // "FIX IT FIRST"
  parentLine?: string; // "An ImPower Technologies Inc. company"
  body?: string; // chobir niche ek line (serif)
  cream?: string;
  icon?: string; // kichu design e boro icon
  heroLabel?: string; // chobir niche choto lime lekha "HUMAN APPROVAL"
  fullHero?: boolean; // chobi te nijei background/glow ache (heroImage) - gradient diye dhakte hoy na
  contain?: boolean; // AI chobi: kete na felo, puro ta dekhao
};

const dataUrl = (b: Buffer, mime = "image/png") => `data:${mime};base64,${b.toString("base64")}`;

/** Logo porishkar: kalo/sada background soriye sossho (transparent) kore, faka jayga kete, choto hole boro kore */
const logoCache = new Map<string, Buffer>();
export async function cleanLogo(buf: Buffer): Promise<Buffer | null> {
  const key = `${buf.length}:${buf.subarray(0, 64).toString("base64")}`;
  if (logoCache.has(key)) return logoCache.get(key)!;
  try {
    const sharp = (await import("sharp")).default;
    const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width, h = info.height;
    const px = (x: number, y: number) => { const o = (y * w + x) * 4; return [data[o], data[o + 1], data[o + 2], data[o + 3]]; };
    let transparent = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) transparent++;
    if (transparent < w * h * 0.05) {
      // kona theke background rong
      const cs = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)];
      const bg = [0, 1, 2].map((k) => cs.reduce((t, c) => t + c[k], 0) / 4);
      const range = Math.max(...bg.map((v) => Math.max(v, 255 - v)), 1);
      for (let i = 0; i < data.length; i += 4) {
        const d = Math.max(Math.abs(data[i] - bg[0]), Math.abs(data[i + 1] - bg[1]), Math.abs(data[i + 2] - bg[2])) / range;
        const a = Math.min(1, Math.max(0, (d - 0.08) / 0.85));
        if (a <= 0) { data[i + 3] = 0; continue; }
        for (let k = 0; k < 3; k++) data[i + k] = Math.min(255, Math.max(0, Math.round(bg[k] + (data[i + k] - bg[k]) / a)));
        data[i + 3] = Math.round(a * 255);
      }
    }
    let img = sharp(data, { raw: { width: w, height: h, channels: 4 } }).png();
    const trimmed = await img.toBuffer();
    img = sharp(trimmed).trim({ threshold: 10 });
    const meta = await sharp(await img.toBuffer()).metadata();
    const out = (meta.height || 0) < 240
      ? await img.resize({ height: 240, kernel: "lanczos3" }).png().toBuffer()
      : await img.png().toBuffer();
    logoCache.set(key, out);
    return out;
  } catch {
    return null; // sharp na thakle jemon ache
  }
}

function palette(colors?: string) {
  const list = (colors || "").match(/#[0-9a-fA-F]{6}/g) || [];
  const dark = list.find((c) => lum(c) < 0.35) || "#0B0D10";
  const accent = list.find((c) => lum(c) >= 0.35) || "#B6F23C";
  return { dark, accent };
}
function lum(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

export async function composeTemplate(i: TemplateInput): Promise<Buffer> {
  const [W, H] = SIZES[i.aspect] || SIZES["1:1"];
  const { dark, accent } = palette(i.colors);
  const fonts = await loadFonts();
  const font = fonts.length ? "HX" : undefined;
  const bg = i.background ? dataUrl(i.background, i.bgMime || "image/jpeg") : null;
  const cleaned = i.logo ? await cleanLogo(i.logo) : null;
  const logo = cleaned ? dataUrl(cleaned, "image/png") : i.logo ? dataUrl(i.logo, i.logoMime || "image/png") : null;
  const wide = W > H;
  const scale = W / 1080;
  const headSize = Math.round((i.headline.length > 28 ? 78 : i.headline.length > 18 ? 92 : 108) * (wide ? 0.85 : 1) * scale);
  const layout = (i.layout ?? 0) % 3;
  const points = (i.points || []).filter(Boolean).slice(0, 4);

  const Chips = (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16 * scale }}>
      {points.map((p, k) => (
        <div key={k} style={{ display: "flex", alignItems: "center", gap: 12 * scale, padding: `${12 * scale}px ${24 * scale}px`, borderRadius: 999, border: `2px solid ${accent}55`, background: "rgba(10,12,16,0.65)", color: "#fff", fontSize: 30 * scale }}>
          <div style={{ width: 14 * scale, height: 14 * scale, borderRadius: 99, background: k % 2 ? "#4FD1E8" : accent }} />
          {p}
        </div>
      ))}
    </div>
  );

  const Footer = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", borderTop: "1px solid rgba(255,255,255,0.15)", paddingTop: 24 * scale }}>
      <div style={{ display: "flex", color: "rgba(255,255,255,0.75)", fontSize: 28 * scale }}>{i.website ? i.website.replace(/^https?:\/\//, "").replace(/\/$/, "") : i.brand}</div>
      {logo ? <img src={logo} style={{ height: 64 * scale, objectFit: "contain" }} /> : <div style={{ display: "flex", color: "#fff", fontSize: 44 * scale, fontWeight: 800 }}>{i.brand}</div>}
    </div>
  );

  const Head = (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 * scale }}>
      <div style={{ display: "flex", color: "#fff", fontSize: headSize, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 * scale }}>{i.headline}</div>
      {i.subline ? <div style={{ display: "flex", color: accent, fontSize: 40 * scale, fontWeight: 700 }}>{i.subline}</div> : null}
    </div>
  );

  if (i.editorial) return editorial(i, W, H, scale, dark, accent, bg, logo, fonts.length > 0);

  let body: React.ReactElement;
  if (layout === 1 && !wide) {
    // chobi upore, lekha niche panel e
    body = (
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: dark }}>
        <div style={{ display: "flex", position: "relative", width: "100%", height: "55%" }}>
          {bg ? <img src={bg} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : null}
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "40%", display: "flex", backgroundImage: `linear-gradient(to bottom, rgba(0,0,0,0), ${dark})` }} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: `${40 * scale}px ${70 * scale}px ${56 * scale}px` }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 * scale }}>{Head}{Chips}</div>
          {Footer}
        </div>
      </div>
    );
  } else if (layout === 2) {
    // card style: chobi pura, majhe glass card
    body = (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", background: dark }}>
        {bg ? <img src={bg} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }} /> : null}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", background: "rgba(5,7,10,0.45)" }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: 64 * scale }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 * scale, padding: 48 * scale, borderRadius: 32 * scale, border: `2px solid ${accent}66`, background: "rgba(10,14,20,0.72)", marginTop: wide ? 0 : 120 * scale }}>
            {Head}{Chips}
          </div>
          {Footer}
        </div>
      </div>
    );
  } else {
    // default: chobi pura, upore-niche gradient, headline upore
    body = (
      <div style={{ display: "flex", width: "100%", height: "100%", position: "relative", background: dark }}>
        {bg ? <img src={bg} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover" }} /> : null}
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, display: "flex", backgroundImage: `linear-gradient(to bottom, ${dark}F2 0%, ${dark}99 35%, ${dark}33 60%, ${dark}E6 100%)` }} />
        <div style={{ position: "absolute", left: 0, top: 0, width: 12 * scale, height: "100%", display: "flex", background: accent }} />
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: `${80 * scale}px ${72 * scale}px ${56 * scale}px` }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 32 * scale, maxWidth: wide ? "70%" : "100%" }}>{Head}{Chips}</div>
          {Footer}
        </div>
      </div>
    );
  }

  const res = new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", ...(font ? { fontFamily: font } : {}) }}>{body}</div>,
    { width: W, height: H, fonts: fonts.length ? fonts : undefined }
  );
  return Buffer.from(await res.arrayBuffer());
}

// ================= Editorial: Haeli-X brand design =================
async function editorial(
  i: TemplateInput, W: number, H: number, scale: number, dark: string, accent: string,
  bg: string | null, logo: string | null, hasFonts: boolean
): Promise<Buffer> {
  const cream = i.cream || "#E6E6DC";
  const grey = "#8A8A86";
  const line = "rgba(255,255,255,0.10)";
  const wide = W > H;
  const pad = 72 * scale;
  // 32 ta design (upore list). Chowra (16:9) design e ekta layout-i.
  const variant = wide ? 0 : (i.layout ?? 0) % DESIGN_COUNT;
  const tall = H > W;
  const center = variant === 2;
  const fit = i.contain ? "contain" : "cover";
  const head = i.headline.toUpperCase().trim();
  const acc = (i.accentLine || "").toUpperCase().trim();
  const longest = Math.max(...`${head}\n${acc}`.split(/\n/).map((x) => x.length), 1);
  // headline ar accent er mot lomba onujayi font size
  const total = head.length + acc.length;
  let fs = (total > 60 ? 46 : total > 44 ? 52 : 58) * scale;
  if (wide) fs *= 0.62;
  if (longest > 40) fs *= 0.9;
  const series = `${(i.brand || "").toUpperCase()} / ${(i.series || "INSIGHT").toUpperCase()} / ${String(i.seriesNo ?? 1).padStart(2, "0")}`;
  const mono = hasFonts ? "Mono" : undefined;
  const display = hasFonts ? "Display" : undefined;
  const tag = (i.tagline && i.tagline.length ? i.tagline : (i.points || []).slice(0, 2)).slice(0, 2);
  const ctaWords = (i.cta || "").toUpperCase().trim().split(/\s+/).filter(Boolean);
  const ctaMain = ctaWords.length > 1 ? ctaWords[ctaWords.length - 1] : ctaWords[0] || "";
  const ctaLabel = ctaWords.length > 1 ? ctaWords.slice(0, -1).join(" ") : (i.brand || "").toUpperCase();

  const label = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: center ? "center" : "flex-start", gap: 14 * scale, color: grey, fontSize: 20 * scale, letterSpacing: 3 * scale, ...(mono ? { fontFamily: mono } : {}) }}>
      <div style={{ width: 16 * scale, height: 16 * scale, background: accent, display: "flex" }} />
      {series}
    </div>
  );
  const headline = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: center ? "center" : "flex-start", textAlign: center ? "center" : "left", marginTop: (variant === 1 ? (H > W ? 36 : 20) : H > W ? 84 : 48) * scale, marginBottom: wide ? 20 * scale : variant === 1 ? (H > W ? 28 : 16) * scale : 0, maxWidth: wide ? "46%" : "100%" }}>
      <div style={{ display: "flex", color: cream, fontSize: fs, lineHeight: 1.08, letterSpacing: 1 * scale }}>{head}</div>
      {acc ? <div style={{ display: "flex", color: accent, fontSize: fs, lineHeight: 1.08, letterSpacing: 1 * scale, marginTop: 4 * scale }}>{acc}</div> : null}
    </div>
  );
  /* majher 3D chobi */
  const picture = (
    <div style={{ display: "flex", flex: 1, position: "relative", marginLeft: -pad, marginRight: -pad }}>
      {bg && !wide ? <img src={bg} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: fit }} /> : null}
      {i.fullHero || wide ? null : <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "28%", display: "flex", backgroundImage: `linear-gradient(to bottom, ${dark}, ${dark}00)` }} />}
      {i.fullHero || wide ? null : <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "28%", display: "flex", backgroundImage: `linear-gradient(to top, ${dark}, ${dark}00)` }} />}
      {i.heroLabel && H > W ? <div style={{ position: "absolute", bottom: 14 * scale, left: 0, right: 0, display: "flex", justifyContent: "center", color: accent, fontSize: 20 * scale, letterSpacing: 2 * scale, ...(mono ? { fontFamily: mono } : {}) }}>{i.heroLabel.toUpperCase()}</div> : null}
    </div>
  );

  const footer = (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", height: 1, background: line }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 26 * scale }}>
        <div style={{ display: "flex", flexDirection: "column", gap: (H > W ? 44 : 26) * scale }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 * scale, fontSize: 17 * scale, letterSpacing: 1.5 * scale, ...(mono ? { fontFamily: mono } : {}) }}>
            {tag.map((t, k) => <div key={k} style={{ display: "flex", color: k ? cream : grey }}>{t.toUpperCase()}</div>)}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 20 * scale }}>
            {logo ? <img src={logo} style={{ height: 34 * scale, objectFit: "contain" }} /> : <div style={{ display: "flex", color: "#fff", fontSize: 44 * scale }}>{i.brand.toLowerCase()}</div>}
            {i.parentLine ? <div style={{ display: "flex", color: grey, fontSize: 13 * scale, letterSpacing: 0, ...(mono ? { fontFamily: mono } : {}) }}>{i.parentLine}</div> : null}
          </div>
        </div>
        {i.cta ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 * scale, border: `1.5px solid ${accent}66`, boxShadow: `0 0 ${24 * scale}px ${accent}22`, padding: `${18 * scale}px ${26 * scale}px`, minWidth: W * 0.28, ...(mono ? { fontFamily: mono } : {}) }}>
            <div style={{ display: "flex", color: grey, fontSize: 16 * scale, letterSpacing: 2 * scale }}>{ctaLabel}</div>
            <div style={{ display: "flex", color: accent, fontSize: 26 * scale, fontWeight: 700, letterSpacing: 2 * scale }}>{ctaMain}</div>
          </div>
        ) : null}
      </div>
    </div>
  );

  // ---- notun design gular ongsho ----
  const serif = hasFonts ? { fontFamily: "Serif" } : {};
  const monoStyle = mono ? { fontFamily: mono } : {};
  const rule = <div style={{ display: "flex", height: 1, background: line }} />;
  const headText = (size: number) => (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", color: cream, fontSize: size, lineHeight: 1.08, letterSpacing: 1 * scale }}>{head}</div>
      {acc ? <div style={{ display: "flex", color: accent, fontSize: size, lineHeight: 1.08, letterSpacing: 1 * scale, marginTop: 4 * scale }}>{acc}</div> : null}
    </div>
  );
  const bodyText = (size: number) => i.body ? <div style={{ display: "flex", color: cream, fontSize: size, lineHeight: 1.45, ...serif }}>{i.body}</div> : null;
  /* chobi: baki pura jayga */
  const art = (showLabel: boolean) => (
    <div style={{ display: "flex", flex: 1, position: "relative", marginLeft: -pad, marginRight: -pad }}>
      {bg ? <img src={bg} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: fit }} /> : null}
      {showLabel && i.heroLabel && tall ? <div style={{ position: "absolute", bottom: 14 * scale, left: 0, right: 0, display: "flex", justifyContent: "center", color: accent, fontSize: 20 * scale, letterSpacing: 2 * scale, ...monoStyle }}>{i.heroLabel.toUpperCase()}</div> : null}
    </div>
  );

  let content: React.ReactNode = null;
  const extra = variant >= 8 ? darkDesign(variant, {
    W, H, scale, tall, pad, dark, accent, cream, grey, line, bg, head, acc, fs, body: i.body || "",
    points: (i.points || []).filter(Boolean), tag, icon: i.icon || "automation", heroLabel: i.heroLabel || "", num: String(i.seriesNo ?? 1).padStart(2, "0"),
    series, label, footer, mono: monoStyle, serif,
  }) : null;
  if (extra) content = extra.content;
  else if (variant === 3) {
    // Boro number: upore serial number + body, majhe chobi, niche headline
    content = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 44 * scale, marginTop: (tall ? 44 : 20) * scale, marginBottom: (tall ? 30 : 16) * scale }}>
          <div style={{ display: "flex", color: accent, fontSize: (tall ? 190 : 130) * scale, lineHeight: 1 }}>{String(i.seriesNo ?? 1).padStart(2, "0")}</div>
          <div style={{ display: "flex", flex: 1, borderLeft: `${3 * scale}px solid ${accent}`, paddingLeft: 30 * scale }}>{bodyText(27 * scale)}</div>
        </div>
        {rule}
        {art(true)}
        {rule}
        <div style={{ display: "flex", flexDirection: "column", marginTop: (tall ? 40 : 20) * scale, marginBottom: (tall ? 44 : 22) * scale }}>{headText(fs)}</div>
      </div>
    );
  } else if (variant === 4) {
    // Pashapashi: headline upore, bame lekha, dane chobi
    content = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", marginTop: (tall ? 76 : 40) * scale, marginBottom: (tall ? 52 : 26) * scale }}>{headText(fs * 1.1)}</div>
        {rule}
        <div style={{ display: "flex", flex: 1 }}>
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: W * 0.36, gap: 30 * scale }}>
            <div style={{ display: "flex", width: 90 * scale, height: 6 * scale, background: accent }} />
            {bodyText(31 * scale)}
            {i.heroLabel ? <div style={{ display: "flex", color: accent, fontSize: 19 * scale, letterSpacing: 2 * scale, ...monoStyle }}>{i.heroLabel.toUpperCase()}</div> : null}
          </div>
          <div style={{ display: "flex", flex: 1, position: "relative", marginRight: -pad, marginLeft: 16 * scale }}>
            {bg ? <img src={bg} style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", objectFit: fit }} /> : null}
            {/* bam pasher alor rekha hothat kata na lage */}
            <div style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: "22%", display: "flex", backgroundImage: `linear-gradient(to right, ${dark}, ${dark}00)` }} />
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>{footer}</div>
      </div>
    );
  } else if (variant === 5) {
    // Checklist: headline, chobi, 01-02-03 point
    const list = (i.points && i.points.length ? i.points : tag).filter(Boolean).slice(0, tall ? 3 : 2);
    content = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", marginTop: (tall ? 56 : 28) * scale, marginBottom: (tall ? 36 : 16) * scale }}>{headText(fs)}</div>
        {rule}
        {art(false)}
        <div style={{ display: "flex", flexDirection: "column", marginBottom: (tall ? 36 : 18) * scale }}>
          {list.map((p, k) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 32 * scale, borderTop: `1px solid ${line}`, padding: `${(tall ? 22 : 12) * scale}px 0` }}>
              <div style={{ display: "flex", color: accent, fontSize: 24 * scale, fontWeight: 700, ...monoStyle }}>{String(k + 1).padStart(2, "0")}</div>
              <div style={{ display: "flex", flex: 1, color: cream, fontSize: 28 * scale, lineHeight: 1.3, ...serif }}>{p}</div>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (variant === 6) {
    // Lime block: upore lime rong er bhitor kalo headline
    content = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", background: accent, margin: `${-48 * scale}px ${-pad}px 0`, padding: `${48 * scale}px ${pad}px ${(tall ? 58 : 32) * scale}px` }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 * scale, color: dark, fontSize: 20 * scale, fontWeight: 700, letterSpacing: 3 * scale, ...monoStyle }}>
            <div style={{ display: "flex", width: 16 * scale, height: 16 * scale, background: dark }} />
            {series}
          </div>
          <div style={{ display: "flex", color: dark, fontSize: fs * 1.12, lineHeight: 1.08, marginTop: (tall ? 58 : 28) * scale }}>{head}</div>
          {acc ? <div style={{ display: "flex", alignSelf: "flex-start", background: dark, color: accent, fontSize: fs * 0.82, lineHeight: 1.15, padding: `${12 * scale}px ${20 * scale}px`, marginTop: 20 * scale }}>{acc}</div> : null}
        </div>
        {art(true)}
        {rule}
        <div style={{ display: "flex", maxWidth: "82%", marginTop: (tall ? 32 : 18) * scale, marginBottom: (tall ? 40 : 20) * scale }}>{bodyText(27 * scale)}</div>
      </div>
    );
  } else if (variant === 7) {
    // Boro headline: lekha-i mukhyo, chobi niche
    const big = fs * (total > 44 ? 1.28 : 1.5);
    content = (
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", flexDirection: "column", marginTop: (tall ? 64 : 30) * scale }}>{headText(big)}</div>
        <div style={{ display: "flex", width: 160 * scale, height: 10 * scale, background: accent, marginTop: (tall ? 36 : 20) * scale }} />
        <div style={{ display: "flex", maxWidth: "80%", marginTop: (tall ? 30 : 16) * scale }}>{bodyText(29 * scale)}</div>
        {art(true)}
      </div>
    );
  }

  const el = (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: dark, position: "relative", padding: `${48 * scale}px ${pad}px ${52 * scale}px`, ...(display ? { fontFamily: display } : {}) }}>
      {/* chowra (16:9) design e chobi dan pashe */}
      {wide && bg ? <img src={bg} style={{ position: "absolute", right: 0, top: H * 0.05, width: W * 0.52, height: H * 0.62, objectFit: fit }} /> : null}
      {/* sukkho grid line */}
      <div style={{ position: "absolute", top: 0, bottom: 0, left: W * 0.34, width: 1, display: "flex", background: line }} />
      <div style={{ position: "absolute", top: 0, bottom: 0, left: W * 0.66, width: 1, display: "flex", background: line }} />

      {/* center design: char konay lime bracket */}
      {variant === 2 ? ([["top", "left"], ["top", "right"], ["bottom", "left"], ["bottom", "right"]] as const).map(([v, h]) => (
        <div key={v + h} style={{ position: "absolute", display: "flex", [v]: 24 * scale, [h]: 24 * scale, width: 70 * scale, height: 70 * scale, [v === "top" ? "borderTop" : "borderBottom"]: `${4 * scale}px solid ${accent}`, [h === "left" ? "borderLeft" : "borderRight"]: `${4 * scale}px solid ${accent}` }} />
      )) : null}

      {variant >= 3 ? (
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          {variant === 6 || extra?.ownLabel ? null : label}
          {content}
          {variant === 4 || extra?.ownFooter ? null : footer}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {/* upore label */}
      {label}

      {variant === 1 ? picture : headline}
      {wide ? null : <div style={{ display: "flex", height: 1, background: line, marginTop: (variant === 1 ? 0 : H > W ? 60 : 30) * scale }} />}
      {variant === 1 ? headline : picture}
      {wide || variant === 1 ? null : <div style={{ display: "flex", height: 1, background: line, marginBottom: (H > W ? 60 : 28) * scale }} />}

      {i.body ? (
        <div style={{ display: "flex", justifyContent: center ? "center" : "flex-start", textAlign: center ? "center" : "left", alignSelf: center ? "center" : "flex-start", color: cream, fontSize: 27 * scale, lineHeight: 1.45, marginBottom: (variant === 1 ? (H > W ? 36 : 20) : H > W ? 64 : 28) * scale, maxWidth: wide ? "46%" : "80%", ...(hasFonts ? { fontFamily: "Serif" } : {}) }}>{i.body}</div>
      ) : null}
      {/* nicher ongsho */}
      {footer}
        </div>
      )}
    </div>
  );
  const fonts = await loadFonts();
  const res = new ImageResponse(el, { width: W, height: H, fonts: fonts.length ? fonts : undefined });
  return Buffer.from(await res.arrayBuffer());
}
