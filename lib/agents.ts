// 7 ta AI agent: Strategist, Copywriter, Creative, Publisher, Ads, Community, Lead scorer + Analyst
import { createAlert, releaseGate } from "./control";
import { isUncertainError } from "./rules";
import type { Company, Post } from "@prisma/client";
import { prisma } from "./db";
import { chat, chatJSON, generateImage, saveMedia } from "./ai";
import { boostFacebookPost, fetchComments, fetchMetrics, publishPost, replyToComment, sendPrivateReply } from "./social";
import { ingestLead } from "./leads";

export const STAGES = ["AWARENESS", "CONSIDERATION", "LEAD", "RETARGETING"] as const;
export const PLATFORMS = ["FACEBOOK", "INSTAGRAM", "LINKEDIN"] as const;

export async function log(companyId: string, agent: string, message: string) {
  await prisma.activityLog.create({ data: { companyId, agent, message: message.slice(0, 500) } });
}

function brand(c: Company) {
  return `Company: ${c.name}
Industry: ${c.industry || "-"}
Main offer/service: ${c.offer || "-"}
Target audience: ${c.audience || "-"}
Website: ${c.website || "-"}
Brand voice: ${c.brandVoice}
Content language: ${c.language} (${
    c.language === "Bangla" ? "Bangla script e lekho" : c.language === "Banglish" ? "Bangla kintu English letter e" : "English"
  })`;
}

// ===================== 1. STRATEGIST =====================
type PlanIdea = { day: number; stage: string; platform: string; type: string; topic: string; angle: string };
type Plan = {
  summary: string;
  stages: { stage: string; objective: string; kpi: string; tactics: string[] }[];
  posts: PlanIdea[];
  adsAdvice: string;
};

export async function runStrategist(campaignId: string) {
  const camp = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { company: true } });
  const total = Math.min(camp.weeks * camp.postsPerWeek, 60);
  const platforms = camp.platforms.split(",").filter(Boolean);
  const plan = await chatJSON<Plan>(
    `Tumi ekjon senior digital marketing strategist. Full-funnel (A to Z) campaign plan banao:
AWARENESS -> CONSIDERATION -> LEAD -> RETARGETING. Bangladesh market bujho.`,
    `${brand(camp.company)}

Campaign: ${camp.name}
Goal: ${camp.goal}
Offer: ${camp.offer || camp.company.offer}
Audience: ${camp.audience || camp.company.audience}
Platforms: ${platforms.join(", ")}
Duration: ${camp.weeks} week, mot ${total} ta post.

JSON format:
{"summary":"...","stages":[{"stage":"AWARENESS","objective":"...","kpi":"...","tactics":["..."]}],
"posts":[{"day":1,"stage":"AWARENESS","platform":"FACEBOOK","type":"IMAGE","topic":"...","angle":"..."}],
"adsAdvice":"kon post boost korle valo, budget suggestion"}
Rules: posts e thik ${total} ta item. day 1 theke ${camp.weeks * 7}. platform shudhu ${platforms.join("/")}.
type: TEXT, IMAGE ba REEL (LINKEDIN e REEL na). Funnel er order mene stage bhag koro.`
  );
  plan.posts = (plan.posts || [])
    .filter((p) => platforms.includes(p.platform))
    .map((p) => ({
      ...p,
      stage: STAGES.includes(p.stage as any) ? p.stage : "AWARENESS",
      type: p.platform === "LINKEDIN" && p.type === "REEL" ? "IMAGE" : ["TEXT", "IMAGE", "REEL"].includes(p.type) ? p.type : "IMAGE",
    }));
  await prisma.campaign.update({ where: { id: campaignId }, data: { plan: JSON.stringify(plan), status: "PLANNED" } });
  await log(camp.companyId, "Strategist", `"${camp.name}" er plan ready: ${plan.posts.length} ta post idea`);
  return plan;
}

// ===================== 2. COPYWRITER =====================
type Copy = { caption: string; hashtags: string[]; script: string; imagePrompt: string };

const PLATFORM_RULES: Record<string, string> = {
  FACEBOOK: "Facebook: conversational, 60-150 word, emoji olpo, shesh e clear CTA (inbox/comment/link). 3-5 hashtag.",
  INSTAGRAM: "Instagram: hook first line, short line break, emoji thik ache, 8-15 relevant hashtag.",
  LINKEDIN: "LinkedIn: professional, value/insight first, 100-200 word, 3 hashtag max, no slang.",
};

export async function writeCopy(company: Company, i: { platform: string; type: string; stage: string; topic: string; angle?: string }) {
  const copy = await chatJSON<Copy>(
    `Tumi ekjon expert social media copywriter. ${PLATFORM_RULES[i.platform] || ""}`,
    `${brand(company)}

Post platform: ${i.platform}
Post type: ${i.type}
Funnel stage: ${i.stage} (AWARENESS=problem/brand chena, CONSIDERATION=keno amra/proof, LEAD=offer+CTA, RETARGETING=urgency/testimonial)
Topic: ${i.topic}
Angle: ${i.angle || "-"}

JSON: {"caption":"...","hashtags":["#..."],"script":"${
      i.type === "REEL" ? "15-30 sec reel script: scene by scene, voiceover + on-screen text" : ""
    }","imagePrompt":"English e detailed image prompt, text chara, brand-friendly, social media ${i.platform === "INSTAGRAM" ? "square 1:1" : "landscape"}"}`
  );
  return {
    caption: copy.caption || "",
    hashtags: (copy.hashtags || []).map((h) => (h.startsWith("#") ? h : "#" + h)).join(" "),
    script: copy.script || "",
    imagePrompt: copy.imagePrompt || i.topic,
  };
}

export async function generateCampaignPosts(campaignId: string, withImages = false) {
  const camp = await prisma.campaign.findUniqueOrThrow({ where: { id: campaignId }, include: { company: true } });
  const plan = JSON.parse(camp.plan) as Plan;
  if (!plan.posts?.length) throw new Error("Age Strategist diye plan banan");
  const accounts = await prisma.socialAccount.findMany({ where: { companyId: camp.companyId } });
  let made = 0;
  for (const idea of plan.posts) {
    try {
      const copy = await writeCopy(camp.company, idea);
      const when = new Date(camp.startDate);
      when.setDate(when.getDate() + Math.max(0, (idea.day || 1) - 1));
      when.setHours(20, 0, 0, 0); // default rat 8 ta (BD prime time)
      const post = await prisma.post.create({
        data: {
          companyId: camp.companyId,
          campaignId: camp.id,
          accountId: accounts.find((a) => a.platform === idea.platform)?.id,
          platform: idea.platform,
          type: idea.type,
          stage: idea.stage,
          topic: idea.topic,
          ...copy,
          scheduledAt: when,
          status: camp.company.autopilot ? "APPROVED" : "DRAFT",
        },
      });
      if (withImages && post.type !== "TEXT") await runCreative(post.id).catch(() => {});
      made++;
    } catch (e: any) {
      await log(camp.companyId, "Copywriter", `Ekta post banate problem: ${e.message}`);
    }
  }
  await prisma.campaign.update({ where: { id: campaignId }, data: { status: "GENERATED" } });
  await log(camp.companyId, "Copywriter", `"${camp.name}" er jonno ${made} ta post toiri`);
  return made;
}

export async function quickPost(companyId: string, i: { platform: string; type: string; stage: string; topic: string }) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const copy = await writeCopy(company, i);
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: i.platform } });
  const post = await prisma.post.create({
    data: { companyId, accountId: acc?.id, ...i, ...copy, status: company.autopilot ? "APPROVED" : "DRAFT" },
  });
  await log(companyId, "Copywriter", `Notun ${i.platform} post: ${i.topic}`);
  return post;
}

// ===================== 3. CREATIVE =====================
/** Jekono prompt theke brand style e image (ad er jonno) */
export async function brandImage(company: Company, idea: string) {
  const { buffer, ext } = await generateImage(`${idea}.
Facebook/Instagram ad image for "${company.name}" (${company.industry}), 1:1 square.
Style: ${company.visualStyle}.${company.brandColors ? ` Brand colors ${company.brandColors}.` : ""}
Scroll-stopping, clear single focus, Bangladesh context where people appear. No text, no watermark, no logo.`);
  return saveMedia(buffer, ext);
}

export async function runCreative(postId: string) {
  const post = await prisma.post.findUniqueOrThrow({ where: { id: postId }, include: { company: true } });
  const c = post.company;
  const ratio = post.platform === "INSTAGRAM" ? "square 1:1" : post.type === "REEL" ? "vertical 9:16" : "4:5 portrait";
  const prompt = `${post.imagePrompt || post.topic}.
Professional social media marketing visual for "${c.name}" (${c.industry}), ${ratio} format.
Style: ${c.visualStyle}.${c.brandColors ? ` Use brand colors ${c.brandColors} as accents.` : ""}
Audience: ${c.audience || "general"}. Bangladesh context where people appear.
High quality, eye-catching, scroll-stopping. No text, no watermark, no logo.`;
  const { buffer, ext } = await generateImage(prompt);
  const file = await saveMedia(buffer, ext);
  await prisma.post.update({ where: { id: postId }, data: { imageFile: file } });
  await log(post.companyId, "Creative", `Image ready: ${post.topic || post.id}`);
  return file;
}

// ===================== 4. PUBLISHER =====================
export async function runPublisher(postId: string) {
  // age "claim": manual publish ar scheduler ek shathe holeo ekbar e jabe
  const claim = await prisma.post.updateMany({
    where: { id: postId, status: { in: ["DRAFT", "APPROVED", "FAILED"] } },
    data: { status: "PUBLISHING", claimedAt: new Date() },
  });
  if (!claim.count) throw new Error("Ei post ekhon pathano hocche, pathano hoyeche, ba jachai baki - abar pathano hoy nai");
  let post = await prisma.post.findUniqueOrThrow({ where: { id: postId }, include: { account: true } });
  let sending = false;
  try {
    const acc =
      post.account ?? (await prisma.socialAccount.findFirst({ where: { companyId: post.companyId, platform: post.platform } }));
    if (!acc) throw new Error(`${post.platform} account connect kora nai`);
    if (post.type === "REEL" && !post.videoFile) throw new Error("Reel er jonno video upload korun");
    if (post.type === "CAROUSEL" && !post.imageFile) throw new Error("Carousel er chobi upload korun");
    if ((post.type === "IMAGE" || post.type === "STORY") && !post.imageFile && !post.videoFile) {
      await runCreative(post.id);
      post = await prisma.post.findUniqueOrThrow({ where: { id: postId }, include: { account: true } });
    }
    sending = true;
    const externalId = await publishPost(post, acc);
    await prisma.post.update({
      where: { id: postId },
      data: { status: "PUBLISHED", externalId, error: "", publishedAt: new Date(), accountId: acc.id },
    });
    await log(post.companyId, "Publisher", `${post.platform} e post hoyeche: ${post.topic || post.id}`);
  } catch (e: any) {
    const unsure = sending && isUncertainError(e.message);
    await prisma.post.update({ where: { id: postId }, data: { status: unsure ? "UNKNOWN" : "FAILED", error: e.message } });
    await log(post.companyId, "Publisher", `Post fail: ${e.message}`);
    await createAlert(post.companyId, `pub:${post.id}:${Date.now()}`, unsure ? "Post gese kina jachai korun" : "Post fail hoyeche", `${post.platform}: ${post.topic || post.id} - ${e.message}`);
    throw e;
  }
}

// Ek page e duita auto-post er majhe kompokkhe 20 minute (PC bondho theke chalu hole shob ek sathe jabe na)
const MIN_GAP_MS = 20 * 60_000;

export async function publishDuePosts() {
  const due = await prisma.post.findMany({
    where: { status: "APPROVED", scheduledAt: { lte: new Date() } },
    take: 50,
    orderBy: { scheduledAt: "asc" },
  });
  const seen = new Set<string>();
  let n = 0;
  for (const p of due) {
    const key = `${p.companyId}:${p.platform}`;
    if (seen.has(key)) continue; // proti tick e proti page e ekta
    seen.add(key);
    if (!(await releaseGate(p.id))) { seen.delete(key); continue; }
    const recent = await prisma.post.findFirst({
      where: { companyId: p.companyId, platform: p.platform, status: "PUBLISHED", publishedAt: { gte: new Date(Date.now() - MIN_GAP_MS) } },
    });
    if (recent) continue;
    await runPublisher(p.id).catch(() => {});
    n++;
  }
  return n;
}

// ===================== 5. ADS =====================
export async function runAds(
  companyId: string,
  postId: string,
  o: { dailyBudget: number; days: number; countries: string[]; ageMin: number; ageMax: number }
) {
  const post = await prisma.post.findFirstOrThrow({ where: { id: postId, companyId }, include: { account: true } });
  if (!post.account) throw new Error("Post er account nai");
  const ad = await prisma.ad.create({ data: { companyId, postId, dailyBudget: o.dailyBudget, days: o.days } });
  try {
    const r = await boostFacebookPost(post, post.account, o);
    await prisma.ad.update({
      where: { id: ad.id },
      data: { externalCampaignId: r.campaignId, externalAdSetId: r.adSetId, externalAdId: r.adId, status: "PAUSED" },
    });
    await log(companyId, "Ads", `Boost ready (PAUSED): ${o.dailyBudget}/din x ${o.days} din. Ads Manager e ON korun.`);
  } catch (e: any) {
    await prisma.ad.update({ where: { id: ad.id }, data: { status: "FAILED", error: e.message } });
    await log(companyId, "Ads", `Ad banate fail: ${e.message}`);
    throw e;
  }
}

// ===================== 6. COMMUNITY =====================
type Classified = { intent: string; isLead: boolean; reply: string; dm?: string; name?: string; contact?: string };

export async function runCommunity(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const since = new Date(Date.now() - 14 * 86400_000);
  const posts = await prisma.post.findMany({
    where: { companyId, status: "PUBLISHED", publishedAt: { gte: since }, platform: { in: ["FACEBOOK", "INSTAGRAM"] } },
    include: { account: true },
  });
  let found = 0;
  for (const post of posts) {
    if (!post.account) continue;
    let raw: Awaited<ReturnType<typeof fetchComments>> = [];
    try {
      raw = await fetchComments(post, post.account);
    } catch (e: any) {
      await log(companyId, "Community", `Comment ana jay nai: ${e.message}`);
      continue;
    }
    for (const c of raw) {
      const exists = await prisma.comment.findUnique({ where: { externalId: c.externalId } });
      if (exists || !c.message.trim()) continue;
      found++;
      const r = await chatJSON<Classified>(
        `Tumi ${company.name} er friendly community manager. Comment bujhe reply lekho. Reply chhoto (1-3 line), brand voice: ${company.brandVoice}. Comment je language e, reply o oi language e. Public reply te dam/personal details dibe na - "inbox e details dilam" dhoroner kotha bolo, ar "dm" e FAQ theke asol details + phone number chao. Spam hole reply khali.`,
        `${brand(company)}
FAQ: ${company.faq.slice(0, 1200) || "(nai)"}
Post: ${post.caption.slice(0, 400)}
Comment by ${c.authorName}: "${c.message}"
JSON: {"intent":"question|lead|praise|complaint|spam|other","isLead":true/false,"reply":"public reply","dm":"question/lead hole inbox e pathanor private message, na hole khali","name":"${c.authorName}","contact":"phone/email jodi comment e thake"}
isLead true hobe jodi kinte/bhorti hote/service nite agroho dekhay ba price/details chay.`,
        0.4
      ).catch(() => ({ intent: "other", isLead: false, reply: "" }) as Classified);

      const comment = await prisma.comment.create({
        data: {
          companyId, postId: post.id, platform: post.platform, externalId: c.externalId,
          authorName: c.authorName, message: c.message, intent: r.intent || "other",
          reply: r.reply || "", isLead: !!r.isLead,
          replyStatus: r.intent === "spam" || !r.reply ? "SKIPPED" : "PENDING",
        },
      });
      if (company.autopilot && comment.replyStatus === "PENDING") {
        await sendReply(comment.id).catch(() => {});
        // "Inbox korun" - comment kora manush ke private message
        if (r.dm && ["question", "lead"].includes(r.intent)) {
          await sendPrivateReply(post.account, c.externalId, r.dm).catch((e) => log(companyId, "Community", `Private reply jay nai: ${e.message}`));
        }
      }
      if (r.isLead) {
        await ingestLead(companyId, {
          name: r.name || c.authorName, contact: r.contact || "", source: `${post.platform} comment`,
          message: c.message, externalId: `comment:${c.externalId}`,
        });
      }
    }
  }
  if (found) await log(companyId, "Community", `${found} ta notun comment process holo`);
  return found;
}

export async function sendReply(commentId: string, override?: string) {
  const c = await prisma.comment.findUniqueOrThrow({ where: { id: commentId }, include: { post: { include: { account: true } } } });
  const text = (override ?? c.reply).trim();
  if (!text) throw new Error("Reply khali");
  if (!c.post.account) throw new Error("Account nai");
  try {
    await replyToComment(c.platform, c.externalId, text, c.post.account);
    await prisma.comment.update({ where: { id: commentId }, data: { reply: text, replyStatus: "SENT" } });
  } catch (e) {
    await prisma.comment.update({ where: { id: commentId }, data: { reply: text, replyStatus: "FAILED" } });
    throw e;
  }
}

// ===================== 7. LEAD SCORER =====================
export async function scoreLead(leadId: string) {
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId }, include: { company: true } });
  const r = await chatJSON<{ score: number; temperature: string; reason: string; nextAction: string }>(
    "Tumi ekjon sales lead qualification expert. Lead er kinar/service nebar shombhabona 0-100 score dao.",
    `${brand(lead.company)}
Lead: ${lead.name}, contact: ${lead.contact || "nai"}, source: ${lead.source}
Message: "${lead.message}"
JSON: {"score":0-100,"temperature":"HOT|WARM|COLD","reason":"1 line","nextAction":"sales team ke ki korte hobe, 1 line"}`,
    0.2
  );
  const score = Math.max(0, Math.min(100, Math.round(Number(r.score) || 0)));
  const temperature = ["HOT", "WARM", "COLD"].includes(r.temperature) ? r.temperature : score >= 70 ? "HOT" : score >= 40 ? "WARM" : "COLD";
  await prisma.lead.update({ where: { id: leadId }, data: { score, temperature, reason: r.reason || "", nextAction: r.nextAction || "" } });
  await log(lead.companyId, "Lead Scorer", `${lead.name}: ${score}/100 (${temperature})`);
}

// ===================== 8. ANALYST =====================
export async function runAnalyst(companyId: string) {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const since = new Date(Date.now() - 30 * 86400_000);
  const posts = await prisma.post.findMany({
    where: { companyId, status: "PUBLISHED", publishedAt: { gte: since } },
    include: { account: true },
  });
  for (const p of posts) {
    if (!p.account) continue;
    const m = await fetchMetrics(p, p.account).catch(() => null);
    if (m) await prisma.post.update({ where: { id: p.id }, data: { metrics: JSON.stringify(m) } });
  }
  const fresh = await prisma.post.findMany({ where: { companyId, status: "PUBLISHED", publishedAt: { gte: since } } });
  const leads = await prisma.lead.groupBy({ by: ["temperature"], where: { companyId, createdAt: { gte: since } }, _count: true });
  const comments = await prisma.comment.groupBy({ by: ["intent"], where: { companyId, createdAt: { gte: since } }, _count: true });
  const failed = await prisma.post.count({ where: { companyId, status: "FAILED" } });
  const bySource = await prisma.lead.groupBy({ by: ["source"], where: { companyId, createdAt: { gte: since } }, _count: true });
  const adStats = await prisma.adStat.findMany({ where: { companyId, spend: { gt: 0 } }, orderBy: { spend: "desc" }, take: 15 });
  const adTable = adStats
    .map((a) => `- ${a.campaignName} / ${a.adName} [${a.status}]: khoroch ${a.spend.toFixed(0)}, lead ${a.leads}, msg ${a.messages}, CPL ${a.cpl.toFixed(0)}, CTR ${a.ctr.toFixed(2)}%`)
    .join("\n");

  const table = fresh
    .map((p) => `- [${p.platform}/${p.stage}/${p.type}] ${p.topic || p.caption.slice(0, 60)} => ${p.metrics}`)
    .join("\n");
  const content = await chat(
    [
      {
        role: "system",
        content: `Tumi marketing analyst. ${company.language === "English" ? "English" : "Sohoj Bangla"} e chhoto, kajer report lekho. Headings: Summary, Organic post, Ads (khoroch, CPL, kon ad bondho/barano uchit), Lead kothay theke ashche, Funnel obostha, Next 7 diner action plan (5 ta point).`,
      },
      {
        role: "user",
        content: `${brand(company)}
Last 30 din: ${fresh.length} ta post publish, ${failed} ta fail.
Post performance:
${table || "(kono data nai)"}
Leads: ${JSON.stringify(leads.map((l) => ({ [l.temperature]: l._count })))}
Comments: ${JSON.stringify(comments.map((c) => ({ [c.intent]: c._count })))}
Lead source: ${JSON.stringify(bySource.map((l) => ({ [l.source]: l._count })))}
Ads (last 7 din):
${adTable || "(ad data nai - Ads tab e Sync korun)"}`,
      },
    ],
    { temperature: 0.4 }
  );
  const report = await prisma.report.create({ data: { companyId, content } });
  await log(companyId, "Analyst", "Notun performance report ready");
  return report;
}

export type { Post };
