// SEO: website audit, keyword plan, SEO blog post
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { keywordIdeas } from "./google";

type Check = { key: string; ok: boolean; text: string; weight: number };

function pick(html: string, re: RegExp) {
  const m = html.match(re);
  return m ? m[1].replace(/\s+/g, " ").trim() : "";
}

async function head(url: string) {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(10_000) });
    return r.ok;
  } catch { return false; }
}

/** Website er technical + on-page check, tarpor AI diye kaj er list */
export async function auditSite(companyId: string, rawUrl: string) {
  const url = new URL(/^https?:\/\//.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
  const t0 = Date.now();
  let html = "", status = 0, finalUrl = url.toString();
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (HaeliX SEO audit)" }, signal: AbortSignal.timeout(20_000) });
    status = res.status;
    finalUrl = res.url || finalUrl;
    html = (await res.text()).slice(0, 2_000_000);
  } catch (e: any) {
    throw new Error(`Website khola jay nai: ${e.message}`);
  }
  const ms = Date.now() - t0;
  const title = pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
  const desc = pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) || pick(html, /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
  const h1s = html.match(/<h1[\s>]/gi)?.length || 0;
  const h2s = html.match(/<h2[\s>]/gi)?.length || 0;
  const imgs = html.match(/<img\b[^>]*>/gi) || [];
  const noAlt = imgs.filter((i) => !/\balt=["'][^"']+["']/i.test(i)).length;
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const words = text ? text.split(" ").length : 0;
  const origin = new URL(finalUrl).origin;
  const [robots, sitemap] = await Promise.all([head(`${origin}/robots.txt`), head(`${origin}/sitemap.xml`)]);
  const checks: Check[] = [
    { key: "https", ok: finalUrl.startsWith("https://"), text: "HTTPS (secure) site", weight: 10 },
    { key: "status", ok: status === 200, text: `Page thik moto khule (status ${status})`, weight: 10 },
    { key: "speed", ok: ms < 2500, text: `Server response ${ms} ms (2.5s er kom valo)`, weight: 8 },
    { key: "title", ok: title.length >= 25 && title.length <= 65, text: `Title ${title.length} character (25-65 valo): "${title.slice(0, 80)}"`, weight: 10 },
    { key: "desc", ok: desc.length >= 70 && desc.length <= 160, text: `Meta description ${desc.length} character (70-160 valo)`, weight: 8 },
    { key: "h1", ok: h1s === 1, text: `H1 heading ${h1s} ta (thik 1 ta valo)`, weight: 7 },
    { key: "h2", ok: h2s >= 2, text: `H2 sub-heading ${h2s} ta`, weight: 4 },
    { key: "alt", ok: noAlt === 0, text: `${imgs.length} ta chobir moddhe ${noAlt} tay alt text nai`, weight: 5 },
    { key: "words", ok: words >= 300, text: `Page e ${words} ta shobdo (300+ valo)`, weight: 6 },
    { key: "viewport", ok: /<meta[^>]+name=["']viewport["']/i.test(html), text: "Mobile viewport tag", weight: 8 },
    { key: "canonical", ok: /<link[^>]+rel=["']canonical["']/i.test(html), text: "Canonical link", weight: 4 },
    { key: "og", ok: /<meta[^>]+property=["']og:title["']/i.test(html), text: "Facebook share (Open Graph) tag", weight: 4 },
    { key: "schema", ok: /application\/ld\+json/i.test(html), text: "Schema (structured data) - Google e rating/address dekhay", weight: 5 },
    { key: "lang", ok: /<html[^>]+lang=/i.test(html), text: "HTML lang attribute", weight: 2 },
    { key: "robots", ok: robots, text: "robots.txt ache", weight: 3 },
    { key: "sitemap", ok: sitemap, text: "sitemap.xml ache", weight: 6 },
    { key: "noindex", ok: !/<meta[^>]+content=["'][^"']*noindex/i.test(html), text: "Page Google e index hote parbe (noindex nai)", weight: 10 },
  ];
  const total = checks.reduce((a, c) => a + c.weight, 0);
  const score = Math.round((checks.filter((c) => c.ok).reduce((a, c) => a + c.weight, 0) / total) * 100);

  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const ai = await chatJSON<{ summary: string; fixes: { priority: string; task: string; why: string }[]; title: string; description: string }>(
    "Tumi ekjon SEO expert. Bangladesh er choto business er jonno shohoj bhashay, kaj er list dao (ki korte hobe, keno). Banglish e lekho.",
    `Company: ${c.name} (${c.industry})\nOffer: ${c.offer}\nURL: ${finalUrl}\nTitle: ${title}\nDescription: ${desc}
Check fol:\n${checks.map((x) => `${x.ok ? "OK" : "PROBLEM"} - ${x.text}`).join("\n")}
Page text (shuru): ${text.slice(0, 1500)}
JSON: {"summary":"2 line","fixes":[{"priority":"HIGH|MEDIUM|LOW","task":"ki korte hobe","why":"keno"}],"title":"notun title (<=60 char)","description":"notun meta description (<=155 char)"}`,
    0.3
  );
  const doc = await prisma.seoDoc.create({
    data: { companyId, kind: "AUDIT", title: `Audit: ${new URL(finalUrl).hostname}`, content: JSON.stringify({ url: finalUrl, score, ms, checks, ...ai }) },
  });
  return doc;
}

/** Keyword plan: AI cluster + (Google Ads connect thakle) ashol mashik search */
export async function keywordPlan(companyId: string, topic: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const ai = await chatJSON<{ clusters: { name: string; intent: string; keywords: string[]; contentIdea: string }[] }>(
    "Tumi SEO keyword researcher. Bangladesh er manush Google e jemon kore khoje (English, Banglish, kichu Bangla) - local (Dhaka, area) shoho.",
    `Business: ${c.name} - ${c.offer}\nTopic: ${topic}\nJSON: {"clusters":[{"name":"","intent":"INFO|COMMERCIAL|LOCAL","keywords":["6-10 ta"],"contentIdea":"ei cluster er jonno ki page/blog"}]} (5-7 ta cluster)`,
    0.5
  );
  let volumes: any[] = [];
  let note = "Mashik search sankhya dekhte Ads Channels e Google Ads connect korun.";
  if (c.googleRefresh && c.gadsCustomerId && process.env.GOOGLE_ADS_DEV_TOKEN) {
    try {
      const seeds = (ai.clusters || []).flatMap((x) => x.keywords || []).slice(0, 10);
      volumes = await keywordIdeas(c, seeds.length ? seeds : [topic]);
      note = "Search sankhya Google Keyword Planner theke (Bangladesh).";
    } catch (e: any) { note = `Keyword Planner: ${e.message}`; }
  }
  return prisma.seoDoc.create({ data: { companyId, kind: "KEYWORDS", title: `Keywords: ${topic}`.slice(0, 120), content: JSON.stringify({ topic, clusters: ai.clusters || [], volumes, note }) } });
}

/** SEO blog post: title, meta, outline, puro lekha, FAQ */
export async function writeBlog(companyId: string, keyword: string, extra = "") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const r = await chatJSON<{ title: string; slug: string; metaDescription: string; body: string; faq: { q: string; a: string }[] }>(
    "Tumi SEO content writer. Manusher jonno upokari, shotti lekha (Google helpful content). Keyword natural bhabe. FAQ te je tottho nai (dam, tarikh) ta banabe na - [ekhane dam likhun] moto placeholder dao.",
    `Company: ${c.name}\nOffer: ${c.offer}\nFAQ: ${c.faq.slice(0, 2000)}\nMain keyword: ${keyword}\n${extra ? `Extra: ${extra}\n` : ""}Language: ${c.language === "English" ? "English" : "Bangla"}
JSON: {"title":"<=60 char, keyword shoho","slug":"url-slug","metaDescription":"<=155 char","body":"900-1300 shobdo, markdown (## heading, list), shesh e company r CTA","faq":[{"q":"","a":""}]}`,
    0.6
  );
  return prisma.seoDoc.create({ data: { companyId, kind: "BLOG", title: String(r.title || keyword).slice(0, 150), content: JSON.stringify({ keyword, ...r }) } });
}
