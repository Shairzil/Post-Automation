// Auto Content agent: page analyze -> research -> post idea -> Gemini design -> caption -> bulk schedule
import type { Company, SocialAccount } from "@prisma/client";
import { prisma } from "./db";
import { chat, extractJson } from "./ai";
import { graph, isTest } from "./social";
import { log } from "./agents";
import { COPY_RULES, captionFromImage, designPost } from "./studio";

export type AutoSettings = {
  accountId: string; // kon Facebook page
  platforms: string[]; // FACEBOOK, INSTAGRAM
  perDay: number; // din e koyta post
  times: string[]; // "11:00", "20:00" (khali = analysis er best time)
  daysAhead: number; // koto diner post ekbare
  style: string;
  aspect: string;
  textLanguage: "English" | "Bangla";
  autoApprove: boolean; // true = nije post hobe, false = Draft (apni dekhe approve)
  research: boolean; // web research (Groq compound / OpenRouter :online)
  topics: string; // apnar deya bishoy/offer jeta focus korbe
  tz: string; // "+06:00"
  parentLine: string; // logo r pashe choto lekha, jemon "An ImPower Technologies Inc. company"
};

export const DEFAULT_SETTINGS: AutoSettings = {
  accountId: "", platforms: ["FACEBOOK"], perDay: 2, times: [], daysAhead: 7, style: "editorial", aspect: "4:5",
  textLanguage: "English", autoApprove: false, research: false, topics: "", tz: "+06:00", parentLine: "",
};

export function readSettings(c: Company): AutoSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(c.autoSettings || "{}") };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

// ---------------- job progress (UI te dekhanor jonno) ----------------
type Job = { running: boolean; step: string; done: number; total: number; made: number; error: string; fails: number; lastFail: string; startedAt: number };
const g = globalThis as unknown as { hxJobs?: Map<string, Job> };
const jobs = (g.hxJobs ||= new Map());
export const jobStatus = (cid: string) => jobs.get(cid) || null;
const setJob = (cid: string, j: Partial<Job>) => jobs.set(cid, { ...(jobs.get(cid) as Job), ...j });

async function pageAccount(c: Company, s: AutoSettings) {
  const where = { companyId: c.id, platform: "FACEBOOK" };
  return (s.accountId && (await prisma.socialAccount.findFirst({ where: { ...where, id: s.accountId } }))) ||
    (await prisma.socialAccount.findFirst({ where: { ...where, externalId: { not: "TEST" } } })) ||
    (await prisma.socialAccount.findFirst({ where }));
}

// ================= 1. PAGE ANALYSIS =================
type PagePost = { text: string; time: string; reactions: number; comments: number; shares: number; score: number; hasImage: boolean };

async function fetchPageData(acc: SocialAccount) {
  if (isTest(acc)) return { info: null as any, posts: [] as PagePost[] };
  const info = await graph(acc.externalId, acc.accessToken, "GET", {
    fields: "name,about,category,description,website,followers_count,fan_count",
  }).catch(() => null);
  const d = await graph(`${acc.externalId}/posts`, acc.accessToken, "GET", {
    fields: "message,created_time,full_picture,reactions.summary(true).limit(0),comments.summary(true).limit(0),shares",
    limit: 50,
  }).catch(() => ({ data: [] }));
  const posts: PagePost[] = (d.data || []).map((x: any) => {
    const reactions = x.reactions?.summary?.total_count || 0, comments = x.comments?.summary?.total_count || 0, shares = x.shares?.count || 0;
    return { text: (x.message || "").slice(0, 300), time: x.created_time, reactions, comments, shares, score: reactions + comments * 3 + shares * 5, hasImage: !!x.full_picture };
  });
  return { info, posts };
}

function bestHours(posts: PagePost[], tz: string) {
  const sign = tz.startsWith("-") ? -1 : 1;
  const [h, m] = tz.slice(1).split(":").map(Number);
  const offsetMin = sign * (h * 60 + (m || 0));
  const byHour = new Map<number, { n: number; score: number }>();
  for (const p of posts) {
    const d = new Date(p.time);
    const local = (d.getUTCHours() * 60 + d.getUTCMinutes() + offsetMin + 1440) % 1440;
    const hour = Math.floor(local / 60);
    const e = byHour.get(hour) || { n: 0, score: 0 };
    byHour.set(hour, { n: e.n + 1, score: e.score + p.score });
  }
  return [...byHour.entries()].map(([hour, v]) => ({ hour, avg: v.score / v.n, n: v.n })).sort((a, b) => b.avg - a.avg).slice(0, 4);
}

export type Analysis = {
  summary: string;
  audience: string;
  whatWorks: string[];
  avoid: string[];
  pillars: { name: string; why: string }[];
  bestTimes: string[];
  trends: string[];
  stats?: { followers: number; posts: number; avgEngagement: number; top: { text: string; score: number }[] };
  at?: string;
};

export async function analyzePage(companyId: string): Promise<Analysis> {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const s = readSettings(c);
  const acc = await pageAccount(c, s);
  const { info, posts } = acc ? await fetchPageData(acc) : { info: null, posts: [] as PagePost[] };
  const top = [...posts].sort((a, b) => b.score - a.score).slice(0, 8);
  const low = [...posts].sort((a, b) => a.score - b.score).slice(0, 5);
  const hours = bestHours(posts, s.tz);
  const avg = posts.length ? posts.reduce((t, p) => t + p.score, 0) / posts.length : 0;

  const prompt = `Tumi ekjon senior social media strategist ar researcher. Ei Facebook page ta analyze kore content strategy dao.

BRAND: ${c.name} | Industry: ${c.industry} | Offer: ${c.offer} | Audience: ${c.audience} | Website: ${c.website}
${s.topics ? `Malik je bishoy e focus chay: ${s.topics}` : ""}
PAGE: ${info ? `${info.name} (${info.category || ""}) - ${info.about || info.description || ""} | followers: ${info.followers_count ?? info.fan_count ?? "?"}` : "(page data nai - brand info theke koro)"}
SHOB POST: ${posts.length} ta, gor engagement score ${avg.toFixed(1)} (reaction + comment x3 + share x5)
SHOBCHEYE VALO POST:
${top.map((p) => `- [${p.score}] ${p.text.replace(/\n/g, " ").slice(0, 160)}`).join("\n") || "(nai)"}
KOM CHOLA POST:
${low.map((p) => `- [${p.score}] ${p.text.replace(/\n/g, " ").slice(0, 120)}`).join("\n") || "(nai)"}
SHOMOY (local hour: gor score): ${hours.map((h) => `${h.hour}:00 → ${h.avg.toFixed(1)} (${h.n} post)`).join(", ") || "(data nai)"}
${s.research ? "Web search kore ei industry te Bangladesh e ekhon ki trend, competitor ra ki post kore, kon content kaj kore - seta o add koro." : ""}

JSON (Bangla te lekho, chhoto):
{"summary":"2-3 line page er obostha","audience":"kara follow kore/target","whatWorks":["..."],"avoid":["..."],
"pillars":[{"name":"content pillar","why":"keno"}],"bestTimes":["HH:MM" 2-4 ta, data na thakle Bangladesh er valo shomoy],"trends":["research theke 3-5 ta idea/trend"]}`;

  const text = await chat([{ role: "user", content: prompt }], {
    json: true, temperature: 0.5, online: s.research,
  });
  const a = extractJson<Analysis>(text);
  a.bestTimes = (a.bestTimes || []).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).slice(0, 4);
  a.stats = { followers: info?.followers_count ?? info?.fan_count ?? 0, posts: posts.length, avgEngagement: Math.round(avg * 10) / 10, top: top.slice(0, 3).map((p) => ({ text: p.text.slice(0, 120), score: p.score })) };
  a.at = new Date().toISOString();
  await prisma.company.update({ where: { id: companyId }, data: { pageAnalysis: JSON.stringify(a) } });
  await log(companyId, "Auto Content", `Page analysis ready: ${posts.length} ta post dekhlo, best shomoy ${a.bestTimes.join(", ")}`);
  return a;
}

// ================= 2. SLOT (kokhon post jabe) =================
export const MAX_PER_DAY = 30; // din e shorboccho koyta post
export const MAX_BATCH = 30; // ekbare shorboccho koyta post banabe
const SLOT_GAP_MIN = 20; // Publisher ek page e 20 minute er kom gap e post kore na

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const toHHMM = (n: number) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

/** Din er shomoy list: deya/best time gula thake, baki gula shokal 8 - rat 11 er faka jaygay shoman bhabe boshe */
export function dayTimes(base: string[], perDay: number): string[] {
  const fixed = [...new Set(base.filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map(toMin).filter((n) => n < 1440))]
    .slice(0, Math.max(1, perDay)).sort((a, b) => a - b);
  if (!fixed.length) fixed.push(toMin("11:00"));
  const from = Math.min(toMin("08:00"), fixed[0]), to = Math.max(toMin("23:00"), fixed[fixed.length - 1]);
  // prothom ar shesh onsho te kinar o (08:00 / 23:00) bebohar kora jay, majher onsho te na
  const segs = [
    { a: from, b: fixed[0], n: 0, kind: "start" },
    ...fixed.slice(1).map((b, i) => ({ a: fixed[i], b, n: 0, kind: "mid" })),
    { a: fixed[fixed.length - 1], b: to, n: 0, kind: "end" },
  ];
  const gapIfAdd = (x: (typeof segs)[number]) => (x.b - x.a) / (x.kind === "mid" ? x.n + 2 : x.n + 1);
  for (let k = fixed.length; k < perDay; k++) segs.reduce((m, x) => (gapIfAdd(x) > gapIfAdd(m) ? x : m)).n++;
  const out = [...fixed];
  for (const x of segs) {
    const step = (x.b - x.a) / (x.kind === "mid" ? x.n + 1 : Math.max(1, x.n));
    for (let k = 1; k <= x.n; k++) out.push(Math.round(x.kind === "start" ? x.b - k * step : x.a + k * step));
  }
  return [...new Set(out)].sort((a, b) => a - b).map(toHHMM);
}

async function nextSlots(c: Company, s: AutoSettings, analysis: Analysis | null, count: number) {
  const times = dayTimes(s.times.length ? s.times : analysis?.bestTimes?.length ? analysis.bestTimes : ["11:00", "20:00"], s.perDay);
  const sign = s.tz.startsWith("-") ? -1 : 1;
  const [h, m] = s.tz.slice(1).split(":").map(Number);
  const ymdOf = (d: Date) => new Date(d.getTime() + sign * (h * 60 + (m || 0)) * 60_000).toISOString().slice(0, 10);

  // age theke je shomoy gula te post ache segula bad, ar ek din e perDay er beshi na
  const booked = await prisma.post.findMany({
    where: { companyId: c.id, platform: { in: s.platforms }, status: { in: ["APPROVED", "DRAFT"] }, scheduledAt: { gt: new Date() } },
    select: { scheduledAt: true, platform: true },
  });
  const taken = booked.map((b) => b.scheduledAt!.getTime());
  const perDayCount = new Map<string, number>();
  for (const b of booked) { const k = `${ymdOf(b.scheduledAt!)}|${b.platform}`; perDayCount.set(k, (perDayCount.get(k) || 0) + 1); }

  const after = Date.now() + 30 * 60_000;
  const slots: Date[] = [];
  for (let d = 0; slots.length < count && d < 366; d++) {
    const ymd = ymdOf(new Date(Date.now() + d * 86400_000));
    let used = Math.max(0, ...s.platforms.map((pl) => perDayCount.get(`${ymd}|${pl}`) || 0));
    for (const t of times) {
      if (used >= s.perDay || slots.length >= count) break;
      const at = new Date(`${ymd}T${t}:00${s.tz}`);
      if (at.getTime() <= after || taken.some((x) => Math.abs(x - at.getTime()) < SLOT_GAP_MIN * 60_000)) continue;
      slots.push(at);
      used++;
    }
  }
  return slots;
}

// ================= 3. BATCH: idea -> design -> caption -> schedule =================
type Idea = { topic: string; angle: string; headline: string; accentLine?: string; series?: string; tagline?: string[]; cta?: string; body?: string; icon?: string; label?: string; points: string[]; pillar: string };

export async function generateBatch(companyId: string, count?: number) {
  if (jobs.get(companyId)?.running) throw new Error("Ekta batch already cholche");
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const s = readSettings(c);
  const total = Math.min(MAX_BATCH, Math.max(1, count || s.perDay * s.daysAhead));
  jobs.set(companyId, { running: true, step: "Shuru", done: 0, total, made: 0, error: "", fails: 0, lastFail: "", startedAt: Date.now() });

  // background e cholbe
  (async () => {
    try {
      const acc = await pageAccount(c, s);
      if (!acc) throw new Error("Facebook page connect kora nai (Social Accounts)");

      setJob(companyId, { step: "Page analyze korche" });
      let analysis: Analysis | null = null;
      try { analysis = c.pageAnalysis ? JSON.parse(c.pageAnalysis) : null; } catch { analysis = null; }
      if (!analysis?.at || Date.now() - new Date(analysis.at).getTime() > 7 * 86400_000) analysis = await analyzePage(companyId);

      setJob(companyId, { step: "Post idea banacche" });
      const recent = await prisma.post.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 40, select: { topic: true } });
      // 10 ta kore idea ney: ekbare 30 ta chaile AI kom dey ba lekha majhpothe kete jay
      const ideas: Idea[] = [];
      for (let round = 0; ideas.length < total && round < Math.ceil(total / 10) + 2; round++) {
        const want = Math.min(10, total - ideas.length);
        if (total > 10) setJob(companyId, { step: `Post idea banacche (${ideas.length}/${total})` });
        const used = [...ideas.map((x) => x.topic), ...recent.map((r) => r.topic)].filter(Boolean).join(" | ").slice(0, 3000);
        try {
          const ideasText = await chat([{
        role: "user",
        content: `Tumi ${c.name} er content strategist. ${want} ta notun Facebook post idea dao.
Brand: ${c.industry} | Offer: ${c.offer} | Audience: ${c.audience}
${s.topics ? `Focus: ${s.topics}` : ""}
Page analysis: ${analysis?.summary || ""}
Kaj kore: ${(analysis?.whatWorks || []).join("; ")}
Bad dao: ${(analysis?.avoid || []).join("; ")}
Pillars: ${(analysis?.pillars || []).map((p) => p.name).join(", ")}
Trend: ${(analysis?.trends || []).join("; ")}
Age kora topic (repeat korbe na): ${used}
Mix: education/tips, problem-solution, product/feature, myth/bhul dharona, offer/CTA - pillar gula ghuriye.
Image er lekha ${s.textLanguage} e. Headline = chhoto smart statement + twist, dui line i dari diye shesh (jemon "WE DON'T AUTOMATE BROKEN BUSINESSES." / "WE REDESIGN THEM.", "FROM L0 TO L4." / "BY 2030."). Generic "AI SAVES MONEY" type lekha na. Banan 100% thik.
${COPY_RULES}
JSON: {"posts":[{"topic":"post ki niye (1 line, detail)","angle":"hook/angle","headline":"statement max 7 word","accentLine":"twist max 4 word","series":"1 word (METHOD/INSIGHT/PHARMACY...)","tagline":["max 4 word","max 4 word"],"cta":"2-3 word, shesh word main","icon":"list theke 1 ta","label":"2-3 word","body":"chobir niche 1 smart line, max 14 word","points":["..",".."],"pillar":"..."}]}`,
          }], { json: true, temperature: 0.9 });
          ideas.push(...(extractJson<{ posts: Idea[] }>(ideasText).posts || []).filter((x) => x?.topic).slice(0, want));
        } catch (e) {
          if (!ideas.length) throw e; // kichu idea thakle segula diyei kaj cholbe
          break;
        }
      }
      if (!ideas.length) throw new Error("AI kono idea dey nai");

      const slots = await nextSlots(c, s, analysis, ideas.length);
      const accounts = await prisma.socialAccount.findMany({ where: { companyId, platform: { in: s.platforms } } });
      const accFor = (pl: string) => (pl === "FACEBOOK" ? acc : accounts.find((a) => a.platform === pl));
      setJob(companyId, { total: ideas.length });

      let made = 0;
      for (const [k, idea] of ideas.entries()) {
        setJob(companyId, { step: `${k + 1}/${ideas.length}: "${idea.headline}" design korche`, done: k });
        try {
          const fresh = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
          const { files } = await designPost(fresh, {
            idea: `${idea.topic}. ${idea.angle}`, headline: idea.headline, points: (idea.points || []).join(", "),
            accentLine: idea.accentLine, series: idea.series, tagline: idea.tagline, cta: idea.cta, body: idea.body, icon: idea.icon, label: idea.label,
            style: s.style, aspect: s.aspect, textLanguage: s.textLanguage, count: 1,
            logoFile: fresh.logoFile, refFile: fresh.styleRefFile,
          });
          const file = files[0];
          for (const pl of s.platforms) {
            const a = accFor(pl);
            if (!a) continue;
            setJob(companyId, { step: `${k + 1}/${ideas.length}: ${pl} caption likhche` });
            const cap = await captionFromImage(fresh, file, pl, `Post topic: ${idea.topic}. Angle: ${idea.angle}. Banano percentage, client er nam, case study ba result likhbe na.`).catch(() => ({ caption: idea.topic, hashtags: "" }));
            await prisma.post.create({
              data: {
                companyId, accountId: a.id, platform: pl, type: "IMAGE", stage: "AWARENESS",
                topic: idea.headline || idea.topic.slice(0, 80), caption: cap.caption, hashtags: cap.hashtags,
                imagePrompt: idea.topic, imageFile: file, scheduledAt: slots[k] || null,
                status: s.autoApprove ? "APPROVED" : "DRAFT",
              },
            });
            made++;
          }
        } catch (e: any) {
          const j = jobs.get(companyId)!;
          setJob(companyId, { fails: (j.fails || 0) + 1, lastFail: String(e.message).slice(0, 400) });
          await log(companyId, "Auto Content", `Ekta post banano jay nai (${idea.headline}): ${e.message}`);
          // prothom 2 ta-i ek karone fail hole (key/billing) baki gula chesta kore laav nai
          if (k === 1 && made === 0) throw new Error(`Design banano jacche na: ${e.message}`);
        }
        setJob(companyId, { done: k + 1, made });
      }
      await prisma.company.update({ where: { id: companyId }, data: { lastAutoRun: new Date() } });
      await log(companyId, "Auto Content", `${made} ta post ready (${s.autoApprove ? "schedule e - nije post hobe" : "Draft - Posts tab e approve korun"})`);
      setJob(companyId, { running: false, step: "Shesh", made });
    } catch (e: any) {
      setJob(companyId, { running: false, step: "Error", error: e.message });
      await log(companyId, "Auto Content", `Batch fail: ${e.message}`).catch(() => {});
    }
  })();
  return { started: true, total };
}

/** Scheduler theke: autopilot ON thakle shamner post kome gele notun batch */
export async function maybeAutoRun(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.autoContentOn || jobs.get(companyId)?.running) return;
  if (c.lastAutoRun && Date.now() - c.lastAutoRun.getTime() < 6 * 3600_000) return;
  const s = readSettings(c);
  const upcoming = await prisma.post.count({
    where: { companyId, status: { in: ["APPROVED", "DRAFT"] }, scheduledAt: { gt: new Date(), lt: new Date(Date.now() + 3 * 86400_000) } },
  });
  if (upcoming >= s.perDay * 2) return;
  await generateBatch(companyId);
}
