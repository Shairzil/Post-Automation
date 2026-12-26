// AI call: lekha = Groq (na thakle OpenRouter), chobi = fal.ai / Gemini / OpenRouter / Cloudflare (free)
import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";

const OR_URL = "https://openrouter.ai/api/v1/chat/completions";
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models";

type Msg = { role: "system" | "user" | "assistant"; content: string };

const has = (k: string) => !!(process.env[k] || "").trim();

/** fal.ai taka kate - .env e USE_FAL="true" na dile kothao use hoy na */
export const falOn = () => has("FAL_KEY") && (process.env.USE_FAL || "").toLowerCase().trim() === "true";

export const hasCloudflare = () => has("CLOUDFLARE_ACCOUNT_ID") && has("CLOUDFLARE_API_TOKEN");

/** Chobi kon provider e: IMAGE_PROVIDER dile oita, na hole Gemini > OpenRouter > Cloudflare */
export function imageMode(): "fal" | "gemini" | "openrouter" | "cloudflare" | "" {
  const pref = (process.env.IMAGE_PROVIDER || "").toLowerCase().trim();
  if (pref === "fal" && falOn()) return "fal";
  if (pref === "cloudflare" && hasCloudflare()) return "cloudflare";
  if (pref === "gemini" && has("GEMINI_API_KEY")) return "gemini";
  if (pref === "openrouter" && has("OPENROUTER_API_KEY")) return "openrouter";
  if (falOn()) return "fal";
  if (hasCloudflare()) return "cloudflare"; // free
  if (has("GEMINI_API_KEY")) return "gemini";
  if (has("OPENROUTER_API_KEY")) return "openrouter";
  return "";
}

/** Kon provider active - Settings/README te dekhano jay */
export function aiProviders() {
  const m = imageMode();
  return {
    fal: falOn(),
    text: has("GROQ_API_KEY") ? "Groq" : has("OPENROUTER_API_KEY") ? "OpenRouter" : "",
    image: m === "fal" ? `fal.ai (${process.env.FAL_IMAGE_MODEL || "nano-banana"})${hasCloudflare() ? " · credit shesh hole Cloudflare" : ""}` : m === "gemini" ? `Gemini${hasCloudflare() ? " (limit shesh hole Cloudflare)" : ""}` : m === "openrouter" ? "OpenRouter" : m === "cloudflare" ? "Cloudflare FLUX + Haeli-X template (free)" : "",
  };
}

export const isQuotaError = (e: unknown) => /(429|402|quota|RESOURCE_EXHAUSTED|billing|balance|insufficient|credit)/i.test(String((e as Error)?.message || e));

/** fal.ai - Gemini er nano-banana (ba onno model). refs thakle edit endpoint e (logo/reference/edit). */
async function falImage(prompt: string, refs: ImageRef[], aspectRatio?: string) {
  const model = refs.length ? process.env.FAL_EDIT_MODEL || "fal-ai/nano-banana/edit" : process.env.FAL_IMAGE_MODEL || "fal-ai/nano-banana";
  const input: Record<string, unknown> = { prompt, num_images: 1, output_format: "png", sync_mode: true };
  if (aspectRatio) input.aspect_ratio = aspectRatio;
  if (refs.length) input.image_urls = refs.map(dataUrl);
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://fal.run/${model}`, {
      method: "POST",
      headers: { Authorization: `Key ${process.env.FAL_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const text = await res.text();
    if (res.ok) {
      let data: any = {};
      try { data = JSON.parse(text); } catch { /* ignore */ }
      const url: string | undefined = data?.images?.[0]?.url;
      if (url) {
        if (url.startsWith("data:")) return parseDataUrl(url);
        const img = await fetch(url);
        const ct = img.headers.get("content-type") || "image/png";
        return { buffer: Buffer.from(await img.arrayBuffer()), ext: ct.includes("jpeg") ? "jpg" : ct.includes("webp") ? "webp" : "png" };
      }
      lastErr = "fal.ai kono image dey nai - prompt ektu bodle abar chesta korun";
    } else {
      lastErr = `fal.ai ${res.status}: ${text.slice(0, 300)}`;
      if (res.status === 401) throw new Error("fal.ai key bhul (.env e FAL_KEY check korun)");
      if (res.status === 402 || /balance|credit|insufficient/i.test(text)) throw new Error(`fal.ai credit shesh (billing): ${text.slice(0, 200)}`);
      if (res.status === 422 && input.aspect_ratio) delete input.aspect_ratio;
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(lastErr);
}

/** Cloudflare Workers AI (FLUX) - free daily limit. Chobir moddhe lekha thik ashe na, tai background hisebe use hoy. */
export async function cloudflareImage(prompt: string): Promise<{ buffer: Buffer; ext: string }> {
  if (!hasCloudflare()) throw new Error(".env e CLOUDFLARE_ACCOUNT_ID ar CLOUDFLARE_API_TOKEN din");
  const model = process.env.CLOUDFLARE_IMAGE_MODEL || "@cf/black-forest-labs/flux-1-schnell";
  const url = `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`;
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: prompt.slice(0, 2000), steps: 8 }),
    });
    const ct = res.headers.get("content-type") || "";
    if (res.ok && ct.startsWith("image/")) return { buffer: Buffer.from(await res.arrayBuffer()), ext: ct.includes("jpeg") ? "jpg" : "png" };
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.result?.image) return { buffer: Buffer.from(data.result.image, "base64"), ext: "jpg" };
    lastErr = `Cloudflare ${res.status}: ${JSON.stringify(data?.errors || data).slice(0, 300)}`;
    if (res.status === 401 || res.status === 403) throw new Error(`Cloudflare token/account bhul ba Workers AI permission nai: ${lastErr}`);
    if (res.status === 429) lastErr += " (aajker free limit shesh - kal abar cholbe)";
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(lastErr);
}

function textTarget(online: boolean) {
  if (has("GROQ_API_KEY")) {
    return {
      name: "Groq",
      url: GROQ_URL,
      headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      // groq/compound nije web search kore
      model: online ? process.env.GROQ_RESEARCH_MODEL || "groq/compound" : process.env.GROQ_TEXT_MODEL || "openai/gpt-oss-120b",
    };
  }
  if (has("OPENROUTER_API_KEY")) {
    const m = process.env.OPENROUTER_TEXT_MODEL || "openai/gpt-oss-120b";
    return { name: "OpenRouter", url: OR_URL, headers: orHeaders(), model: online ? `${m}:online` : m };
  }
  throw new Error(".env e GROQ_API_KEY (console.groq.com) dewa nai");
}

function orHeaders() {
  return {
    Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
    "X-Title": "Haeli-X Marketing Agent",
  };
}

export async function chat(messages: Msg[], opts: { json?: boolean; temperature?: number; online?: boolean } = {}) {
  const t = textTarget(!!opts.online);
  const body: Record<string, unknown> = { model: t.model, messages, temperature: opts.temperature ?? 0.7 };
  if (opts.json) body.response_format = { type: "json_object" };

  let lastErr = "";
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(t.url, { method: "POST", headers: t.headers, body: JSON.stringify(body) });
    if (res.ok) {
      const data = await res.json();
      const text: string = data?.choices?.[0]?.message?.content ?? "";
      if (text.trim()) return text;
      lastErr = "AI khali uttor dilo";
    } else {
      const errText = (await res.text()).slice(0, 300);
      lastErr = `${t.name} ${res.status}: ${errText}`;
      // kichu model JSON mode support kore na / JSON validate fail -> chara abar try
      if (res.status === 400 && body.response_format) delete body.response_format;
      // Groq free tier limit -> ektu beshi opekkha
      if (res.status === 429) { await new Promise((r) => setTimeout(r, 8000 * (attempt + 1))); continue; }
      if (res.status === 401) throw new Error(`${t.name} key bhul (.env check korun)`);
    }
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
  }
  throw new Error(lastErr);
}

/** AI theke JSON ber kore ane (```json block ba extra text thakleo) */
export function extractJson<T>(text: string): T {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```json|```/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.search(/[\[{]/);
    const endObj = cleaned.lastIndexOf("}");
    const endArr = cleaned.lastIndexOf("]");
    const end = Math.max(endObj, endArr);
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1)) as T;
    throw new Error("AI er JSON porte parlam na: " + cleaned.slice(0, 200));
  }
}

export async function chatJSON<T>(system: string, user: string, temperature = 0.7): Promise<T> {
  const text = await chat(
    [
      { role: "system", content: system + "\n\nShudhu valid JSON return korbe. Kono extra lekha na." },
      { role: "user", content: user },
    ],
    { json: true, temperature }
  );
  return extractJson<T>(text);
}

export type ImageRef = { buffer: Buffer; mime: string };

function dataUrl(r: ImageRef) {
  return `data:${r.mime};base64,${r.buffer.toString("base64")}`;
}

function geminiHeaders() {
  return { "x-goog-api-key": String(process.env.GEMINI_API_KEY), "Content-Type": "application/json" };
}

function parseDataUrl(url: string) {
  const m = url.match(/^data:image\/(\w+);base64,(.+)$/);
  if (!m) throw new Error("Image data bujhte parlam na");
  return { buffer: Buffer.from(m[2], "base64"), ext: m[1] === "jpeg" ? "jpg" : m[1] };
}

/** Google Gemini (aistudio key) diye sorasori image */
async function geminiImage(prompt: string, refs: ImageRef[], aspectRatio?: string) {
  const model = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
  const generationConfig: Record<string, unknown> = { responseModalities: ["TEXT", "IMAGE"] };
  if (aspectRatio) generationConfig.imageConfig = { aspectRatio };
  const body = {
    contents: [{ role: "user", parts: [{ text: prompt }, ...refs.map((r) => ({ inline_data: { mime_type: r.mime, data: r.buffer.toString("base64") } }))] }],
    generationConfig,
  };
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, { method: "POST", headers: geminiHeaders(), body: JSON.stringify(body) });
    if (res.ok) {
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const img = parts.find((p: any) => p.inlineData?.data || p.inline_data?.data);
      if (img) {
        const d = img.inlineData || img.inline_data;
        const mime = String(d.mimeType || d.mime_type || "image/png");
        return { buffer: Buffer.from(d.data, "base64"), ext: mime.includes("jpeg") ? "jpg" : mime.split("/")[1] || "png" };
      }
      lastErr = `Gemini image dey nai (${data?.candidates?.[0]?.finishReason || "unknown"}) - prompt ektu bodle abar chesta korun`;
    } else {
      const t = (await res.text()).slice(0, 300);
      lastErr = `Gemini ${res.status}: ${t}`;
      if (res.status === 400 && t.includes("imageConfig")) delete generationConfig.imageConfig;
      if (res.status === 429) lastErr += " (free limit shesh - Google AI Studio e billing chalu korun ba pore chesta korun)";
      if (res.status === 401 || res.status === 403) throw new Error(`Gemini key bhul ba permission nai: ${t}`);
    }
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  throw new Error(lastErr);
}

async function openrouterImage(prompt: string, refs: ImageRef[], aspectRatio?: string) {
  const content = refs.length
    ? [{ type: "text", text: prompt }, ...refs.map((r) => ({ type: "image_url", image_url: { url: dataUrl(r) } }))]
    : prompt;
  const body: Record<string, unknown> = {
    model: process.env.OPENROUTER_IMAGE_MODEL || "google/gemini-2.5-flash-image",
    messages: [{ role: "user", content }],
    modalities: ["image", "text"],
  };
  if (aspectRatio) body.image_config = { aspect_ratio: aspectRatio };
  let lastErr = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(OR_URL, { method: "POST", headers: orHeaders(), body: JSON.stringify(body) });
    if (!res.ok) {
      lastErr = `Image API ${res.status}: ${(await res.text()).slice(0, 300)}`;
      if (res.status === 400 && body.image_config) delete body.image_config;
      continue;
    }
    const data = await res.json();
    const url: string | undefined = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (!url) { lastErr = "Image model kono image dey nai (abar chesta korun ba prompt bodlan)"; continue; }
    if (url.startsWith("data:")) return parseDataUrl(url);
    const img = await fetch(url);
    return { buffer: Buffer.from(await img.arrayBuffer()), ext: "png" };
  }
  throw new Error(lastErr);
}

/** Chobi banay (Gemini). refs dile oi chobi (logo/reference/edit) dekhe banay. */
export async function generateImage(
  prompt: string,
  opts: { refs?: ImageRef[]; aspectRatio?: string } = {}
): Promise<{ buffer: Buffer; ext: string }> {
  const mode = imageMode();
  try {
    if (mode === "fal") return await falImage(prompt, opts.refs || [], opts.aspectRatio);
    if (mode === "gemini") return await geminiImage(prompt, opts.refs || [], opts.aspectRatio);
    if (mode === "openrouter") return await openrouterImage(prompt, opts.refs || [], opts.aspectRatio);
  } catch (e) {
    // fal/Gemini/OpenRouter er credit/limit shesh -> Cloudflare free
    if (isQuotaError(e) && hasCloudflare()) return cloudflareImage(prompt);
    throw e;
  }
  if (mode === "cloudflare") return cloudflareImage(prompt);
  throw new Error("Chobi banate .env e CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN (free) ba GEMINI_API_KEY din - Groq chobi banate pare na");
}

/** Chobi dekhe lekha (caption) - Gemini, na hole OpenRouter, na hole Groq vision */
export async function visionJSON<T>(prompt: string, image: ImageRef): Promise<T> {
  const full = prompt + "\n\nShudhu valid JSON return korbe.";
  if (has("GEMINI_API_KEY")) {
    const model = process.env.GEMINI_TEXT_MODEL || "gemini-2.5-flash";
    const res = await fetch(`${GEMINI_URL}/${model}:generateContent`, {
      method: "POST", headers: geminiHeaders(),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: full }, { inline_data: { mime_type: image.mime, data: image.buffer.toString("base64") } }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
    return extractJson<T>(text);
  }
  const groq = has("GROQ_API_KEY") && !has("OPENROUTER_API_KEY");
  const res = await fetch(groq ? GROQ_URL : OR_URL, {
    method: "POST",
    headers: groq ? { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" } : orHeaders(),
    body: JSON.stringify({
      model: groq ? process.env.GROQ_VISION_MODEL || "meta-llama/llama-4-scout-17b-16e-instruct" : process.env.OPENROUTER_VISION_MODEL || "google/gemini-2.5-flash",
      messages: [{ role: "user", content: [{ type: "text", text: full }, { type: "image_url", image_url: { url: dataUrl(image) } }] }],
      temperature: 0.7,
    }),
  });
  if (!res.ok) throw new Error(`Vision API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return extractJson<T>(data?.choices?.[0]?.message?.content || "");
}

// ---------- media files ----------
export function uploadDir() {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR || "uploads");
}

export async function saveMedia(buffer: Buffer, ext: string): Promise<string> {
  await fs.mkdir(uploadDir(), { recursive: true });
  const name = `${Date.now()}-${randomBytes(6).toString("hex")}.${ext.replace(/[^a-z0-9]/gi, "")}`;
  await fs.writeFile(path.join(uploadDir(), name), buffer);
  return name;
}

export function safeMediaName(name: string) {
  if (!/^[\w.-]+$/.test(name) || name.includes("..")) throw new Error("Bhul file name");
  return name;
}

export async function readMedia(name: string): Promise<Buffer> {
  return fs.readFile(path.join(uploadDir(), safeMediaName(name)));
}

export function mediaMime(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  const map: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
    mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
    mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", aac: "audio/aac", ogg: "audio/ogg",
  };
  return map[ext || ""] || "application/octet-stream";
}

export async function mediaRef(name: string): Promise<ImageRef> {
  return { buffer: await readMedia(name), mime: mediaMime(name) };
}

export function publicMediaUrl(name: string) {
  return `${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}/api/media/${name}`;
}
