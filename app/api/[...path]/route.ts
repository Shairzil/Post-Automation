// Shob API ek file e: /api/<path>
import { prisma } from "@/lib/db";
import {
  HttpError, clearCookie, createSession, getUser, hashPassword, logout, requireUser, sessionCookie, verifyPassword,
} from "@/lib/auth";
import path from "path";
import { audit, suppress } from "@/lib/control";
import { myCompanies, registerOrbit } from "@/lib/orbitRoutes";
import { canPublish, isStopMessage, permissionProblem } from "@/lib/rules";
import { aiProviders, mediaMime, readMedia, saveMedia, uploadDir } from "@/lib/ai";
import { STYLES, captionFromImage, designPost, editDesign, newArt, resizeDesign } from "@/lib/studio";
import { DEFAULT_SETTINGS, MAX_PER_DAY, analyzePage, generateBatch, jobStatus, readSettings } from "@/lib/autopilot";
import { createHmac, timingSafeEqual } from "crypto";
import { checkAccount, subscribePage } from "@/lib/social";
import { checkPostToken, exchangeCode, importPages, loginUrl, metaLoginEnabled, parseSignedRequest, readState, resolvePageToken } from "@/lib/meta-auth";
import { handleWebhookMessaging, runInboxAgent, sendDm, syncInbox } from "@/lib/inbox";
import { fetchAndIngestLead, ingestLead, pushToCrm, syncLeadForms } from "@/lib/leads";
import {
  OBJECTIVES, createAdCampaign, createAudience, listAudiences, optimizeAds, scaleAd, searchLocations, setAdStatus, syncAdStats, writeAdCopy,
} from "@/lib/ads";
import {
  DEFAULT_FOLLOWUPS, LEAD_STATUSES, adDecisions, addActivity, broadcast, crmBoard, customers, logCall, profitSummary, readFollowUps,
  runFollowUps, slugify, updateLead, writeBroadcast, writeLanding,
} from "@/lib/growth";
import { channels, sendToContact } from "@/lib/messaging";
import { checkPixel } from "@/lib/tracking";
import { audienceWhere, emailOn, sendCampaign, sendEmail, sign, testSmtp, writeEmail } from "@/lib/email";
import { confirmPayment, createPayment, markPayment, payLink, paymentsOn, placeOrder, resultPage, startSession } from "@/lib/payments";
import { callbackUrl, callingOn, handleCallResult, startAiCall } from "@/lib/calls";
import {
  createSearchCampaign, draftReviewReply, googleCallback, googleEnabled, googleLoginUrl, listAdsAccounts, listLocations, listReviews,
  postToGbp, replyReview, setGoogleCampaignStatus, syncGoogleAds, writeSearchAd,
} from "@/lib/google";
import { setTikTokStatus, syncTikTok, tiktokOn } from "@/lib/tiktok";
import { auditSite, keywordPlan, writeBlog } from "@/lib/seo";
import { ffmpegOk, isRunning, probe, queueCommand, queueVideos, removeOutputs, writeHooks } from "@/lib/ugc";
import { storkBalance, storkKeyOf } from "@/lib/stork";
import { waveBalance, waveKeyOf } from "@/lib/wavespeed";
import { PHOTO_MAX_SEC, SIZES as AI_VIDEO_SIZES, aiVideoBusy, cleanScript, estimate, makePresenter, missing, removeAiVideo, startAiVideo, writeScript } from "@/lib/aivideo";
import { adLibraryUrl, analyzeCompetitor, igLookup, influencerCode, influencerPitch, influencerStats, refreshCompetitor } from "@/lib/research";
import {
  PLATFORMS, STAGES, brandImage, generateCampaignPosts, log, quickPost, runAds, runAnalyst, runCommunity, runCreative,
  runPublisher, runStrategist, scoreLead, sendReply, writeCopy,
} from "@/lib/agents";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type User = NonNullable<Awaited<ReturnType<typeof getUser>>>;
type Ctx = { req: Request; params: Record<string, string>; body: any; url: URL };
type Handler = (c: Ctx) => Promise<Response | unknown>;
type AuthHandler = (c: Ctx & { user: User; cid: string }) => Promise<Response | unknown>;

const routes: { method: string; pattern: string; handler: Handler }[] = [];
const add = (method: string, pattern: string, handler: Handler) => routes.push({ method, pattern, handler });
const auth = (method: string, pattern: string, h: AuthHandler) =>
  add(method, pattern, async (c) => {
    const user = await requireUser(c.req);
    const cid = user.companyId;
    // onno company te thakle logout/switch chara baki kaj oi level onujayi
    let why = permissionProblem(user, user.company, method, pattern, c.body);
    if (!why && method !== "GET" && pattern.startsWith("posts/:id") && !canPublish(user, user.company)) {
      // approve kora post member bodlate parbe na
      const p = await prisma.post.findFirst({ where: { id: c.params.id, companyId: cid } });
      const shared = p?.imageFile ? await prisma.post.count({ where: { companyId: cid, imageFile: p.imageFile, status: "APPROVED" } }) : 0;
      if (p?.status === "APPROVED" || shared) why = "Approve kora post shudhu owner bodlate pare";
    }
    // shudhu pora POST gulo audit e jabe na
    const record = method !== "GET" && !["command", "crm-import/preview"].includes(pattern);
    const entry = { companyId: cid, userId: user.id, userName: user.name, action: `${method} ${pattern}`, target: Object.values(c.params).join("/"), body: c.body };
    if (why) {
      if (record) await audit({ ...entry, ok: false, error: why });
      throw new HttpError(403, why);
    }
    try {
      const out = await h({ ...c, user, cid });
      if (record) await audit({ ...entry, ok: true });
      return out;
    } catch (e: any) {
      if (record) await audit({ ...entry, ok: false, error: String(e?.message || e) });
      throw e;
    }
  });
registerOrbit(add as any, auth as any);

function need(v: unknown, msg: string) {
  if (v === undefined || v === null || String(v).trim() === "") throw new HttpError(400, msg);
  return String(v).trim();
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...extra } });
}

const hideToken = <T extends { accessToken: string }>(a: T) => ({ ...a, accessToken: a.accessToken.slice(0, 6) + "..." });

// ================= AUTH =================
add("POST", "auth/register", async ({ body }) => {
  const email = need(body.email, "Email din").toLowerCase();
  const password = need(body.password, "Password din");
  if (password.length < 8) throw new HttpError(400, "Password kompokkhe 8 character");
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(400, "Ei email age theke ache");
  const company = await prisma.company.create({
    data: {
      name: need(body.companyName, "Company name din"),
      industry: body.industry || "",
      users: { create: { email, name: need(body.name, "Nam din"), passwordHash: hashPassword(password), role: "OWNER" } },
    },
    include: { users: true },
  });
  const s = await createSession(company.users[0].id);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(s.token, s.expiresAt) });
});

add("POST", "auth/login", async ({ body }) => {
  const user = await prisma.user.findUnique({ where: { email: String(body.email || "").toLowerCase().trim() } });
  if (!user || !verifyPassword(String(body.password || ""), user.passwordHash)) throw new HttpError(401, "Email ba password bhul");
  const s = await createSession(user.id);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(s.token, s.expiresAt) });
});

add("POST", "auth/logout", async ({ req }) => {
  await logout(req);
  return json({ ok: true }, 200, { "Set-Cookie": clearCookie() });
});

// token/secret browser e puro pathabo na - shudhu "set ache" dekhabe
const SECRET_FIELDS = ["capiToken", "waToken", "crmWebhookSecret", "smtpPass", "sslStorePass", "vapiKey", "tiktokToken", "waveKey", "storkKey"] as const;
function safeCompany<T extends Record<string, any>>(c: T) {
  const out: Record<string, any> = { ...c };
  for (const f of SECRET_FIELDS) out[f] = c[f] ? "••••" + String(c[f]).slice(-4) : "";
  out.googleConnected = !!c.googleRefresh;
  delete out.googleRefresh;
  out.features = {
    email: emailOn(c as any), payments: paymentsOn(c as any), calling: callingOn(c as any), tiktok: tiktokOn(c as any),
    googleApp: googleEnabled(), googleAdsToken: !!process.env.GOOGLE_ADS_DEV_TOKEN, callbackUrl: callbackUrl(c as any),
  };
  out.followUpPlanParsed = readFollowUps(c as any);
  out.channels = channels(c as any);
  return out;
}

auth("GET", "auth/me", async ({ user }) => ({
  user: { id: user.id, name: user.name, email: user.email, role: user.role },
  companies: await myCompanies(user),
  openAlerts: await prisma.alert.count({ where: { companyId: user.companyId, status: "OPEN" } }),
  company: user.role === "VIEWER"
    ? { ...safeCompany(user.company), publicKey: "", smsApiUrl: "", callWebhookUrl: "", crmWebhookUrl: "" }
    : safeCompany(user.company),
  metaLogin: metaLoginEnabled(),
  ai: { ...aiProviders(), wavespeed: !!waveKeyOf(user.company), stork: !!storkKeyOf(user.company) },
}));

// ================= PHOTO VIDEO KEY (WaveSpeed / Stork) =================
const ownerOnly = (user: User) => { if (user.role !== "OWNER") throw new HttpError(403, "Shudhu owner change korte pare"); };
for (const [name, field, keyOf, balanceOf] of [["wavespeed", "waveKey", waveKeyOf, waveBalance], ["stork", "storkKey", storkKeyOf, storkBalance]] as const) {
  auth("GET", name, async ({ user }) => {
    const key = keyOf(user.company);
    return { balance: key ? await balanceOf(key) : null };
  });
  // age key ta test hoy, thik hole tobei save
  auth("POST", name, async ({ cid, body, user }) => {
    ownerOnly(user);
    const key = need(body.key, "API key din");
    if (!/^[\x21-\x7e]{10,300}$/.test(key)) throw new HttpError(400, "Key ta thik na - pura key copy kore boshan");
    let balance: number | null;
    try { balance = await balanceOf(key); } catch (e: any) { throw new HttpError(400, `Save hoy nai: ${e.message}`); }
    await prisma.company.update({ where: { id: cid }, data: { [field]: key } as any });
    return { balance };
  });
  auth("DELETE", name, async ({ cid, user }) => {
    ownerOnly(user);
    await prisma.company.update({ where: { id: cid }, data: { [field]: "" } as any });
    return { ok: true };
  });
}

// ================= COMPANY / TEAM =================
auth("PATCH", "company", async ({ cid, body, user }) => {
  if (user.role !== "OWNER") throw new HttpError(403, "Shudhu owner change korte pare");
  const fields = [
    "name", "industry", "website", "audience", "brandVoice", "language", "offer", "faq", "brandColors", "visualStyle",
    "privacyPolicyUrl", "crmWebhookUrl", "crmWebhookSecret",
    "currency", "pixelId", "capiToken", "smsApiUrl", "waPhoneId", "waToken", "waTemplate", "waLang", "reviewUrl",
    "smtpHost", "smtpUser", "smtpPass", "emailFrom", "sslStoreId", "sslStorePass", "callProvider", "vapiKey", "vapiAssistantId",
    "vapiPhoneId", "callWebhookUrl", "gadsCustomerId", "gadsLoginId", "gbpLocation", "tiktokToken", "tiktokAdvertiserId",
  ] as const;
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    if (typeof body[f] !== "string") continue;
    // masked value ferot ashle (badlano hoy nai) skip
    if ((SECRET_FIELDS as readonly string[]).includes(f) && body[f].startsWith("••••")) continue;
    data[f] = body[f].trim();
  }
  if (typeof data.smsApiUrl === "string" && data.smsApiUrl && !(/^https?:\/\//.test(data.smsApiUrl as string) && (data.smsApiUrl as string).includes("{to}") && (data.smsApiUrl as string).includes("{msg}"))) {
    throw new HttpError(400, "SMS URL http diye shuru hobe ar tate {to} ar {msg} thakte hobe");
  }
  if (Array.isArray(body.followUpPlan)) {
    const plan = body.followUpPlan
      .map((x: any) => ({ day: Math.max(0, Math.min(60, Math.round(Number(x.day) || 0))), text: String(x.text || "").trim().slice(0, 900) }))
      .filter((x: any) => x.text)
      .slice(0, 8);
    data.followUpPlan = JSON.stringify(plan);
  }
  for (const f of ["autopilot", "adsAutopilot", "followUpOn", "sslLive", "autoCallOn"]) if (typeof body[f] === "boolean") data[f] = body[f];
  for (const f of ["smtpPort", "autoCallAfterMin"]) if (body[f] !== undefined && body[f] !== "") data[f] = Math.max(1, Math.round(Number(body[f]) || 1));
  if (typeof data.callProvider === "string" && !["", "VAPI", "WEBHOOK"].includes(data.callProvider as string)) throw new HttpError(400, "Bhul call provider");
  for (const f of ["maxCpl", "targetCpl", "minSpendToJudge", "maxDailyBudget", "profitPerSale", "avgSaleValue", "maxCac", "monthlyBudget", "otherMonthlyCost"]) {
    if (body[f] !== undefined && body[f] !== "") {
      const n = Number(body[f]);
      if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${f} thik number din`);
      data[f] = n;
    }
  }
  if ("adsAutopilot" in data) await log(cid, "System", `Ads autopilot ${data.adsAutopilot ? "ON" : "OFF"}`);
  const company = await prisma.company.update({ where: { id: cid }, data });
  if ("autopilot" in data) await log(cid, "System", `Autopilot ${data.autopilot ? "ON" : "OFF"}`);
  if ("followUpOn" in data) await log(cid, "System", `Auto follow-up ${data.followUpOn ? "ON" : "OFF"}`);
  return safeCompany(company);
});

auth("GET", "team", async ({ cid }) =>
  prisma.user.findMany({ where: { companyId: cid }, select: { id: true, name: true, email: true, role: true } })
);

auth("POST", "team", async ({ cid, body, user }) => {
  if (user.role !== "OWNER") throw new HttpError(403, "Shudhu owner member add korte pare");
  const email = need(body.email, "Email din").toLowerCase();
  if (await prisma.user.findUnique({ where: { email } })) throw new HttpError(400, "Ei email age theke ache");
  const pw = need(body.password, "Password din");
  if (pw.length < 8) throw new HttpError(400, "Password kompokkhe 8 character");
  const m = await prisma.user.create({
    data: { email, name: need(body.name, "Nam din"), passwordHash: hashPassword(pw), role: "MEMBER", companyId: cid },
  });
  return { id: m.id };
});

// ================= STATS / ACTIVITY =================
auth("GET", "stats", async ({ cid }) => {
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const [unreadDms, needsHuman, leadsToday, spend] = await Promise.all([
    prisma.conversation.count({ where: { companyId: cid, unread: true } }),
    prisma.conversation.count({ where: { companyId: cid, needsHuman: true } }),
    prisma.lead.count({ where: { companyId: cid, createdAt: { gte: dayStart } } }),
    prisma.adStat.aggregate({ where: { companyId: cid }, _sum: { spend: true, leads: true, messages: true } }),
  ]);
  const [posts, leads, pendingComments, ads, accounts] = await Promise.all([
    prisma.post.groupBy({ by: ["status"], where: { companyId: cid }, _count: true }),
    prisma.lead.groupBy({ by: ["temperature"], where: { companyId: cid }, _count: true }),
    prisma.comment.count({ where: { companyId: cid, replyStatus: "PENDING" } }),
    prisma.ad.count({ where: { companyId: cid } }),
    prisma.socialAccount.count({ where: { companyId: cid } }),
  ]);
  return {
    posts: Object.fromEntries(posts.map((p) => [p.status, p._count])),
    leads: Object.fromEntries(leads.map((l) => [l.temperature, l._count])),
    pendingComments, ads, accounts, unreadDms, needsHuman, leadsToday,
    adSpend7d: spend._sum.spend || 0,
    adResults7d: (spend._sum.leads || 0) + (spend._sum.messages || 0),
  };
});

auth("GET", "activity", async ({ cid }) =>
  prisma.activityLog.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 50 })
);

// ================= SOCIAL ACCOUNTS =================
auth("GET", "accounts", async ({ cid }) =>
  (await prisma.socialAccount.findMany({ where: { companyId: cid }, orderBy: { createdAt: "asc" } })).map(hideToken)
);

auth("POST", "accounts", async ({ cid, body }) => {
  const platform = need(body.platform, "Platform din");
  if (!PLATFORMS.includes(platform as any)) throw new HttpError(400, "Bhul platform");
  const data = {
    platform,
    externalId: need(body.externalId, "Page/Account ID din"),
    accessToken: need(body.accessToken, "Access token din"),
    adAccountId: String(body.adAccountId || ""),
    pageId: platform === "FACEBOOK" ? String(body.externalId || "").trim() : String(body.pageId || ""),
  };
  let name = String(body.name || "");
  try {
    if (platform === "LINKEDIN") name = (await checkAccount(data)) || name;
    else {
      // User token dileo Page token e bodle ney, na parle add kore na
      const r = await resolvePageToken(platform, data.externalId, data.accessToken);
      Object.assign(data, { accessToken: r.token, pageId: r.pageId });
      name = r.name || name;
    }
  } catch (e: any) {
    throw new HttpError(400, "Token/ID kaj korche na: " + e.message);
  }
  // age theke thakle duita na baniye oitai update
  const old = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform, externalId: data.externalId } });
  if (old) {
    const { adAccountId, ...rest } = data;
    const up = await prisma.socialAccount.update({ where: { id: old.id }, data: { ...rest, name: name || old.name, ...(adAccountId ? { adAccountId } : {}) } });
    await log(cid, "System", `${platform} token update: ${up.name}`);
    return hideToken(up);
  }
  const acc = await prisma.socialAccount.create({ data: { ...data, name: name || platform, companyId: cid } });
  await log(cid, "System", `${platform} account connect: ${acc.name}`);
  return hideToken(acc);
});

// Facebook chara test: app er bhitore "Test Page"
auth("POST", "accounts/test", async ({ cid }) => {
  const exists = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform: "FACEBOOK", externalId: "TEST" } });
  if (exists) return hideToken(exists);
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const acc = await prisma.socialAccount.create({
    data: { companyId: cid, platform: "FACEBOOK", name: `${company.name} (Test Page)`, externalId: "TEST", pageId: "TEST", accessToken: "test" },
  });
  await log(cid, "System", "Test Page add holo - post gula app er Test Page tab e dekhabe");
  return hideToken(acc);
});

auth("GET", "testfeed", async ({ cid }) => {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform: "FACEBOOK", externalId: "TEST" } });
  if (!acc) return { account: null, posts: [], upcoming: [] };
  const [posts, upcoming] = await Promise.all([
    prisma.post.findMany({ where: { companyId: cid, accountId: acc.id, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: 100 }),
    prisma.post.findMany({ where: { companyId: cid, accountId: acc.id, status: "APPROVED" }, orderBy: { scheduledAt: "asc" }, take: 100 }),
  ]);
  return { account: hideToken(acc), posts, upcoming };
});

// Meta user token diye shob page + Instagram ek click e import
auth("POST", "accounts/meta-import", async ({ cid, body }) => {
  // short token dileo nije long-lived kore nibe (.env e META_APP_ID + META_APP_SECRET thakle)
  const r = await importPages(cid, need(body.userToken, "Meta user token din"), String(body.adAccountId || ""));
  return { imported: r.added, updated: r.updated, pages: r.pages };
});

// ================= LOGIN WITH FACEBOOK =================
const back = (q: string) => Response.redirect(`${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}/dashboard?${q}`, 302);

add("GET", "meta/connect", async ({ req }) => {
  const user = await getUser(req);
  if (!user) return Response.redirect(`${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}/`, 302);
  if (user.role !== "OWNER") return back(`fb_error=${encodeURIComponent("Account connect shudhu owner korte pare")}`);
  try {
    return Response.redirect(loginUrl(user.companyId), 302);
  } catch (e: any) {
    return back(`fb_error=${encodeURIComponent(e.message)}`);
  }
});

add("GET", "meta/callback", async ({ req, url }) => {
  const err = url.searchParams.get("error_description") || url.searchParams.get("error_message") || url.searchParams.get("error");
  if (err) return back(`fb_error=${encodeURIComponent(err)}`);
  const cid = readState(url.searchParams.get("state") || "");
  const user = await getUser(req);
  if (!cid || !user || user.companyId !== cid || user.role !== "OWNER") return back(`fb_error=${encodeURIComponent("Login er meyad shesh - abar Connect chapun")}`);
  try {
    const token = await exchangeCode(url.searchParams.get("code") || "");
    const r = await importPages(cid, token);
    if (!r.pages) return back(`fb_error=${encodeURIComponent("Kono page pawa jay nai - login er somoy page select korun, ar apni page er admin kina dekhun")}`);
    return back(`fb_connected=${r.pages}`);
  } catch (e: any) {
    return back(`fb_error=${encodeURIComponent(e.message)}`);
  }
});

// Meta App Review er jonno: Data Deletion callback
add("POST", "meta/data-deletion", async ({ req }) => {
  const form = await req.formData().catch(() => null);
  const data = parseSignedRequest(String(form?.get("signed_request") || ""));
  if (!data) return json({ error: "Bad signed_request" }, 400);
  const code = `del-${Date.now().toString(36)}`;
  console.log("[meta] data deletion request", data.user_id, code);
  const base = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
  return json({ url: `${base}/data-deletion?code=${code}`, confirmation_code: code });
});

auth("PATCH", "accounts/:id", async ({ cid, params, body }) => {
  const acc = await prisma.socialAccount.findFirst({ where: { id: params.id, companyId: cid } });
  if (!acc) throw new HttpError(404, "Account nai");
  const data: Record<string, string> = {};
  for (const f of ["name", "accessToken", "pageId"]) if (typeof body[f] === "string" && body[f].trim()) data[f] = body[f].trim();
  if (typeof body.adAccountId === "string") data.adAccountId = body.adAccountId.replace(/^act_/, "").trim();
  if (data.accessToken && acc.platform !== "LINKEDIN" && acc.externalId !== "TEST") {
    try {
      const r = await resolvePageToken(acc.platform, acc.externalId, data.accessToken);
      Object.assign(data, { accessToken: r.token, pageId: r.pageId });
    } catch (e: any) {
      throw new HttpError(400, "Token update hoy nai: " + e.message);
    }
  }
  await prisma.socialAccount.update({ where: { id: acc.id }, data });
  if (data.accessToken) await log(cid, "System", `${acc.platform} token update: ${data.name || acc.name}`);
  return { ok: true };
});

// Ei token diye ekhon post kora jabe kina
auth("GET", "accounts/:id/check", async ({ cid, params }) => {
  const acc = await prisma.socialAccount.findFirst({ where: { id: params.id, companyId: cid } });
  if (!acc) throw new HttpError(404, "Account nai");
  if (acc.externalId === "TEST") return { ok: true, message: "Test page - Facebook e jay na" };
  if (acc.platform === "LINKEDIN") return { ok: true, message: "" };
  return checkPostToken(acc);
});

auth("DELETE", "accounts/:id", async ({ cid, params }) => {
  await prisma.socialAccount.deleteMany({ where: { id: params.id, companyId: cid } });
  return { ok: true };
});

// ================= CAMPAIGNS (Strategist + Copywriter) =================
auth("GET", "campaigns", async ({ cid }) =>
  prisma.campaign.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, include: { _count: { select: { posts: true } } } })
);

auth("POST", "campaigns", async ({ cid, body }) => {
  const platforms = (Array.isArray(body.platforms) ? body.platforms : ["FACEBOOK", "INSTAGRAM"]).filter((p: string) =>
    PLATFORMS.includes(p as any)
  );
  if (!platforms.length) throw new HttpError(400, "Kompokkhe ekta platform select korun");
  const camp = await prisma.campaign.create({
    data: {
      companyId: cid,
      name: need(body.name, "Campaign name din"),
      goal: need(body.goal, "Goal likhun"),
      offer: body.offer || "",
      audience: body.audience || "",
      platforms: platforms.join(","),
      startDate: body.startDate ? new Date(body.startDate) : new Date(),
      weeks: Math.min(8, Math.max(1, Number(body.weeks) || 2)),
      postsPerWeek: Math.min(14, Math.max(1, Number(body.postsPerWeek) || 5)),
    },
  });
  await runStrategist(camp.id);
  return prisma.campaign.findUnique({ where: { id: camp.id } });
});

auth("POST", "campaigns/:id/replan", async ({ cid, params }) => {
  await prisma.campaign.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  return runStrategist(params.id);
});

auth("POST", "campaigns/:id/generate", async ({ cid, params, body, user }) => {
  await prisma.campaign.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const since = new Date();
  const made = await generateCampaignPosts(params.id, !!body.withImages);
  await draftUnlessAllowed(user, since);
  return { made };
});

auth("DELETE", "campaigns/:id", async ({ cid, params }) => {
  await prisma.campaign.deleteMany({ where: { id: params.id, companyId: cid } });
  return { ok: true };
});

// ================= POSTS =================
auth("GET", "posts", async ({ cid, url }) => {
  const status = url.searchParams.get("status");
  // baki post age (shomoy onujayi), tarpor publish howa gula (notun ta age) - din e 30 ta post holeo shamner gula hariye jabe na
  const [open, done] = await Promise.all([
    status === "PUBLISHED" ? [] : prisma.post.findMany({
      where: { companyId: cid, status: status || { not: "PUBLISHED" } },
      orderBy: [{ scheduledAt: "asc" }, { createdAt: "desc" }], take: 300,
    }),
    status && status !== "PUBLISHED" ? [] : prisma.post.findMany({
      where: { companyId: cid, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" }, take: 100,
    }),
  ]);
  return [...open, ...done];
});

auth("POST", "posts", async ({ cid, body, user }) => {
  const platform = need(body.platform, "Platform din");
  const since = new Date();
  const made = await quickPost(cid, {
    platform,
    type: ["TEXT", "IMAGE", "REEL"].includes(body.type) ? body.type : "IMAGE",
    stage: STAGES.includes(body.stage) ? body.stage : "AWARENESS",
    topic: need(body.topic, "Topic likhun"),
  });
  await draftUnlessAllowed(user, since);
  return prisma.post.findUniqueOrThrow({ where: { id: made.id } });
});

/** Publish anumoti na thakle ei matro toiri howa post Draft e thakbe (autopilot ON holeo) */
async function draftUnlessAllowed(user: any, since: Date) {
  if (canPublish(user, user.company)) return;
  await prisma.post.updateMany({ where: { companyId: user.companyId, status: "APPROVED", createdAt: { gte: since } }, data: { status: "DRAFT" } });
}

async function ownPost(cid: string, id: string) {
  const p = await prisma.post.findFirst({ where: { id, companyId: cid } });
  if (!p) throw new HttpError(404, "Post pawa jay nai");
  return p;
}

// ================= AUTO CONTENT AGENT =================
auth("GET", "auto", async ({ cid }) => {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  let analysis = null;
  try { analysis = c.pageAnalysis ? JSON.parse(c.pageAnalysis) : null; } catch { /* ignore */ }
  const upcoming = await prisma.post.findMany({
    // shomoy par howa Draft o thake, jate notun date deya jay
    where: { companyId: cid, status: { in: ["APPROVED", "DRAFT"] }, scheduledAt: { not: null } },
    orderBy: [{ scheduledAt: "asc" }, { createdAt: "asc" }], take: 300,
    select: { id: true, topic: true, imageFile: true, videoFile: true, type: true, scheduledAt: true, status: true, platform: true },
  });
  return {
    settings: readSettings(c), on: c.autoContentOn, logoFile: c.logoFile, styleRefFile: c.styleRefFile,
    analysis, job: jobStatus(cid), lastAutoRun: c.lastAutoRun, upcoming,
  };
});

auth("PATCH", "auto", async ({ cid, body }) => {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const data: Record<string, unknown> = {};
  if (body.settings && typeof body.settings === "object") {
    const cur = readSettings(c);
    const n = { ...cur, ...body.settings };
    n.perDay = Math.min(MAX_PER_DAY, Math.max(1, Math.round(Number(n.perDay)) || DEFAULT_SETTINGS.perDay));
    n.daysAhead = Math.min(30, Math.max(1, Number(n.daysAhead) || DEFAULT_SETTINGS.daysAhead));
    n.platforms = (Array.isArray(n.platforms) ? n.platforms : ["FACEBOOK"]).filter((x: string) => PLATFORMS.includes(x as any));
    if (!n.platforms.length) n.platforms = ["FACEBOOK"];
    n.times = (Array.isArray(n.times) ? n.times : String(n.times || "").split(",")).map((t: string) => String(t).trim()).filter((t: string) => /^\d{1,2}:\d{2}$/.test(t));
    if (!/^[+-]\d{2}:\d{2}$/.test(n.tz)) n.tz = "+06:00";
    data.autoSettings = JSON.stringify(n);
  }
  if (typeof body.on === "boolean") data.autoContentOn = body.on;
  if (typeof body.logoFile === "string") data.logoFile = body.logoFile;
  if (typeof body.styleRefFile === "string") data.styleRefFile = body.styleRefFile;
  await prisma.company.update({ where: { id: cid }, data });
  if (typeof body.on === "boolean") await log(cid, "Auto Content", `Autopilot content ${body.on ? "ON" : "OFF"}`);
  return { ok: true };
});

// Ready post er date/time (ar approve/draft) ekbare onekgula bodlano
auth("POST", "auto/schedule", async ({ cid, body }) => {
  const items: any[] = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, "Kono post select kora nai");
  if (items.length > 300) throw new HttpError(400, "Ekbare 300 tar beshi na");
  const posts = await prisma.post.findMany({ where: { companyId: cid, id: { in: items.map((x) => String(x?.id)) } } });
  const changes: { id: string; data: { scheduledAt?: Date; status?: string } }[] = [];
  for (const it of items) {
    const post = posts.find((x) => x.id === String(it?.id));
    if (!post || !["DRAFT", "APPROVED"].includes(post.status)) continue; // er moddhe publish/delete hoye geche
    const data: { scheduledAt?: Date; status?: string } = {};
    if (it.scheduledAt) {
      const at = new Date(it.scheduledAt);
      if (isNaN(at.getTime())) throw new HttpError(400, `"${post.topic}" er date thik na`);
      if (at.getTime() < Date.now()) throw new HttpError(400, `"${post.topic}" er shomoy par hoye geche - shamner date/time din`);
      data.scheduledAt = at;
    }
    if (["DRAFT", "APPROVED"].includes(it.status)) data.status = it.status;
    const at = data.scheduledAt || post.scheduledAt;
    if (data.status === "APPROVED" && post.status !== "APPROVED" && (!at || at.getTime() < Date.now()))
      throw new HttpError(400, `"${post.topic}" er shomoy par hoye geche - age notun date/time din`);
    if (data.status === "APPROVED") Object.assign(data, { releaseId: null, releaseHash: "" });
    if (Object.keys(data).length) changes.push({ id: post.id, data });
  }
  // status abar check: majhkhane publish hoye gele jate abar post na hoy
  const res = await prisma.$transaction(changes.map((x) =>
    prisma.post.updateMany({ where: { id: x.id, companyId: cid, status: { in: ["DRAFT", "APPROVED"] } }, data: x.data })));
  const updated = res.reduce((t, r) => t + r.count, 0);
  if (updated) await log(cid, "Auto Content", `${updated} ta post er schedule update holo`);
  return { updated, skipped: items.length - updated };
});

auth("POST", "auto/analyze", async ({ cid }) => analyzePage(cid));
auth("POST", "auto/generate", async ({ cid, body, user }) => {
  const since = new Date();
  const out = await generateBatch(cid, Number(body.count) || undefined);
  await draftUnlessAllowed(user, since);
  return out;
});

// ================= POST STUDIO (Gemini design) + BULK =================
auth("POST", "upload", async ({ req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !(file.type.startsWith("image/") || file.type.startsWith("video/") || file.type.startsWith("audio/"))) throw new HttpError(400, "Image, video ba audio din");
  if (file.size > 500 * 1024 * 1024) throw new HttpError(400, "File 500MB er beshi - choto/compress kore din");
  const kind = file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : "image";
  const ext = file.name.split(".").pop() || (kind === "video" ? "mp4" : kind === "audio" ? "mp3" : "jpg");
  return { file: await saveMedia(Buffer.from(await file.arrayBuffer()), ext), type: kind };
});

auth("POST", "studio/design", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const aspect = ["1:1", "4:5", "9:16", "16:9", "3:4"].includes(body.aspect) ? body.aspect : "1:1";
  return designPost(company, {
    idea: need(body.idea, "Post ki niye hobe likhun"),
    headline: body.headline || "", points: body.points || "",
    style: body.style in STYLES || body.style === "custom" ? body.style : "dark-tech", customStyle: body.customStyle || "",
    aspect, textLanguage: body.textLanguage === "Bangla" ? "Bangla" : "English",
    count: Number(body.count) || 2, logoFile: body.logoFile || "", refFile: body.refFile || "",
  });
});

auth("POST", "studio/edit", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  return { file: await editDesign(company, need(body.file, "Design select korun"), need(body.instruction, "Ki change korben likhun"), body.aspect, body.logoFile || "") };
});

auth("POST", "studio/caption", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const platform = PLATFORMS.includes(body.platform) ? body.platform : "FACEBOOK";
  if (body.file) return captionFromImage(company, String(body.file), platform, body.note ? `Extra info: ${body.note}` : "");
  const copy = await writeCopy(company, { platform, type: "TEXT", stage: "AWARENESS", topic: need(body.note, "Chobi ba topic din") });
  return { caption: copy.caption, hashtags: copy.hashtags };
});

// Ekbare onek post: X ghonta por por nije jabe
auth("POST", "posts/bulk", async ({ cid, body }) => {
  const items = (Array.isArray(body.items) ? body.items : [])
    .map((x: any) => ({ file: String(x.file || ""), type: x.type === "video" ? "video" : "image", caption: String(x.caption || "").trim() }))
    .filter((x: any) => x.file || x.caption);
  if (!items.length) throw new HttpError(400, "Kono post nai");
  if (items.length > 100) throw new HttpError(400, "Ekbare 100 tar beshi na");
  const platforms = (Array.isArray(body.platforms) ? body.platforms : ["FACEBOOK"]).filter((x: string) => PLATFORMS.includes(x as any));
  if (!platforms.length) throw new HttpError(400, "Platform select korun");
  const gapMin = Math.max(20, Math.round(Number(body.gapHours || 2) * 60));
  const start = body.startAt ? new Date(body.startAt) : new Date(Date.now() + 2 * 60_000);
  if (isNaN(start.getTime())) throw new HttpError(400, "Shuru somoy thik din");
  const accounts = await prisma.socialAccount.findMany({ where: { companyId: cid, platform: { in: platforms } } });
  const missing = platforms.filter((pl: string) => !accounts.find((a) => a.platform === pl));
  if (missing.length) throw new HttpError(400, `${missing.join(", ")} account connect kora nai (Social Accounts)`);

  let made = 0;
  for (const [k, it] of items.entries()) {
    const when = new Date(start.getTime() + k * gapMin * 60_000);
    for (const pl of platforms) {
      if (pl === "INSTAGRAM" && !it.file) continue; // Instagram e chobi lagbe
      await prisma.post.create({
        data: {
          companyId: cid, accountId: accounts.find((a) => a.platform === pl)?.id, platform: pl,
          caption: it.caption, imageFile: it.type === "image" ? it.file : "", videoFile: it.type === "video" ? it.file : "",
          type: it.type === "video" ? "REEL" : it.file ? "IMAGE" : "TEXT",
          topic: it.caption.split("\n")[0].slice(0, 80), scheduledAt: when, status: "APPROVED",
        },
      });
      made++;
    }
  }
  const last = new Date(start.getTime() + (items.length - 1) * gapMin * 60_000);
  await log(cid, "Publisher", `Bulk: ${made} ta post schedule, ${(gapMin / 60).toFixed(1)} ghonta por por, shesh ta ${last.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}`);
  return { made, first: start, last };
});

// Nijer chobi/video + nijer caption - AI chara
auth("POST", "posts/manual", async ({ cid, req, user }) => {
  const form = await req.formData();
  const live = canPublish(user, user.company);
  if (!live && String(form.get("publishNow")) === "true") throw new HttpError(403, "Publish korar anumoti nai");
  const platform = String(form.get("platform") || "FACEBOOK");
  if (!PLATFORMS.includes(platform as any)) throw new HttpError(400, "Bhul platform");
  const caption = String(form.get("caption") || "").trim();
  const kind = String(form.get("kind") || "POST"); // POST | STORY | CAROUSEL
  const file = form.get("file");
  const many = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0 && f.type.startsWith("image/"));
  if (kind === "CAROUSEL") {
    if (many.length < 2 || many.length > 10) throw new HttpError(400, "Carousel e 2 theke 10 ta chobi din");
    const names: string[] = [];
    for (const f of many) names.push(await saveMedia(Buffer.from(await f.arrayBuffer()), f.name.split(".").pop() || "jpg"));
    const when = String(form.get("scheduledAt") || "");
    const acc = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform } });
    const post = await prisma.post.create({
      data: {
        companyId: cid, accountId: acc?.id, platform, caption, type: "CAROUSEL", imageFile: names[0], mediaFiles: JSON.stringify(names.slice(1)),
        topic: caption.split("\n")[0].slice(0, 80) || "Carousel", scheduledAt: when ? new Date(when) : null, status: when && live ? "APPROVED" : "DRAFT",
      },
    });
    if (String(form.get("publishNow")) === "true") { await runPublisher(post.id); return prisma.post.findUnique({ where: { id: post.id } }); }
    return post;
  }
  if (kind === "STORY" && !(file instanceof File && file.size)) throw new HttpError(400, "Story te chobi ba video din");
  if (!caption && !(file instanceof File && file.size)) throw new HttpError(400, "Caption ba chobi din");
  let imageFile = "", videoFile = "";
  if (file instanceof File && file.size) {
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) throw new HttpError(400, "Shudhu image ba video");
    const name = await saveMedia(Buffer.from(await file.arrayBuffer()), file.name.split(".").pop() || (isVideo ? "mp4" : "jpg"));
    if (isVideo) videoFile = name; else imageFile = name;
  }
  const when = String(form.get("scheduledAt") || "");
  const acc = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform } });
  const post = await prisma.post.create({
    data: {
      companyId: cid, accountId: acc?.id, platform, caption, imageFile, videoFile,
      type: kind === "STORY" ? "STORY" : videoFile ? "REEL" : imageFile ? "IMAGE" : "TEXT",
      topic: caption.split("\n")[0].slice(0, 80) || (kind === "STORY" ? "Story" : ""),
      scheduledAt: when ? new Date(when) : null,
      status: when && live ? "APPROVED" : "DRAFT",
    },
  });
  if (String(form.get("publishNow")) === "true") {
    await runPublisher(post.id);
    return prisma.post.findUnique({ where: { id: post.id } });
  }
  return post;
});

auth("PATCH", "posts/:id", async ({ cid, params, body }) => {
  const p = await ownPost(cid, params.id);
  if (["PUBLISHED", "PUBLISHING", "UNKNOWN"].includes(p.status)) throw new HttpError(400, "Pathano / jachai baki post edit kora jay na");
  const data: Record<string, unknown> = {};
  for (const f of ["caption", "hashtags", "script", "imagePrompt", "topic"]) if (typeof body[f] === "string") data[f] = body[f];
  if (body.scheduledAt !== undefined) data.scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : null;
  if (["DRAFT", "APPROVED"].includes(body.status)) data.status = body.status;
  // nije alada kore approve korle ager mash-approval ar dhorbe na
  if (body.status === "APPROVED") Object.assign(data, { releaseId: null, releaseHash: "", error: "" });
  if (body.removeImage) data.imageFile = "";
  if (body.removeVideo) data.videoFile = "";
  return prisma.post.update({ where: { id: p.id }, data });
});

auth("POST", "posts/:id/image", async ({ cid, params }) => {
  await ownPost(cid, params.id);
  return { file: await runCreative(params.id) };
});

// Same design, onno size (4:5, 1:1, 9:16, 16:9). Ek-i chobir FB + IG post ek shathe bodlay.
auth("POST", "posts/:id/resize", async ({ cid, params, body }) => {
  const p = await ownPost(cid, params.id);
  if (p.status === "PUBLISHED") throw new HttpError(400, "Published post er size bodlano jay na");
  if (!p.imageFile || p.videoFile || p.type === "CAROUSEL") throw new HttpError(400, "Shudhu ek chobir post er size bodlano jay");
  if (!["1:1", "4:5", "9:16", "16:9"].includes(body.aspect)) throw new HttpError(400, "Size select korun");
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const file = await resizeDesign(company, p.imageFile, body.aspect);
  await prisma.post.updateMany({ where: { companyId: cid, imageFile: p.imageFile, status: { notIn: ["PUBLISHED", "PUBLISHING", "UNKNOWN"] }, type: { not: "CAROUSEL" } }, data: { imageFile: file } });
  return { file };
});

// Shudhu design er majher chobi ta notun kore (lekha, size, schedule ager motoi)
auth("POST", "posts/:id/art", async ({ cid, params }) => {
  const p = await ownPost(cid, params.id);
  if (p.status === "PUBLISHED") throw new HttpError(400, "Published post er chobi bodlano jay na");
  if (!p.imageFile || p.videoFile || p.type === "CAROUSEL") throw new HttpError(400, "Shudhu ek chobir post er chobi bodlano jay");
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const file = await newArt(company, p.imageFile, p.topic);
  await prisma.post.updateMany({ where: { companyId: cid, imageFile: p.imageFile, status: { notIn: ["PUBLISHED", "PUBLISHING", "UNKNOWN"] }, type: { not: "CAROUSEL" } }, data: { imageFile: file } });
  return { file };
});

auth("POST", "posts/:id/rewrite", async ({ cid, params }) => {
  const p = await ownPost(cid, params.id);
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const copy = await writeCopy(company, p);
  return prisma.post.update({ where: { id: p.id }, data: copy });
});

auth("POST", "posts/:id/media", async ({ cid, params, req }) => {
  await ownPost(cid, params.id);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "File din");
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) throw new HttpError(400, "Shudhu image ba video");
  const ext = file.name.split(".").pop() || (isVideo ? "mp4" : "jpg");
  const name = await saveMedia(Buffer.from(await file.arrayBuffer()), ext);
  return prisma.post.update({ where: { id: params.id }, data: isVideo ? { videoFile: name } : { imageFile: name } });
});

auth("POST", "posts/:id/publish", async ({ cid, params }) => {
  await ownPost(cid, params.id);
  await runPublisher(params.id);
  return prisma.post.findUnique({ where: { id: params.id } });
});

auth("DELETE", "posts/:id", async ({ cid, params }) => {
  await prisma.post.deleteMany({ where: { id: params.id, companyId: cid } });
  return { ok: true };
});

// ================= ADS =================
auth("GET", "ads", async ({ cid }) =>
  prisma.ad.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 100, include: { post: { select: { topic: true, caption: true } } } })
);

auth("POST", "ads", async ({ cid, body }) => {
  const dailyBudget = Number(body.dailyBudget);
  const days = Number(body.days);
  if (!(dailyBudget > 0) || !(days > 0)) throw new HttpError(400, "Budget ar din thik din");
  await runAds(cid, need(body.postId, "Post select korun"), {
    dailyBudget,
    days: Math.min(60, days),
    countries: String(body.countries || "BD").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean),
    ageMin: Math.max(18, Number(body.ageMin) || 18),
    ageMax: Math.min(65, Number(body.ageMax) || 45),
  });
  return { ok: true };
});

// ================= COMMENTS =================
auth("GET", "comments", async ({ cid }) =>
  prisma.comment.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 200, include: { post: { select: { topic: true } } } })
);

auth("POST", "comments/sync", async ({ cid }) => ({ found: await runCommunity(cid) }));

auth("POST", "comments/:id/send", async ({ cid, params, body }) => {
  const c = await prisma.comment.findFirst({ where: { id: params.id, companyId: cid } });
  if (!c) throw new HttpError(404, "Comment nai");
  await sendReply(c.id, typeof body.reply === "string" ? body.reply : undefined);
  return { ok: true };
});

auth("POST", "comments/:id/skip", async ({ cid, params }) => {
  await prisma.comment.updateMany({ where: { id: params.id, companyId: cid }, data: { replyStatus: "SKIPPED" } });
  return { ok: true };
});

// ================= LEADS =================
auth("GET", "leads", async ({ cid }) =>
  prisma.lead.findMany({ where: { companyId: cid }, orderBy: [{ score: "desc" }, { createdAt: "desc" }], take: 500 })
);

auth("POST", "leads", async ({ cid, body }) => {
  const { lead } = await ingestLead(cid, {
    name: need(body.name, "Nam din"), contact: body.contact || "", source: body.source || "MANUAL", message: body.message || "",
  });
  return lead;
});

auth("POST", "leads/sync", async ({ cid }) => {
  const accs = await prisma.socialAccount.findMany({ where: { companyId: cid, platform: "FACEBOOK" } });
  let added = 0;
  for (const a of accs) added += await syncLeadForms(a);
  return { added };
});

auth("POST", "leads/:id/crm", async ({ cid, params }) => {
  await prisma.lead.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (!(await pushToCrm(params.id))) throw new HttpError(400, "CRM e pathano jay nai - Settings e URL check korun");
  return { ok: true };
});

auth("POST", "leads/:id/score", async ({ cid, params }) => {
  await prisma.lead.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  await scoreLead(params.id);
  return { ok: true };
});

auth("PATCH", "leads/:id", async ({ cid, params, body, user }) => {
  if (body.status !== undefined && !LEAD_STATUSES.includes(body.status)) throw new HttpError(400, "Bhul status");
  return updateLead(cid, params.id, {
    status: body.status,
    saleValue: body.saleValue !== undefined && body.saleValue !== "" ? Number(body.saleValue) : undefined,
    lostReason: body.lostReason,
    nextFollowUpAt: body.nextFollowUpAt,
    assignedTo: body.assignedTo,
  }, user.name);
});

auth("GET", "leads/:id", async ({ cid, params }) => {
  const lead = await prisma.lead.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const activities = await prisma.leadActivity.findMany({ where: { leadId: lead.id }, orderBy: { createdAt: "desc" }, take: 100 });
  const referrer = lead.refBy ? await prisma.lead.findFirst({ where: { companyId: cid, referralCode: lead.refBy }, select: { id: true, name: true } }) : null;
  return { lead, activities, referrer };
});

auth("POST", "leads/:id/call", async ({ cid, params, body, user }) =>
  logCall(cid, params.id, { outcome: need(body.outcome, "Call er fol bolun"), note: body.note || "", nextFollowUpAt: body.nextFollowUpAt, type: body.type === "NOTE" ? "NOTE" : "CALL" }, user.name)
);

auth("POST", "leads/:id/message", async ({ cid, params, body, user }) => {
  const lead = await prisma.lead.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (!lead.phone) throw new HttpError(400, "Ei lead er phone number nai");
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const text = need(body.text, "Message likhun").slice(0, 1000);
  const via = await sendToContact(company, lead.phone, text, lead.name, body.channel || "auto");
  await addActivity(cid, lead.id, { type: via, outcome: "Sent", note: text, by: user.name });
  if (!lead.contactedAt) await prisma.lead.update({ where: { id: lead.id }, data: { contactedAt: new Date(), status: lead.status === "NEW" ? "CONTACTED" : lead.status } });
  return { via };
});

// ================= SALES CRM =================
auth("GET", "crm/board", async ({ cid }) => crmBoard(cid));
auth("POST", "crm/followups/run", async ({ cid }) => ({ sent: await runFollowUps(cid) }));
auth("GET", "crm/followups/default", async () => DEFAULT_FOLLOWUPS);
auth("POST", "messaging/test", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const via = await sendToContact(company, need(body.phone, "Test er jonno nijer phone number din"), `${company.name}: Haeli-X test message ✅`, "", body.channel || "auto");
  return { via };
});

// ================= PROFIT & NUMBERS =================
auth("GET", "profit", async ({ cid, url }) => profitSummary(cid, url.searchParams.get("period") || "month"));

// ================= LANDING PAGES =================
auth("GET", "landing", async ({ cid }) => {
  const pages = await prisma.landingPage.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" } });
  const counts = await prisma.lead.groupBy({ by: ["landing"], where: { companyId: cid, landing: { in: pages.map((p) => p.slug) } }, _count: true });
  const sold = await prisma.lead.groupBy({ by: ["landing"], where: { companyId: cid, status: "CONVERTED", landing: { in: pages.map((p) => p.slug) } }, _count: true });
  const m = new Map(counts.map((c) => [c.landing, c._count]));
  const ms = new Map(sold.map((c) => [c.landing, c._count]));
  return pages.map((p) => ({ ...p, leads: m.get(p.slug) || 0, sales: ms.get(p.slug) || 0 }));
});

auth("POST", "landing/ai", async ({ cid, body }) => {
  const offer = need(body.offer, "Offer ta likhun (jemon: Free IELTS mock test)");
  const r = await writeLanding(cid, offer, body.audience || "");
  const page = await prisma.landingPage.create({
    data: { companyId: cid, slug: slugify(r.title), title: r.title, content: JSON.stringify(r.content), questions: JSON.stringify(r.questions) },
  });
  await log(cid, "Landing", `Notun landing page: ${page.title}`);
  return page;
});

auth("PATCH", "landing/:id", async ({ cid, params, body }) => {
  await prisma.landingPage.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const data: Record<string, unknown> = {};
  if (typeof body.title === "string") data.title = body.title.trim().slice(0, 120);
  if (body.content && typeof body.content === "object") data.content = JSON.stringify(body.content);
  if (Array.isArray(body.questions)) data.questions = JSON.stringify(body.questions.map(String).filter(Boolean).slice(0, 5));
  if (["DRAFT", "LIVE"].includes(body.status)) data.status = body.status;
  return prisma.landingPage.update({ where: { id: params.id }, data });
});

auth("DELETE", "landing/:id", async ({ cid, params }) => {
  await prisma.landingPage.deleteMany({ where: { id: params.id, companyId: cid } });
  return { ok: true };
});

auth("POST", "tracking/test", async ({ cid }) => checkPixel(await prisma.company.findUniqueOrThrow({ where: { id: cid } })));

// ================= CUSTOMERS & REFERRALS =================
auth("GET", "customers", async ({ cid }) => customers(cid));
auth("POST", "customers/ai", async ({ cid, body }) => ({ text: await writeBroadcast(cid, String(body.kind || "offer"), String(body.extra || "")) }));
auth("POST", "customers/broadcast", async ({ cid, body, user }) => {
  const text = need(body.text, "Message likhun");
  let landingUrl = "";
  if (body.landingId) {
    const lp = await prisma.landingPage.findFirst({ where: { id: String(body.landingId), companyId: cid } });
    if (lp) landingUrl = `${(process.env.APP_URL || "").replace(/\/$/, "")}/l/${lp.slug}`;
  }
  if (text.includes("{ref_link}") && !landingUrl) throw new HttpError(400, "{ref_link} er jonno ekta LIVE landing page select korun");
  return broadcast(cid, text, {
    ids: Array.isArray(body.ids) ? body.ids.map(String) : undefined,
    channel: ["WHATSAPP", "SMS"].includes(body.channel) ? body.channel : "auto",
    landingUrl, by: user.name,
  });
});

auth("GET", "leads/export", async ({ cid }) => {
  const leads = await prisma.lead.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" } });
  const esc = (s: unknown) => `"${String(s ?? "").replace(/"/g, '""')}"`;
  const csv = ["name,phone,email,contact,source,campaign,utm_source,utm_campaign,utm_content,landing,score,temperature,status,saleValue,soldAt,lostReason,referralCode,refBy,message,nextAction,createdAt"]
    .concat(leads.map((l) => [
      l.name, l.phone, l.email, l.contact, l.source, l.campaign, l.utmSource, l.utmCampaign, l.utmContent, l.landing, l.score, l.temperature, l.status,
      l.saleValue, l.soldAt?.toISOString() || "", l.lostReason, l.referralCode || "", l.refBy, l.message, l.nextAction, l.createdAt.toISOString(),
    ].map(esc).join(",")))
    .join("\n");
  return new Response("\uFEFF" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="leads.csv"' },
  });
});

// ================= REPORTS =================
auth("GET", "reports", async ({ cid }) => prisma.report.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 20 }));
auth("POST", "reports", async ({ cid }) => {
  await syncAdStats(cid).catch(() => {});
  return runAnalyst(cid);
});


// ================= WEBHOOK ON (page subscribe) =================
auth("POST", "accounts/:id/webhook", async ({ cid, params }) => {
  const acc = await prisma.socialAccount.findFirst({ where: { id: params.id, companyId: cid } });
  if (!acc) throw new HttpError(404, "Account nai");
  if (acc.platform === "LINKEDIN") throw new HttpError(400, "LinkedIn e webhook nai");
  await subscribePage(acc);
  await prisma.socialAccount.update({ where: { id: acc.id }, data: { webhookOn: true } });
  return { ok: true };
});

// ================= INBOX (Messenger + Instagram DM) =================
auth("GET", "conversations", async ({ cid, url }) => {
  const f = url.searchParams.get("filter");
  const where: Record<string, unknown> = { companyId: cid };
  if (f === "unread") where.unread = true;
  if (f === "human") where.needsHuman = true;
  const list = await prisma.conversation.findMany({
    where, orderBy: { lastMessageAt: "desc" }, take: 100,
    include: { messages: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  return list;
});

auth("GET", "conversations/:id", async ({ cid, params }) => {
  const c = await prisma.conversation.findFirst({
    where: { id: params.id, companyId: cid },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 200 } },
  });
  if (!c) throw new HttpError(404, "Conversation nai");
  if (c.unread) await prisma.conversation.update({ where: { id: c.id }, data: { unread: false } });
  const lead = c.leadId ? await prisma.lead.findUnique({ where: { id: c.leadId } }) : null;
  return { ...c, lead };
});

auth("POST", "conversations/sync", async ({ cid }) => {
  const accs = await prisma.socialAccount.findMany({ where: { companyId: cid, platform: { in: ["FACEBOOK", "INSTAGRAM"] } } });
  let n = 0;
  const errors: string[] = [];
  for (const a of accs) {
    try { n += await syncInbox(a); } catch (e: any) { errors.push(`${a.name}: ${e.message}`); }
  }
  if (errors.length && !n) throw new HttpError(400, errors.join(" | "));
  return { replied: n, errors };
});

auth("POST", "conversations/:id/send", async ({ cid, params, body }) => {
  await prisma.conversation.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  await sendDm(params.id, need(body.text, "Message likhun"));
  return { ok: true };
});

auth("POST", "conversations/:id/ai", async ({ cid, params }) => {
  await prisma.conversation.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  return { draft: await runInboxAgent(params.id) };
});

auth("PATCH", "conversations/:id", async ({ cid, params, body }) => {
  const data: Record<string, boolean> = {};
  for (const f of ["aiPaused", "needsHuman", "unread"]) if (typeof body[f] === "boolean") data[f] = body[f];
  await prisma.conversation.updateMany({ where: { id: params.id, companyId: cid }, data });
  return { ok: true };
});

// ================= ADS: campaign builder + performance =================
auth("POST", "ads/draft", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  return writeAdCopy(company, {
    objective: OBJECTIVES.includes(body.objective) ? body.objective : "LEADS",
    goal: need(body.goal, "Goal likhun"), offer: body.offer || "", audience: body.audience || "",
  });
});

auth("POST", "ads/image", async ({ req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/")) throw new HttpError(400, "Image file din");
  const ext = file.name.split(".").pop() || "jpg";
  return { file: await saveMedia(Buffer.from(await file.arrayBuffer()), ext) };
});

auth("POST", "ads/ai-image", async ({ cid, body }) => {
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  return { file: await brandImage(company, need(body.prompt, "Image er idea likhun")) };
});

auth("POST", "ads/video", async ({ req }) => {
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("video/")) throw new HttpError(400, "Video file din");
  const ext = file.name.split(".").pop() || "mp4";
  return { file: await saveMedia(Buffer.from(await file.arrayBuffer()), ext) };
});

auth("GET", "ads/locations", async ({ cid, url }) => searchLocations(cid, need(url.searchParams.get("q"), "Jayga er nam likhun")));

auth("GET", "ads/audiences", async ({ cid }) => listAudiences(cid));

auth("POST", "ads/audiences", async ({ cid, body }) => {
  const types = ["PAGE_ENGAGED", "PAGE_MESSAGED", "IG_ENGAGED", "IG_MESSAGED", "LEAD_FORM", "LEADS_LIST", "LOOKALIKE"];
  if (!types.includes(body.type)) throw new HttpError(400, "Audience type select korun");
  return createAudience(cid, {
    type: body.type, name: String(body.name || ""), days: Number(body.days) || 30,
    sourceAudienceId: body.sourceAudienceId, ratio: Number(body.ratio) || 1, country: body.country || "BD",
  });
});

auth("POST", "ads/campaign", async ({ cid, body }) => {
  if (!OBJECTIVES.includes(body.objective)) throw new HttpError(400, "Objective select korun");
  const budget = Number(body.budget);
  const days = Number(body.days);
  if (!(budget > 0) || !(days > 0)) throw new HttpError(400, "Budget ar din thik din");
  const arr = (v: unknown) => (Array.isArray(v) ? v.map(String).map((x) => x.trim()).filter(Boolean) : []);
  const variants = (Array.isArray(body.variants) ? body.variants : [])
    .filter((v: any) => v && String(v.primaryText || "").trim())
    .map((v: any) => ({ primaryText: String(v.primaryText), headline: String(v.headline || ""), description: String(v.description || "") }));
  const sh = body.scheduleHours;
  return createAdCampaign(cid, need(body.accountId, "Facebook page select korun"), {
    objective: body.objective,
    name: need(body.name, "Campaign name din"),
    budgetType: body.budgetType === "LIFETIME" ? "LIFETIME" : "DAILY",
    budget,
    startAt: body.startAt ? new Date(body.startAt).toISOString() : undefined,
    days: Math.min(90, days),
    scheduleHours: sh && sh.enabled ? { from: Number(sh.from), to: Number(sh.to), days: (sh.days || []).map(Number) } : null,
    countries: String(body.countries || "BD").split(",").map((x) => x.trim().toUpperCase()).filter(Boolean),
    locations: Array.isArray(body.locations) ? body.locations : [],
    ageMin: Math.max(13, Number(body.ageMin) || 18),
    ageMax: Math.min(65, Number(body.ageMax) || 45),
    gender: ["MALE", "FEMALE"].includes(body.gender) ? body.gender : "ALL",
    languages: arr(body.languages),
    interests: arr(body.interests),
    includeAudiences: arr(body.includeAudiences),
    excludeAudiences: arr(body.excludeAudiences),
    placements: arr(body.placements),
    format: ["VIDEO", "CAROUSEL"].includes(body.format) ? body.format : "IMAGE",
    imageFile: String(body.imageFile || ""),
    videoFile: body.videoFile ? String(body.videoFile) : undefined,
    cards: Array.isArray(body.cards) ? body.cards.map((c: any) => ({ imageFile: String(c.imageFile || ""), headline: String(c.headline || ""), description: String(c.description || "") })) : [],
    useInstagram: !!body.useInstagram,
    variants,
    form: body.form,
  });
});

auth("GET", "adstats", async ({ cid }) => adDecisions(cid));

auth("POST", "adstats/:adId/scale", async ({ cid, params }) => scaleAd(cid, params.adId, 20));

auth("POST", "adstats/sync", async ({ cid }) => {
  const errors: string[] = [];
  const c0 = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  if (c0.googleRefresh && c0.gadsCustomerId) await syncGoogleAds(cid).catch((e) => errors.push(e.message));
  if (tiktokOn(c0)) await syncTikTok(cid).catch((e) => errors.push(e.message));
  const hasMeta = await prisma.socialAccount.count({ where: { companyId: cid, platform: "FACEBOOK", adAccountId: { not: "" } } });
  const count = hasMeta ? await syncAdStats(cid) : 0;
  if (errors.length) await log(cid, "Ads", errors.join(" | "));
  const actions = await optimizeAds(cid);
  return { count, actions };
});

auth("POST", "adstats/:adId/status", async ({ cid, body, params }) => {
  if (!["ACTIVE", "PAUSED"].includes(body.status)) throw new HttpError(400, "Bhul status");
  if (body.status === "ACTIVE" && /^(g|tt):/.test(params.adId)) {
    const c = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
    if (c.adSpendCap > 0) throw new HttpError(400, "Budget limit chalu - Google/TikTok er budget app jane na, oi platform theke ON korun");
  }
  if (params.adId.startsWith("g:")) await setGoogleCampaignStatus(cid, params.adId.slice(2), body.status);
  else if (params.adId.startsWith("tt:")) await setTikTokStatus(cid, params.adId.slice(3), body.status);
  else await setAdStatus(cid, params.adId, body.status, "owner");
  return { ok: true };
});

// ================= CRM test =================
auth("POST", "crm/test", async ({ cid }) => {
  const { lead } = await ingestLead(cid, {
    name: "Test Lead", contact: "01700000000", source: "TEST", message: "CRM connection test", externalId: `test:${Date.now()}`,
  });
  const fresh = await prisma.lead.findUniqueOrThrow({ where: { id: lead.id } });
  if (fresh.crmStatus !== "SENT") throw new HttpError(400, "CRM e jay nai - URL check korun (Activity log e error ache)");
  return { ok: true };
});

// ================= PUBLIC: website lead form =================
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };

add("POST", "public/lead/:key", async ({ params, body, req }) => {
  const company = await prisma.company.findUnique({ where: { publicKey: params.key } });
  if (!company) return json({ error: "Bhul key" }, 404, CORS);
  const name = String(body.name || "").trim().slice(0, 120);
  const contact = [body.phone, body.email].filter(Boolean).map(String).join(" / ").slice(0, 200);
  if (!name || !contact) return json({ error: "Nam ar phone/email din" }, 400, CORS);
  const SYS = ["name", "phone", "email", "utm_source", "utm_medium", "utm_campaign", "utm_content", "landing", "ref", "event_id", "fbc", "fbp", "page_url", "website", "fbclid"];
  // honeypot: bot "website" field puron kore
  if (body.website) return json({ ok: true }, 200, CORS);
  const extra: Record<string, string> = {};
  for (const [k, v] of Object.entries(body)) if (!SYS.includes(k)) extra[k] = String(v).slice(0, 500);
  const s = (k: string) => (body[k] ? String(body[k]).slice(0, 300) : "");
  let landing = "";
  if (s("landing")) {
    const lp = await prisma.landingPage.findFirst({ where: { slug: s("landing"), companyId: company.id } });
    if (lp) landing = lp.slug;
  }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("x-real-ip") || "";
  await ingestLead(company.id, {
    name, contact, phone: s("phone"), email: s("email"),
    source: landing ? "Landing Page" : "Website",
    message: Object.entries(extra).map(([k, v]) => `${k}: ${v}`).join("; "), fields: extra,
    utm: { source: s("utm_source"), medium: s("utm_medium"), campaign: s("utm_campaign"), content: s("utm_content") },
    landing, refBy: s("ref"),
    tracking: { ip, ua: (req.headers.get("user-agent") || "").slice(0, 300), fbc: s("fbc"), fbp: s("fbp"), eventId: s("event_id"), url: s("page_url") },
  });
  return json({ ok: true }, 200, CORS);
});


// ================= GOOGLE (Ads + Business Profile) =================
auth("GET", "google/connect", async ({ cid }) => Response.redirect(googleLoginUrl(cid), 302));
add("GET", "google/callback", async ({ url }) => {
  const app = (process.env.APP_URL || url.origin).replace(/\/$/, "");
  try {
    if (url.searchParams.get("error")) throw new Error(url.searchParams.get("error") || "bondho kora hoyeche");
    await googleCallback(url.searchParams.get("code") || "", url.searchParams.get("state") || "");
    return Response.redirect(`${app}/dashboard?g_connected=1`, 302);
  } catch (e: any) {
    return Response.redirect(`${app}/dashboard?g_error=${encodeURIComponent(e.message)}`, 302);
  }
});
auth("POST", "google/disconnect", async ({ cid }) => {
  await prisma.company.update({ where: { id: cid }, data: { googleRefresh: "", googleEmail: "" } });
  return { ok: true };
});
const co = (cid: string) => prisma.company.findUniqueOrThrow({ where: { id: cid } });
auth("GET", "google/ads-accounts", async ({ cid }) => listAdsAccounts(await co(cid)));
auth("POST", "google/search/draft", async ({ cid, body }) => writeSearchAd(cid, need(body.offer, "Offer likhun"), need(body.url, "Landing page URL din")));
auth("POST", "google/search/create", async ({ cid, body }) => {
  const budget = Number(body.dailyBudget);
  if (!(budget > 0)) throw new HttpError(400, "Daily budget din");
  return createSearchCampaign(cid, {
    name: need(body.name, "Campaign nam din"), dailyBudget: budget, url: need(body.url, "URL din"), draft: body.draft,
    maxCpc: Number(body.maxCpc) || undefined,
    geo: String(body.geo || "").split(",").map((x) => x.trim()).filter(Boolean),
  });
});
auth("GET", "gbp/locations", async ({ cid }) => listLocations(await co(cid)));
auth("GET", "gbp/reviews", async ({ cid }) => listReviews(await co(cid)));
auth("POST", "gbp/reviews/draft", async ({ cid, body }) => ({ reply: await draftReviewReply(cid, body) }));
auth("POST", "gbp/reviews/:rid/reply", async ({ cid, params, body }) => {
  await replyReview(await co(cid), params.rid, need(body.reply, "Reply likhun").slice(0, 4000));
  await log(cid, "Google Business", "Review e reply deya holo");
  return { ok: true };
});
auth("POST", "gbp/post", async ({ cid, body }) => {
  await postToGbp(await co(cid), need(body.text, "Post likhun"), body.url || "");
  await log(cid, "Google Business", "Google profile e post holo");
  return { ok: true };
});

// ================= SEO =================
auth("GET", "seo", async ({ cid }) => prisma.seoDoc.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 50 }));
auth("POST", "seo/audit", async ({ cid, body }) => auditSite(cid, need(body.url, "Website URL din")));
auth("POST", "seo/keywords", async ({ cid, body }) => keywordPlan(cid, need(body.topic, "Topic din")));
auth("POST", "seo/blog", async ({ cid, body }) => writeBlog(cid, need(body.keyword, "Keyword din"), body.extra || ""));
auth("DELETE", "seo/:id", async ({ cid, params }) => { await prisma.seoDoc.deleteMany({ where: { id: params.id, companyId: cid } }); return { ok: true }; });

// ================= EMAIL MARKETING =================
auth("GET", "email/campaigns", async ({ cid }) => {
  const list = await prisma.emailCampaign.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 50 });
  const counts: Record<string, number> = {};
  for (const a of ["ALL", "CUSTOMERS", "OPEN", "HOT"]) counts[a] = await prisma.lead.count({ where: audienceWhere(cid, a) });
  return { list, counts };
});
auth("POST", "email/ai", async ({ cid, body }) => writeEmail(cid, need(body.goal, "Ki niye email?"), body.audience || "ALL"));
auth("POST", "email/campaigns", async ({ cid, body }) =>
  prisma.emailCampaign.create({
    data: {
      companyId: cid, subject: need(body.subject, "Subject din").slice(0, 200), body: need(body.body, "Email likhun"),
      audience: ["ALL", "CUSTOMERS", "OPEN", "HOT"].includes(body.audience) ? body.audience : "ALL",
    },
  })
);
auth("POST", "email/campaigns/:id/test", async ({ cid, params, body }) => {
  const camp = await prisma.emailCampaign.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  await sendEmail(await co(cid), need(body.to, "Test email address din"), `[TEST] ${camp.subject}`, camp.body.replace(/\{name\}/g, "Test"));
  return { ok: true };
});
auth("POST", "email/campaigns/:id/send", async ({ cid, params }) => {
  const camp = await prisma.emailCampaign.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (camp.status !== "DRAFT") throw new HttpError(400, "Ei campaign already pathano hoyeche");
  if (!emailOn(await co(cid))) throw new HttpError(400, "Age Settings e SMTP set korun");
  sendCampaign(camp.id).catch((e) => log(cid, "Email", `Campaign fail: ${e.message}`));
  return { ok: true, total: await prisma.lead.count({ where: audienceWhere(cid, camp.audience) }) };
});
auth("DELETE", "email/campaigns/:id", async ({ cid, params }) => {
  await prisma.emailCampaign.deleteMany({ where: { id: params.id, companyId: cid, status: "DRAFT" } });
  return { ok: true };
});
auth("POST", "email/test", async ({ cid, body }) => { await testSmtp(await co(cid), need(body.to, "Email din")); return { ok: true }; });
const pixelGif = () => new Response(Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64"), { headers: { "Content-Type": "image/gif", "Cache-Control": "no-store" } });
add("GET", "public/email/open/:cid/:lid/:sig", async ({ params }) => {
  if (params.sig === sign(params.cid + params.lid)) await prisma.emailCampaign.updateMany({ where: { id: params.cid }, data: { opens: { increment: 1 } } }).catch(() => {});
  return pixelGif();
});
add("GET", "public/email/click/:cid/:lid/:sig", async ({ params, url }) => {
  const to = url.searchParams.get("u") || "/";
  if (params.sig !== sign(params.cid + params.lid) || !/^https?:\/\//.test(to)) return new Response("Bad link", { status: 400 });
  await prisma.emailCampaign.updateMany({ where: { id: params.cid }, data: { clicks: { increment: 1 } } }).catch(() => {});
  return Response.redirect(to, 302);
});
add("GET", "public/email/unsub/:lid/:sig", async ({ params }) => {
  if (params.sig !== sign(params.lid)) return resultPage("Bhul link", "Ei unsubscribe link ta thik na.", false);
  await prisma.lead.updateMany({ where: { id: params.lid }, data: { emailOptOut: true } });
  return resultPage("Unsubscribe hoyeche", "Apni ar amader email paben na.", true);
});

// ================= PAYMENTS + SHOP =================
auth("GET", "payments", async ({ cid }) => {
  const list = await prisma.payment.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 200 });
  return list.map((p) => ({ ...p, link: payLink(p) }));
});
auth("POST", "payments", async ({ cid, body }) => {
  const p = await createPayment(cid, {
    amount: Number(body.amount), purpose: need(body.purpose, "Kiser jonno taka?"), leadId: body.leadId || undefined,
    name: body.name, phone: body.phone, email: body.email,
  });
  return { ...p, link: payLink(p) };
});
auth("POST", "payments/:id/send", async ({ cid, params, body, user }) => {
  const p = await prisma.payment.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (!p.phone) throw new HttpError(400, "Phone number nai");
  const c = await co(cid);
  const text = `${p.name ? p.name.split(" ")[0] + ", " : ""}${c.name} er ${p.purpose} er jonno ${p.amount} ${p.currency} payment link (bKash/Nagad/card): ${payLink(p)}`;
  const via = await sendToContact(c, p.phone, text, p.name, body.channel || "auto");
  if (p.leadId) await addActivity(cid, p.leadId, { type: via, outcome: "Payment link", note: text, by: user.name });
  return { via };
});
auth("GET", "products", async ({ cid }) => prisma.product.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" } }));
auth("POST", "products", async ({ cid, body }) => {
  const price = Number(body.price);
  if (!(price > 0)) throw new HttpError(400, "Dam din");
  return prisma.product.create({ data: { companyId: cid, name: need(body.name, "Nam din").slice(0, 120), description: String(body.description || "").slice(0, 2000), price, imageFile: String(body.imageFile || "") } });
});
auth("PATCH", "products/:id", async ({ cid, params, body }) => {
  await prisma.product.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const data: Record<string, unknown> = {};
  if (typeof body.name === "string") data.name = body.name.slice(0, 120);
  if (typeof body.description === "string") data.description = body.description.slice(0, 2000);
  if (body.price !== undefined && Number(body.price) > 0) data.price = Number(body.price);
  if (typeof body.imageFile === "string") data.imageFile = body.imageFile;
  if (typeof body.active === "boolean") data.active = body.active;
  return prisma.product.update({ where: { id: params.id }, data });
});
auth("DELETE", "products/:id", async ({ cid, params }) => { await prisma.product.deleteMany({ where: { id: params.id, companyId: cid } }); return { ok: true }; });
add("POST", "public/order/:key", async ({ params, body }) => {
  try { return json(await placeOrder(params.key, body), 200, CORS); } catch (e: any) { return json({ error: e.message }, 400, CORS); }
});
add("GET", "public/pay/:id", async ({ params }) => {
  try { return Response.redirect(await startSession(params.id), 302); } catch (e: any) { return resultPage("Payment shuru hoy nai", e.message, false); }
});
add("POST", "public/pay/:id/success", async ({ params, body }) => {
  const ok = body.val_id ? await confirmPayment(params.id, String(body.val_id)).catch(() => null) : null;
  return ok ? resultPage("Payment shofol hoyeche", `${ok.amount} ${ok.currency} paoa geche. Dhonnobad!`, true) : resultPage("Payment jachai hoy nai", "Taka kete thakle company ke janan.", false);
});
add("POST", "public/pay/:id/ipn", async ({ params, body }) => {
  if (body.val_id && ["VALID", "VALIDATED"].includes(String(body.status))) await confirmPayment(params.id, String(body.val_id)).catch(() => null);
  return { ok: true };
});
add("POST", "public/pay/:id/fail", async ({ params }) => { await markPayment(params.id, "FAILED"); return resultPage("Payment hoy nai", "Abar chesta korte payment link e abar click korun.", false); });
add("POST", "public/pay/:id/cancel", async ({ params }) => { await markPayment(params.id, "CANCELLED"); return resultPage("Payment bondho kora hoyeche", "Pore payment link theke abar korte parben.", false); });

// ================= AI CALLING =================
auth("POST", "leads/:id/ai-call", async ({ cid, params, user }) => startAiCall(cid, params.id, user.name));
add("POST", "webhooks/call/:key", async ({ req, params }) => {
  const raw = await req.text();
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (!payload?.message?.type) {
    // nijer agent: signature lagbe (key = company publicKey)
    const sig = req.headers.get("x-hx-signature") || "";
    const expected = createHmac("sha256", params.key).update(raw).digest("hex");
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Bad signature", { status: 401 });
  }
  await handleCallResult(params.key, payload).catch((e) => console.error("[call webhook]", e.message));
  return json({ ok: true });
});

// ================= INFLUENCER =================
auth("GET", "influencers", async ({ cid }) => influencerStats(cid));
auth("POST", "influencers/lookup", async ({ cid, body }) => igLookup(cid, need(body.handle, "Instagram username din")));
auth("POST", "influencers", async ({ cid, body }) => {
  let stats: any = {};
  let followers = Number(body.followers) || 0, engagement = Number(body.engagement) || 0;
  if (body.platform === "INSTAGRAM" && body.handle && !followers) {
    try { stats = await igLookup(cid, body.handle); followers = stats.followers; engagement = stats.engagement; } catch {}
  }
  return prisma.influencer.create({
    data: {
      companyId: cid, name: need(body.name || body.handle, "Nam din").slice(0, 100), platform: body.platform || "INSTAGRAM",
      handle: String(body.handle || "").replace(/^@/, "").slice(0, 100), followers, engagement, niche: String(body.niche || "").slice(0, 100),
      contact: String(body.contact || "").slice(0, 200), fee: Number(body.fee) || 0, code: influencerCode(), stats: JSON.stringify(stats),
    },
  });
});
auth("PATCH", "influencers/:id", async ({ cid, params, body }) => {
  await prisma.influencer.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const data: Record<string, unknown> = {};
  for (const f of ["name", "niche", "contact", "notes", "status", "handle"]) if (typeof body[f] === "string") data[f] = body[f].slice(0, 2000);
  for (const f of ["fee", "followers", "engagement"]) if (body[f] !== undefined && body[f] !== "") data[f] = Number(body[f]) || 0;
  if (typeof data.followers === "number") data.followers = Math.round(data.followers as number);
  return prisma.influencer.update({ where: { id: params.id }, data });
});
auth("POST", "influencers/:id/refresh", async ({ cid, params }) => {
  const i = await prisma.influencer.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const s = await igLookup(cid, i.handle);
  return prisma.influencer.update({ where: { id: i.id }, data: { followers: s.followers, engagement: s.engagement, stats: JSON.stringify(s) } });
});
auth("POST", "influencers/:id/pitch", async ({ cid, params, body }) => influencerPitch(cid, params.id, body.budget || ""));
auth("DELETE", "influencers/:id", async ({ cid, params }) => { await prisma.influencer.deleteMany({ where: { id: params.id, companyId: cid } }); return { ok: true }; });

// ================= COMPETITORS =================
auth("GET", "competitors", async ({ cid }) => {
  const list = await prisma.competitor.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" } });
  return list.map((x) => ({ ...x, adLibrary: adLibraryUrl(x.name) }));
});
auth("POST", "competitors", async ({ cid, body }) => {
  const comp = await prisma.competitor.create({
    data: {
      companyId: cid, name: need(body.name, "Protijogir nam din").slice(0, 120), igHandle: String(body.igHandle || "").replace(/^@/, "").slice(0, 100),
      fbPage: String(body.fbPage || "").slice(0, 300), website: String(body.website || "").slice(0, 300),
    },
  });
  if (comp.igHandle) await refreshCompetitor(cid, comp.id).catch(() => {});
  return comp;
});
auth("PATCH", "competitors/:id", async ({ cid, params, body }) => {
  await prisma.competitor.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const data: Record<string, unknown> = {};
  for (const f of ["name", "igHandle", "fbPage", "website", "adsNotes"]) if (typeof body[f] === "string") data[f] = body[f].slice(0, 20000);
  return prisma.competitor.update({ where: { id: params.id }, data });
});
auth("POST", "competitors/:id/refresh", async ({ cid, params }) => refreshCompetitor(cid, params.id));
auth("POST", "competitors/:id/analyze", async ({ cid, params }) => analyzeCompetitor(cid, params.id));
auth("DELETE", "competitors/:id", async ({ cid, params }) => { await prisma.competitor.deleteMany({ where: { id: params.id, companyId: cid } }); return { ok: true }; });


// ================= UGC VIDEO FACTORY =================
const UGC_LAYOUTS = ["SEQUENCE", "STACK", "SINGLE", "COMMAND"];
const ugcData = (body: any) => {
  const d: Record<string, unknown> = {};
  for (const f of ["name", "product", "audience"]) if (typeof body[f] === "string") d[f] = body[f].slice(0, 500);
  if (["English", "Banglish"].includes(body.language)) d.language = body.language;
  if (UGC_LAYOUTS.includes(body.layout)) d.layout = body.layout;
  if (body.count !== undefined) d.count = Math.max(1, Math.min(200, Math.round(Number(body.count) || 10)));
  if (body.hookSec !== undefined) d.hookSec = Math.max(1, Math.min(10, Number(body.hookSec) || 3.5));
  if (body.demoSec !== undefined) d.demoSec = Math.max(2, Math.min(180, Number(body.demoSec) || 10));
  if (["BOTH", "HOOK", "CTA", "NONE"].includes(body.textMode)) d.textMode = body.textMode;
  if (["TOP", "MIDDLE", "BOTTOM"].includes(body.textPos)) d.textPos = body.textPos;
  if (typeof body.useFull === "boolean") d.useFull = body.useFull;
  if (["UGC", "SIMPLE"].includes(body.style)) d.style = body.style;
  if (typeof body.command === "string") d.command = body.command.slice(0, 2000);
  const files = (x: unknown) => (Array.isArray(x) ? x.map(String).filter((n) => /^[\w.-]+$/.test(n)).slice(0, 50) : undefined);
  if (files(body.reactions)) d.reactions = JSON.stringify(files(body.reactions));
  if (files(body.demos)) d.demos = JSON.stringify(files(body.demos));
  if (typeof body.music === "string" && (body.music === "" || /^[\w.-]+$/.test(body.music))) d.music = body.music;
  if (Array.isArray(body.hooks)) {
    d.hooks = JSON.stringify(body.hooks.map((h: any) => ({
      hook: String(h.hook || "").trim().slice(0, 70), cta: String(h.cta || "").trim().slice(0, 40),
      caption: String(h.caption || "").slice(0, 600), angle: String(h.angle || "").slice(0, 30),
    })).filter((h: any) => h.hook).slice(0, 40));
  }
  return d;
};
auth("GET", "ugc/check", async () => ({ ffmpeg: await ffmpegOk() }));
auth("GET", "ugc", async ({ cid }) => prisma.ugcBatch.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 50 }));
auth("POST", "ugc", async ({ cid, body }) =>
  prisma.ugcBatch.create({ data: { companyId: cid, name: need(body.name, "Batch er nam din").slice(0, 120), ...ugcData({ ...body, name: undefined }) } as any })
);
auth("GET", "ugc/:id", async ({ cid, params }) => {
  const batch = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const videos = await prisma.ugcVideo.findMany({ where: { batchId: batch.id }, orderBy: { idx: "asc" } });
  return { batch: { ...batch, running: isRunning(batch.id) }, videos };
});
auth("PATCH", "ugc/:id", async ({ cid, params, body }) => {
  await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  return prisma.ugcBatch.update({ where: { id: params.id }, data: ugcData(body) });
});
auth("POST", "ugc/:id/hooks", async ({ cid, params, body }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const hooks = await writeHooks(cid, { product: b.product, audience: b.audience, language: b.language, n: Number(body.n) || 20 });
  return prisma.ugcBatch.update({ where: { id: b.id }, data: { hooks: JSON.stringify(hooks) } });
});
auth("POST", "ugc/:id/render", async ({ cid, params, body }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (!(await ffmpegOk())) throw new HttpError(400, "FFmpeg pawa jay nai - terminal e 'npm install' chalan, tarpor server restart");
  const r = await queueVideos(b.id, Math.max(1, Math.min(200, Number(body.upto) || b.count)));
  await log(cid, "UGC", `"${b.name}": ${r.queued} ta video banano shuru`);
  return r;
});
auth("POST", "ugc/:id/command", async ({ cid, params, body }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (isRunning(b.id)) throw new HttpError(400, "Ekhon video banano cholche - shesh hok ba 'Thamao' chapun");
  if (!(await ffmpegOk())) throw new HttpError(400, "FFmpeg pawa jay nai - 'npm install' chalan, tarpor server restart");
  const r = await queueCommand(b.id, need(body.command, "Ki vabe edit korbe likhun"), Number(body.count) || 1);
  await log(cid, "UGC", `"${b.name}": command diye ${r.queued} ta video banano shuru`);
  return { queued: r.queued, titles: r.plans.map((p) => p.title) };
});
auth("POST", "ugc/:id/stop", async ({ cid, params }) => {
  await prisma.ugcBatch.updateMany({ where: { id: params.id, companyId: cid, status: "RENDERING" }, data: { status: "DRAFT" } });
  return { ok: true };
});
auth("POST", "ugc/:id/to-posts", async ({ cid, params, body, user }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  const platform = PLATFORMS.includes(body.platform) ? body.platform : "FACEBOOK";
  if (platform === "LINKEDIN") throw new HttpError(400, "LinkedIn e video ekhono jay na - Facebook ba Instagram din");
  const acc = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform } });
  const videos = await prisma.ugcVideo.findMany({
    where: { batchId: b.id, status: "DONE", postId: "", ...(Array.isArray(body.ids) && body.ids.length ? { id: { in: body.ids.map(String) } } : {}) },
    orderBy: { idx: "asc" },
  });
  const every = Math.max(1, Math.min(72, Number(body.everyHours) || 0));
  let t = body.start ? new Date(body.start).getTime() : 0;
  let n = 0;
  for (const v of videos) {
    const post = await prisma.post.create({
      data: {
        companyId: cid, accountId: acc?.id, platform, type: "REEL", videoFile: v.outFile,
        caption: v.caption || v.hook, topic: v.hook.slice(0, 80),
        scheduledAt: t ? new Date(t) : null, status: t && canPublish(user, user.company) ? "APPROVED" : "DRAFT",
      },
    });
    await prisma.ugcVideo.update({ where: { id: v.id }, data: { postId: post.id } });
    if (t && body.everyHours) t += every * 3600_000;
    n++;
  }
  await log(cid, "UGC", `${n} ta UGC video post e gese (${platform}${t ? ", schedule" : ", draft"})`);
  return { created: n };
});
auth("DELETE", "ugc/video/:vid", async ({ cid, params }) => ({ deleted: await removeOutputs({ id: params.vid, companyId: cid }) }));
auth("POST", "ugc/:id/clear", async ({ cid, params }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  if (isRunning(b.id)) throw new HttpError(400, "Age 'Thamao' chapun, tarpor muchun");
  const deleted = await removeOutputs({ batchId: b.id, companyId: cid });
  await prisma.ugcBatch.update({ where: { id: b.id }, data: { status: "DRAFT", done: 0, failed: 0, lastError: "" } });
  return { deleted };
});
auth("DELETE", "ugc/:id", async ({ cid, params }) => {
  const b = await prisma.ugcBatch.findFirstOrThrow({ where: { id: params.id, companyId: cid } });
  await prisma.ugcBatch.update({ where: { id: b.id }, data: { status: "DRAFT" } });
  await removeOutputs({ batchId: b.id, companyId: cid });
  await prisma.ugcBatch.delete({ where: { id: b.id } });
  return { ok: true };
});

// ================= AI VIDEO MAKER (content likhle puro video) =================
const mediaName = (x: unknown) => typeof x === "string" && /^[\w.-]+$/.test(x) && !x.includes("..");
const aiVideoData = (body: any) => {
  const d: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) d.name = body.name.trim().slice(0, 120);
  if (typeof body.content === "string") d.content = body.content.trim().slice(0, 5000);
  if (["CREATIVE", "UGC", "PHOTO"].includes(body.mode)) d.mode = body.mode;
  if (["Bangla", "Banglish", "English"].includes(body.language)) d.language = body.language;
  if (body.seconds !== undefined) d.seconds = Math.max(8, Math.min(60, Math.round(Number(body.seconds) || 20)));
  if (typeof body.aspect === "string" && body.aspect in AI_VIDEO_SIZES) d.aspect = body.aspect;
  if (["FEMALE", "MALE", "NONE"].includes(body.voice)) d.voice = body.voice;
  if (["PHOTO", "AI"].includes(body.motion)) d.motion = body.motion;
  if (["STORK", "STORK_PRO", "FAST", "480", "720"].includes(body.quality)) d.quality = body.quality;
  for (const f of ["captions", "aiLabel"]) if (typeof body[f] === "boolean") d[f] = body[f];
  for (const f of ["look", "presenterDesc"]) if (typeof body[f] === "string") d[f] = body[f].slice(0, 400);
  if (body.music === "" || mediaName(body.music)) d.music = body.music;
  if (Array.isArray(body.media)) d.media = JSON.stringify(body.media.filter(mediaName).slice(0, 12));
  return d;
};
/** Nijer upload kora manusher chobi hole onumoti lagbe; AI banano presenter abar use kora jay */
async function presenterData(cid: string, body: any) {
  if (body.presenterFile === "") return { presenterFile: "" };
  if (!mediaName(body.presenterFile)) return {};
  const known = await prisma.aiVideo.findFirst({ where: { companyId: cid, presenterFile: body.presenterFile } });
  if (!known && body.presenterOk !== true) throw new HttpError(400, "Chobir manush ti 18+ ar tar onumoti ache - eta tik din");
  return { presenterFile: body.presenterFile as string };
}
/** Photo video: length = audio er length, voice shobshomoy ache */
async function photoData(body: any, old?: { audioFile: string }) {
  const d: Record<string, unknown> = { voice: "FEMALE" };
  delete body.seconds;
  if (!mediaName(body.audioFile) || body.audioFile === old?.audioFile) return d;
  const p = await probe(path.join(uploadDir(), body.audioFile));
  if (!p.audio || !p.dur) throw new HttpError(400, "Audio file ta pora jacche na - mp3/m4a/wav din");
  if (p.dur > PHOTO_MAX_SEC) throw new HttpError(400, `Audio max ${PHOTO_MAX_SEC} second - eta ${Math.round(p.dur)} second`);
  return { ...d, audioFile: body.audioFile, seconds: Math.ceil(p.dur) };
}
const ownAiVideo = (id: string, cid: string) => prisma.aiVideo.findFirstOrThrow({ where: { id, companyId: cid } });
const idleAiVideo = async (id: string, cid: string) => {
  const v = await ownAiVideo(id, cid);
  if (v.status === "RENDERING" || aiVideoBusy(v.id)) throw new HttpError(400, "Video banano cholche - shesh hok ba 'Thamao' chepe ektu opekkha korun");
  return v;
};
const aiVideoOut = (v: Awaited<ReturnType<typeof ownAiVideo>>, user: User) => {
  const { assets, ...rest } = v;
  void assets; // bhitorer jinish, page e lage na
  return { ...rest, estimate: estimate(v), missing: missing(v, user.company) };
};
auth("GET", "aivideo", async ({ cid, user }) => (await prisma.aiVideo.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 50 })).map((v) => aiVideoOut(v, user)));
auth("GET", "aivideo/:id", async ({ cid, params, user }) => aiVideoOut(await ownAiVideo(params.id, cid), user));
auth("POST", "aivideo", async ({ cid, body, user }) => {
  const photo = body.mode === "PHOTO";
  if (photo) { need(body.presenterFile, "Chobi upload korun"); need(body.audioFile, "Audio upload korun"); }
  const content = photo ? String(body.content || "").trim().slice(0, 5000) : need(body.content, "Content likhun");
  const data = { ...aiVideoData(body), ...(await presenterData(cid, body)), ...(photo ? await photoData(body) : {}) };
  const v = await prisma.aiVideo.create({ data: { name: content.replace(/\s+/g, " ").slice(0, 60) || "Photo video", ...data, content, companyId: cid } as any });
  return aiVideoOut(v, user);
});
auth("PATCH", "aivideo/:id", async ({ cid, params, body, user }) => {
  const v = await idleAiVideo(params.id, cid);
  const mode = v.mode; // dhoron pore bodlano jay na
  const data: Record<string, unknown> = { ...aiVideoData({ ...body, mode }), ...(await presenterData(cid, body)), ...(mode === "PHOTO" ? await photoData(body, v) : {}) };
  if (mode !== "PHOTO" && data.content !== undefined) need(data.content, "Content likhun");
  if (mode === "PHOTO" && ["audioFile", "language"].some((k) => data[k] !== undefined && data[k] !== (v as any)[k])) data.script = "";
  else if (body.script) data.script = JSON.stringify(cleanScript(body.script, mode, JSON.parse(String(data.media || v.media)).length));
  // content/dhoron/bhasha/length bodlale purono script ar mile na
  else if (mode !== "PHOTO" && ["content", "mode", "language", "seconds"].some((k) => data[k] !== undefined && data[k] !== (v as any)[k])) data.script = "";
  return aiVideoOut(await prisma.aiVideo.update({ where: { id: v.id }, data }), user);
});
auth("POST", "aivideo/:id/script", async ({ cid, params, user }) => {
  const v = await idleAiVideo(params.id, cid);
  const company = await prisma.company.findUniqueOrThrow({ where: { id: cid } });
  const script = await writeScript(v, company);
  return aiVideoOut(await prisma.aiVideo.update({ where: { id: v.id }, data: { script: JSON.stringify(script), error: "", ...(script.title ? { name: script.title } : {}) } }), user);
});
auth("POST", "aivideo/:id/presenter", async ({ cid, params, user }) => {
  const v = await idleAiVideo(params.id, cid);
  return aiVideoOut(await prisma.aiVideo.update({ where: { id: v.id }, data: { presenterFile: await makePresenter(v) } }), user);
});
auth("POST", "aivideo/:id/render", async ({ cid, params, user }) => {
  const v = await idleAiVideo(params.id, cid);
  if (!(await ffmpegOk())) throw new HttpError(400, "FFmpeg pawa jay nai - 'npm install' chalan, tarpor server restart");
  const m = missing(v, user.company);
  if (m) throw new HttpError(400, m);
  const r = await prisma.aiVideo.update({ where: { id: v.id }, data: { status: "RENDERING", step: "Line e ache...", progress: 1, error: "" } });
  startAiVideo(v.id);
  return aiVideoOut(r, user);
});
auth("POST", "aivideo/:id/stop", async ({ cid, params }) => {
  await prisma.aiVideo.updateMany({ where: { id: params.id, companyId: cid, status: "RENDERING" }, data: { status: "DRAFT", step: "" } });
  return { ok: true };
});
auth("POST", "aivideo/:id/to-post", async ({ cid, params, body, user }) => {
  const v = await ownAiVideo(params.id, cid);
  if (v.status !== "DONE" || !v.outFile) throw new HttpError(400, "Age video banan");
  const platform = body.platform === "INSTAGRAM" ? "INSTAGRAM" : "FACEBOOK";
  const t = body.at ? new Date(body.at) : null;
  if (t && isNaN(t.getTime())) throw new HttpError(400, "Shomoy thik na");
  const acc = await prisma.socialAccount.findFirst({ where: { companyId: cid, platform } });
  const caption = (JSON.parse(v.script || "{}").caption || v.name) + (v.aiLabel ? "\n\n(Video ti AI diye toiri) #AIgenerated" : "");
  const post = await prisma.post.create({
    data: { companyId: cid, accountId: acc?.id, platform, type: "REEL", videoFile: v.outFile, caption, topic: v.name.slice(0, 80), scheduledAt: t, status: t && canPublish(user, user.company) ? "APPROVED" : "DRAFT" },
  });
  await prisma.aiVideo.update({ where: { id: v.id }, data: { postId: post.id } });
  await log(cid, "AI Video", `"${v.name}" post e gese (${platform}${t ? ", schedule" : ", draft"})`);
  return { ok: true };
});
auth("DELETE", "aivideo/:id", async ({ cid, params }) => {
  await prisma.aiVideo.updateMany({ where: { id: params.id, companyId: cid, status: "RENDERING" }, data: { status: "DRAFT" } });
  await removeAiVideo(await ownAiVideo(params.id, cid));
  return { ok: true };
});

// ================= META WEBHOOK =================
add("GET", "webhooks/meta", async ({ url }) => {
  const ok = url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === process.env.META_VERIFY_TOKEN;
  if (!ok || !process.env.META_VERIFY_TOKEN) return new Response("Forbidden", { status: 403 });
  return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
});

add("POST", "webhooks/meta", async ({ req }) => {
  const raw = await req.text();
  const secret = process.env.META_APP_SECRET;
  if (secret) {
    const sig = req.headers.get("x-hub-signature-256") || "";
    const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response("Bad signature", { status: 401 });
  }
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  // Meta 20 second er moddhe 200 chay - kaj background e
  processMetaWebhook(payload).catch((e) => console.error("[webhook]", e));
  return new Response("EVENT_RECEIVED", { status: 200 });
});

async function processMetaWebhook(payload: any) {
  if (payload.object === "whatsapp_business_account") {
    for (const entry of payload.entry || []) {
      for (const ch of entry.changes || []) {
        const companies = await prisma.company.findMany({ where: { waPhoneId: String(ch.value?.metadata?.phone_number_id || "-") } });
        for (const m of ch.value?.messages || []) {
          if (!isStopMessage(m.text?.body || "")) continue;
          for (const c of companies) await suppress(c.id, String(m.from), "WHATSAPP");
        }
      }
    }
    return;
  }
  const platform = payload.object === "instagram" ? "INSTAGRAM" : payload.object === "page" ? "FACEBOOK" : null;
  if (!platform) return;
  for (const entry of payload.entry || []) {
    const accs = await prisma.socialAccount.findMany({ where: { platform, externalId: String(entry.id) } });
    for (const acc of accs) {
      for (const ev of entry.messaging || []) await handleWebhookMessaging(acc, ev).catch((e) => console.error("[webhook msg]", e.message));
      for (const ch of entry.changes || []) {
        if (ch.field === "leadgen" && ch.value?.leadgen_id) {
          await fetchAndIngestLead(acc, String(ch.value.leadgen_id)).catch((e) => log(acc.companyId, "Leads", `Webhook lead ana jay nai: ${e.message}`));
        }
      }
    }
  }
}

// ================= MEDIA (public: Instagram er jonno) =================
add("GET", "media/:file", async ({ params, req, url }) => {
  let buf: Buffer;
  try { buf = await readMedia(params.file); } catch { throw new HttpError(404, "File nai"); }
  const headers: Record<string, string> = {
    "Content-Type": mediaMime(params.file), "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes",
  };
  if (url.searchParams.get("download")) headers["Content-Disposition"] = `attachment; filename="${params.file}"`;
  // video seek/play er jonno Range (Safari/iPhone e lage)
  const range = req.headers.get("range");
  const m = range?.match(/bytes=(\d*)-(\d*)/);
  if (m && (m[1] || m[2])) {
    const size = buf.length;
    let start = m[1] ? parseInt(m[1], 10) : size - parseInt(m[2], 10);
    let end = m[1] && m[2] ? parseInt(m[2], 10) : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(buf.subarray(start, end + 1)), {
      status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(new Uint8Array(buf), { headers: { ...headers, "Content-Length": String(buf.length) } });
});

// ================= ROUTER =================
function match(pattern: string, parts: string[]) {
  const pp = pattern.split("/");
  if (pp.length !== parts.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pp.length; i++) {
    if (pp[i].startsWith(":")) params[pp[i].slice(1)] = decodeURIComponent(parts[i]);
    else if (pp[i] !== parts[i]) return null;
  }
  return params;
}

async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  // static pattern age match korbe (jemon accounts/meta-import > accounts/:id)
  const candidates = routes
    .filter((r) => r.method === req.method)
    .sort((a, b) => (a.pattern.includes(":") ? 1 : 0) - (b.pattern.includes(":") ? 1 : 0));
  for (const r of candidates) {
    const params = match(r.pattern, path);
    if (!params) continue;
    try {
      let body: any = {};
      const ct = req.headers.get("content-type") || "";
      const raw = r.pattern.startsWith("webhooks/");
      if (!raw && req.method !== "GET" && ct.includes("application/json")) body = await req.json().catch(() => ({}));
      // website form (text/plain ba urlencoded) o nibe
      if (!raw && r.pattern.startsWith("public/") && !ct.includes("application/json")) {
        const t = await req.text();
        try { body = JSON.parse(t); } catch { body = Object.fromEntries(new URLSearchParams(t)); }
      }
      const out = await r.handler({ req, params, body, url });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e: any) {
      const status = e instanceof HttpError ? e.status : e?.code === "P2025" ? 404 : 500;
      if (status === 500) console.error(`[api] ${req.method} /${path.join("/")}`, e);
      return json({ error: e?.message || "Server error" }, status);
    }
  }
  return json({ error: "Not found" }, 404);
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}
