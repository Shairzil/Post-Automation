// Post Studio: Gemini diye designed post (headline, card, logo soho), edit, chobi dekhe caption
import type { Company } from "@prisma/client";
import { chatJSON, cloudflareImage, generateImage, hasCloudflare, imageMode, isQuotaError, mediaMime, mediaRef, readMedia, safeMediaName, saveMedia, uploadDir, visionJSON, type ImageRef } from "./ai";
import { SIZES, composeTemplate } from "./template";
import { ICONS, ICON_KEYS, heroImage, pickIcon } from "./hero";
import { promises as fs } from "fs";
import path from "path";
import { prisma } from "./db";
import { log } from "./agents";

export const STYLES: Record<string, string> = {
  editorial:
    "Premium editorial brand poster: near-black background with very thin grid lines, small monospace series label at top, huge bold extended uppercase headline (first part cream white, last line in the accent color), a single dramatic glowing 3D concept object in the middle on black, thin divider lines, small monospace tagline bottom-left, logo bottom-left, outlined CTA box bottom-right",
  "dark-tech":
    "Dark navy-to-black background with a subtle grid, glowing cyan and lime circuit lines and dots, glassmorphism cards with thin glowing borders, futuristic premium tech look",
  clean: "Clean minimal light background, lots of whitespace, soft shadows, rounded cards, modern sans-serif typography, calm professional look",
  bold: "Bold vibrant gradient background, oversized heavy typography, energetic geometric shapes, high contrast, eye-catching",
  photo: "Realistic professional photo background relevant to the topic (Bangladeshi people and setting) with a dark gradient overlay and bold white text on top",
  corporate: "Corporate professional look, navy and white, structured grid layout, icons, trustworthy and premium",
  festive: "Warm festive Bangladeshi cultural design elements, rich colors, decorative patterns, celebratory mood",
};

export type DesignInput = {
  idea: string;
  headline?: string;
  points?: string;
  style: string;
  customStyle?: string;
  aspect: string; // 1:1 | 4:5 | 9:16 | 16:9
  textLanguage: "English" | "Bangla";
  count: number;
  logoFile?: string;
  refFile?: string;
  // editorial extra (dile AI notun kore likhbe na)
  accentLine?: string;
  series?: string;
  tagline?: string[];
  cta?: string;
  body?: string;
  icon?: string; // hero.ts er icon (shield, medicine, shelf...)
  label?: string; // icon er niche 2-3 word
};

/** Idea/headline lekhar niyom - Auto Content ar Post Studio duitatei */
export const COPY_RULES = `Niyom:
- Headline + accentLine mile ekta purno, shohoj, grammar-thik English/Bangla bakko ba dui bakko hobe, shesh e dari. Alada alada keyword na ("AI SAVES SHELF" bhul, "YOUR STOCK EXPIRES SILENTLY." + "WE MAKE IT SPEAK." thik). Mot 9 word er beshi na.
- Banano tottho EKDOM na: kono percentage, "double sales", client er nam, case study, testimonial, "limited spots" likhbe na jodi Brand/Offer/Focus e na thake.
- cta protita post er bishoy onujayi alada hobe, 2-3 word. "FIND YOUR LEVEL" likhbe na.
- icon: bishoy er shathe shobcheye mele emon ekta, shudhu ei list theke: ${ICON_KEYS.join(", ")}. Ek icon por por bar bar na.
- label: icon er niche 2-3 word er lekha (jemon HUMAN APPROVAL, EXPIRY TRACKED).`;

type Copy = { headline: string; subline: string; points: string[]; accentLine?: string; series?: string; tagline?: string[]; cta?: string; body?: string; icon?: string; label?: string };

/** Headline na dile AI chhoto, punchy lekha banay */
async function designCopy(c: Company, i: DesignInput): Promise<Copy> {
  const pts = (i.points || "").split(/\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, 5);
  if (i.headline?.trim() && (i.style !== "editorial" || i.accentLine)) {
    return { headline: i.headline.trim(), subline: "", points: pts, accentLine: i.accentLine, series: i.series, tagline: i.tagline, cta: i.cta, body: i.body, icon: i.icon, label: i.label };
  }
  const r = await chatJSON<Copy>(
    "Tumi ekjon senior brand designer + copywriter (agency level). Bold, smart, short lekha dao. Banan ar grammar 100% thik rakhbe.",
    `Brand: ${c.name} (${c.industry}). Offer: ${c.offer}. Voice: ${c.brandVoice}
Topic: ${i.idea}
${i.headline ? `Headline already: "${i.headline}" - eta rakho, baki gula banao.` : ""}
Language on image: ${i.textLanguage}
Style (Haeli-X brand er moto): chhoto, confident, smart statement + twist, dui line i dari (.) diye shesh.
Udahoron: "WE DON'T AUTOMATE BROKEN BUSINESSES." + "WE REDESIGN THEM." | "FROM L0 TO L4." + "BY 2030." | "STOCK RUNS OUT SILENTLY." + "NOT ANYMORE."
Generic sales kotha (jemon "AI SAVES MONEY", "TODAY") na.
${COPY_RULES}
JSON: {"headline":"statement, 3-6 word, dari diye shesh","accentLine":"twist, 2-4 word, dari diye shesh","series":"1 word series nam (METHOD/AUTONOMY/PHARMACY/PLAYBOOK/INSIGHT)","body":"chobir niche 1 ta smart line, max 14 word, normal case","tagline":["2 line, max 4 word each - concept/index er moto"],"cta":"2-3 word, shesh word ta main","icon":"list theke 1 ta","label":"2-3 word","subline":"max 8 word","points":["2-3 ta, max 3 word"]}`,
    0.8
  );
  return {
    headline: i.headline?.trim() || r.headline || i.idea.slice(0, 40), accentLine: r.accentLine || "", series: r.series || "INSIGHT",
    tagline: (r.tagline || []).slice(0, 2), cta: r.cta || "", subline: r.subline || "", points: pts.length ? pts : (r.points || []).slice(0, 3),
    body: r.body || "", icon: r.icon, label: r.label,
  };
}

function buildPrompt(c: Company, i: DesignInput, copy: Copy, hasLogo: boolean, hasRef: boolean) {
  const style = i.style === "custom" ? i.customStyle || "modern professional" : STYLES[i.style] || STYLES["dark-tech"];
  return `Design a high-end, professional social media marketing post graphic — the quality a top creative agency would deliver — for the brand "${c.name}" (${c.industry || "business"}).

Topic / message: ${i.idea}

TEXT ON THE IMAGE (render exactly, correctly spelled, ${i.textLanguage === "Bangla" ? "in Bengali script" : "in English"}):
${i.style === "editorial" ? `- Tiny monospace label top-left with a small accent square: "${c.name.toUpperCase()} / ${(copy.series || "INSIGHT").toUpperCase()}"
- Huge bold extended uppercase headline: "${copy.headline.toUpperCase()}"${copy.accentLine ? `, followed by a last line in the accent color: "${copy.accentLine.toUpperCase()}"` : ""}
- Small monospace tagline bottom-left: ${(copy.tagline || []).map((t) => `"${t.toUpperCase()}"`).join(", ")}
- Outlined CTA box bottom-right: "${(copy.cta || "").toUpperCase()}"
- Footer next to logo: "${parentLine(c)}"` : `- Big bold headline: "${copy.headline}"`}
${i.style !== "editorial" && copy.subline ? `- Subheadline: "${copy.subline}"` : ""}
${i.style !== "editorial" && copy.points.length ? `- Small feature chips/pills: ${copy.points.map((p) => `"${p}"`).join(", ")}` : ""}
- Small footer: "${c.name}"${c.website ? ` and "${c.website.replace(/^https?:\/\//, "")}"` : ""}

Visual style: ${style}.${c.brandColors ? ` Brand colors: ${c.brandColors} (use as main accents).` : ""}
Include relevant modern UI elements, icons, mockup cards, charts or illustration that explain the topic visually.
Layout: strong visual hierarchy, headline is the hero, generous spacing, everything readable on a phone, balanced composition, ${i.aspect} format.
${hasLogo ? "Place the provided LOGO image (first attached image) exactly as given, small, in a corner — do not redraw or change it." : ""}
${hasRef ? `Match the overall visual style, layout feel, typography mood and color mood of the provided REFERENCE design (${hasLogo ? "second" : "first"} attached image), but with the new content above — do not copy its text.` : ""}
No spelling mistakes, no gibberish or extra text, no watermark, no fake UI text beyond what is listed.`;
}

/** Free design: Cloudflare background + Haeli-X template e lekha/logo */
function parentLine(c: Company) {
  try {
    return String(JSON.parse(c.autoSettings || "{}").parentLine || "");
  } catch {
    return "";
  }
}

// Editorial design er shob lekha + icon + seed chobir pashe .json e thake, jate pore onno size e hubohu same design banano jay
type DesignSpec = {
  headline: string; accentLine?: string; series?: string; seriesNo?: number; tagline?: string[]; cta?: string; body?: string;
  icon: string; label: string; seed: number; colors: string; accent: string; parentLine: string; logoFile?: string;
};
const specPath = (file: string) => path.join(uploadDir(), `${safeMediaName(file)}.json`);
const heroSize = (W: number, H: number): [number, number] => [W > H ? W * 0.52 : W, H * (W > H ? 0.62 : H > W ? 0.45 : 0.42)];

async function renderSpec(c: Company, d: DesignSpec, aspect: string) {
  const [W, H] = SIZES[aspect] || SIZES["4:5"];
  const [hw, hh] = heroSize(W, H);
  const logoFile = d.logoFile || c.logoFile;
  const png = await composeTemplate({
    background: await heroImage(d.icon, hw, hh, d.accent, d.seed), bgMime: "image/png",
    headline: d.headline, accentLine: d.accentLine, brand: c.name, website: c.website,
    logo: logoFile ? await readMedia(logoFile).catch(() => null) : null, logoMime: logoFile ? mediaMime(logoFile) : undefined,
    colors: d.colors, aspect, editorial: true, fullHero: true, heroLabel: d.label, series: d.series, seriesNo: d.seriesNo,
    tagline: d.tagline, cta: d.cta, parentLine: d.parentLine, body: d.body,
  });
  const file = await saveMedia(png, "png");
  await fs.writeFile(specPath(file), JSON.stringify(d));
  return file;
}

/** Same design, onno size. Editorial hole notun kore aanke; onno chobi hole kete na fele pashe/upore background rong diye bhore. */
export async function resizeDesign(c: Company, file: string, aspect: string) {
  const size = SIZES[aspect];
  if (!size) throw new Error("Size thik na");
  let spec: DesignSpec | null = null;
  try { spec = JSON.parse(await fs.readFile(specPath(file), "utf8")); } catch { /* spec nai */ }
  if (spec) return renderSpec(c, spec, aspect);
  const sharp = (await import("sharp")).default;
  const img = sharp(await readMedia(file)).rotate();
  const [r, g, b] = await img.clone().toColourspace("srgb").removeAlpha().raw().toBuffer(); // kona r rong
  const out = await img.resize({ width: size[0], height: size[1], fit: "contain", background: { r, g, b, alpha: 1 } }).png().toBuffer();
  return saveMedia(out, "png");
}

async function templateDesign(c: Company, i: DesignInput, copy: Copy, layout: number) {
  const editorialMode = i.style === "editorial";
  const style = i.style === "custom" ? i.customStyle || "modern" : STYLES[i.style] || STYLES["dark-tech"];
  const accent = (c.brandColors.match(/#[0-9a-fA-F]{6}/g) || []).find((x) => parseInt(x.slice(1, 3), 16) + parseInt(x.slice(3, 5), 16) > 300) || "#C4F23C";
  const bgPrompt = editorialMode
    ? `A single dramatic abstract 3D concept visual for: ${i.idea}. Visual metaphor (one single large recognizable object that represents this exact topic). Monochrome palette: ONLY glowing lime green (${accent}) light, white highlights and dark grey metal - no blue, no cyan, no pink, no red, no other colors. Subtle dark perspective grid floor, sparks and light trails, cinematic, photorealistic octane render, centered, pure black background with lots of empty black space. Absolutely no text, no letters, no numbers, no symbols, no logo.`
    : `${i.idea}. Background visual for a premium social media marketing post. ${style}.${c.brandColors ? ` Color accents ${c.brandColors}.` : ""} Relevant objects or scene for the topic, cinematic lighting, high detail, depth of field, Bangladesh context if people appear. Leave calm dark empty space for text. Absolutely no text, no letters, no words, no logo, no watermark.`;
  // Editorial: brand er neon icon app nije aanke (free, limit nai). Na parle ager moto Cloudflare chobi.
  const seriesNo = editorialMode ? (await prisma.post.count({ where: { companyId: c.id } })) + 1 + layout : undefined;
  if (editorialMode) {
    const icon = pickIcon(copy.icon, `${copy.headline} ${copy.accentLine || ""} ${i.idea}`);
    try {
      return await renderSpec(c, {
        headline: copy.headline, accentLine: copy.accentLine, series: copy.series, seriesNo, tagline: copy.tagline?.length ? copy.tagline : copy.points.slice(0, 2),
        cta: copy.cta, body: copy.body, icon, label: copy.label?.trim() || ICONS[icon].label, seed: (Date.now() % 100000) + layout,
        colors: c.brandColors, accent, parentLine: parentLine(c), logoFile: i.logoFile,
      }, i.aspect);
    } catch (e: any) { console.error("[hero]", e.message); }
  }
  const bg = await cloudflareImage(bgPrompt);
  const logo = i.logoFile ? await readMedia(i.logoFile).catch(() => null) : null;
  const png = await composeTemplate({
    background: bg.buffer, bgMime: bg.ext === "jpg" ? "image/jpeg" : "image/png",
    headline: copy.headline, subline: copy.subline, points: copy.points,
    brand: c.name, website: c.website, logo, logoMime: i.logoFile ? mediaMime(i.logoFile) : undefined,
    colors: c.brandColors, aspect: i.aspect, layout,
    editorial: editorialMode, accentLine: copy.accentLine, series: copy.series, seriesNo,
    tagline: copy.tagline, cta: copy.cta, parentLine: parentLine(c), body: copy.body,
  });
  return saveMedia(png, "png");
}

export async function designPost(c: Company, i: DesignInput) {
  const copy = await designCopy(c, i);
  const n = Math.min(4, Math.max(1, i.count || 1));
  const mode = imageMode();
  let useTemplate = mode === "cloudflare";
  let results: PromiseSettledResult<string>[] = [];

  if (!useTemplate) {
    const refs: ImageRef[] = [];
    if (i.logoFile) refs.push(await mediaRef(i.logoFile));
    if (i.refFile) refs.push(await mediaRef(i.refFile));
    const prompt = buildPrompt(c, i, copy, !!i.logoFile, !!i.refFile);
    results = await Promise.allSettled(
      Array.from({ length: n }, () => generateImage(prompt, { refs, aspectRatio: i.aspect }).then((r) => saveMedia(r.buffer, r.ext)))
    );
    const allQuota = results.every((r) => r.status === "rejected" && isQuotaError(r.reason));
    if (allQuota && hasCloudflare()) useTemplate = true; // Gemini er limit shesh -> free template
  }
  if (useTemplate) {
    results = [];
    for (let k = 0; k < n; k++) results.push(await templateDesign(c, i, copy, k).then((v) => ({ status: "fulfilled", value: v }) as const, (e) => ({ status: "rejected", reason: e }) as const));
  }

  const files = results.filter((r): r is PromiseFulfilledResult<string> => r.status === "fulfilled").map((r) => r.value);
  if (!files.length) {
    const err = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    throw new Error(err?.reason?.message || "Design banano jay nai");
  }
  await log(c.id, "Post Studio", `${files.length} ta design ready${useTemplate ? " (Cloudflare template)" : ""}: ${copy.headline}`);
  return { files, copy };
}

/** Banano design e change: "headline boro koro", "background blue koro" */
export async function editDesign(c: Company, file: string, instruction: string, aspect?: string, logoFile?: string) {
  if (imageMode() === "cloudflare") {
    throw new Error("Free (Cloudflare template) mode e Edit hoy na - upore headline/point/idea bodle abar 'Design banao' chapun");
  }
  const refs: ImageRef[] = [await mediaRef(file)];
  if (logoFile) refs.push(await mediaRef(logoFile));
  const prompt = `Edit the attached social media post design (first image). Keep the same overall design, brand and all text unless the instruction says otherwise.
Change: ${instruction}
${logoFile ? "Keep the brand logo exactly as the second attached image." : ""}
Keep text correctly spelled. No watermark.`;
  const r = await generateImage(prompt, { refs, aspectRatio: aspect });
  const out = await saveMedia(r.buffer, r.ext);
  await log(c.id, "Post Studio", `Design edit: ${instruction.slice(0, 80)}`);
  return out;
}

/** Chobi dekhe platform onujayi caption + hashtag */
export async function captionFromImage(c: Company, file: string, platform: string, extra = "") {
  const lang = c.language === "English" ? "English" : c.language === "Banglish" ? "Banglish (Bangla in English letters)" : "Bangla (Bengali script)";
  const rules: Record<string, string> = {
    FACEBOOK: "Facebook: hook first line, problem → solution, 80-150 word, ✅ bullet benefits, clear CTA (inbox/comment 'DEMO'), 5-8 hashtags",
    INSTAGRAM: "Instagram: punchy hook, short lines, emojis ok, CTA, 10-15 hashtags",
    LINKEDIN: "LinkedIn: professional, insight first, 100-180 word, 3 hashtags",
  };
  const ask = `You are ${c.name}'s social media copywriter. Look at this post image and write the post caption.
Brand: ${c.name} (${c.industry}). Offer: ${c.offer}. Audience: ${c.audience}. Voice: ${c.brandVoice}.
${rules[platform] || rules.FACEBOOK}
Write the caption in ${lang}. ${extra}
JSON: {"caption":"... (hashtag chara)","hashtags":["#..."]}`;
  let r: { caption: string; hashtags: string[] };
  try {
    r = await visionJSON<{ caption: string; hashtags: string[] }>(ask, await mediaRef(file));
  } catch {
    // chobi dekhar model na thakle (shudhu Groq) - lekha theke caption
    r = await chatJSON<{ caption: string; hashtags: string[] }>("Tumi social media copywriter.", ask.replace("Look at this post image and write", "Write") + (extra ? "" : "\n(Chobi dekha jacche na - brand info theke likho)"));
  }
  return { caption: r.caption || "", hashtags: (r.hashtags || []).map((h) => (h.startsWith("#") ? h : "#" + h)).join(" ") };
}
