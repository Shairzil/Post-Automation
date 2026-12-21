// Google: Ads (Search + YouTube report) ar Business Profile (review, post)
// .env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (Google Cloud OAuth client, Web), GOOGLE_ADS_DEV_TOKEN (Google Ads API Center)
// Redirect URI: <APP_URL>/api/google/callback
import { createHmac } from "crypto";
import type { Company } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { log } from "./agents";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const GV = () => process.env.GOOGLE_ADS_API_VERSION || "v26";
const ADS = () => `https://googleads.googleapis.com/${GV()}`;
const SCOPES = ["https://www.googleapis.com/auth/adwords", "https://www.googleapis.com/auth/business.manage", "openid", "email"];

export const googleEnabled = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
const stateSecret = () => process.env.GOOGLE_CLIENT_SECRET || "x";

export function googleLoginUrl(companyId: string) {
  if (!googleEnabled()) throw new Error(".env e GOOGLE_CLIENT_ID ar GOOGLE_CLIENT_SECRET din");
  const ts = Date.now().toString(36);
  const state = `${companyId}.${ts}.${createHmac("sha256", stateSecret()).update(companyId + ts).digest("hex").slice(0, 16)}`;
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  u.searchParams.set("redirect_uri", `${appUrl()}/api/google/callback`);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  return u.toString();
}

export async function googleCallback(code: string, state: string) {
  const [companyId, ts, sig] = state.split(".");
  if (!companyId || sig !== createHmac("sha256", stateSecret()).update(companyId + ts).digest("hex").slice(0, 16)) throw new Error("Bhul state");
  if (Date.now() - parseInt(ts, 36) > 30 * 60_000) throw new Error("Login er shomoy shesh, abar chesta korun");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: `${appUrl()}/api/google/callback`, grant_type: "authorization_code",
    }),
  });
  const t = await res.json();
  if (!res.ok) throw new Error(t.error_description || t.error || "Google token hoy nai");
  let email = "";
  try { email = JSON.parse(Buffer.from(String(t.id_token).split(".")[1], "base64url").toString()).email || ""; } catch {}
  const data: Record<string, string> = { googleEmail: email };
  if (t.refresh_token) data.googleRefresh = t.refresh_token;
  await prisma.company.update({ where: { id: companyId }, data });
  await log(companyId, "Google", `Google connect hoyeche (${email})`);
}

const tokenCache = new Map<string, { token: string; exp: number }>();
async function accessToken(c: Company) {
  if (!c.googleRefresh) throw new Error("Google connect kora nai (Ads Channels → Connect Google)");
  const hit = tokenCache.get(c.id);
  if (hit && hit.exp > Date.now() + 60_000) return hit.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: c.googleRefresh, grant_type: "refresh_token",
    }),
  });
  const t = await res.json();
  if (!res.ok) throw new Error(`Google: ${t.error_description || t.error} - abar Connect korun`);
  tokenCache.set(c.id, { token: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 });
  return t.access_token as string;
}

async function gfetch(c: Company, url: string, init: RequestInit = {}, ads = false) {
  const headers: Record<string, string> = { Authorization: `Bearer ${await accessToken(c)}`, "Content-Type": "application/json" };
  if (ads) {
    if (!process.env.GOOGLE_ADS_DEV_TOKEN) throw new Error(".env e GOOGLE_ADS_DEV_TOKEN din (Google Ads → API Center)");
    headers["developer-token"] = process.env.GOOGLE_ADS_DEV_TOKEN;
    if (c.gadsLoginId) headers["login-customer-id"] = c.gadsLoginId.replace(/\D/g, "");
  }
  const res = await fetch(url, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = Array.isArray(data) ? data[0] : data;
    const det = d?.error?.details?.[0]?.errors?.[0]?.message;
    throw new Error(`Google: ${det || d?.error?.message || res.status}`);
  }
  return data;
}

const cid = (c: Company) => {
  const id = c.gadsCustomerId.replace(/\D/g, "");
  if (!id) throw new Error("Google Ads customer ID din (Ads Channels)");
  return id;
};

// ======================= GOOGLE ADS =======================
export async function listAdsAccounts(c: Company) {
  const d = await gfetch(c, `${ADS()}/customers:listAccessibleCustomers`, {}, true);
  return (d.resourceNames || []).map((r: string) => r.split("/")[1]);
}

async function gaql(c: Company, query: string) {
  const d = await gfetch(c, `${ADS()}/customers/${cid(c)}/googleAds:search`, { method: "POST", body: JSON.stringify({ query }) }, true);
  return (d.results || []) as any[];
}

/** Campaign (Search, YouTube/Video, PMax...) er khoroch -> AdStat (platform GOOGLE) + din-bhittik */
export async function syncGoogleAds(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.googleRefresh || !c.gadsCustomerId) return 0;
  const sel = "campaign.id, campaign.name, campaign.status, campaign.advertising_channel_type, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions";
  const r7 = await gaql(c, `SELECT ${sel} FROM campaign WHERE segments.date DURING LAST_7_DAYS AND campaign.status != 'REMOVED'`);
  const r30 = await gaql(c, `SELECT campaign.id, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date DURING LAST_30_DAYS`);
  const m30 = new Map(r30.map((x) => [String(x.campaign.id), x.metrics]));
  let n = 0;
  for (const x of r7) {
    const m = x.metrics || {};
    const spend = Number(m.costMicros || 0) / 1e6;
    const conv = Math.round(Number(m.conversions || 0));
    const clicks = Number(m.clicks || 0), imp = Number(m.impressions || 0);
    const ch = x.campaign.advertisingChannelType === "VIDEO" ? "YouTube" : x.campaign.advertisingChannelType === "SEARCH" ? "Google Search" : `Google ${x.campaign.advertisingChannelType}`;
    const t30 = m30.get(String(x.campaign.id)) || {};
    const data = {
      platform: "GOOGLE", adName: x.campaign.name, campaignName: ch, adSetId: "",
      status: x.campaign.status === "ENABLED" ? "ACTIVE" : x.campaign.status, spend, impressions: imp, clicks, leads: conv, messages: 0,
      ctr: imp ? (clicks / imp) * 100 : 0, cpl: conv ? spend / conv : 0,
      spend30: Number(t30.costMicros || 0) / 1e6, leads30: Math.round(Number(t30.conversions || 0)),
    };
    const externalAdId = `g:${x.campaign.id}`;
    await prisma.adStat.upsert({ where: { companyId_externalAdId: { companyId, externalAdId } }, create: { companyId, externalAdId, ...data }, update: data });
    n++;
  }
  const daily = await gaql(c, "SELECT segments.date, metrics.cost_micros, metrics.conversions, metrics.clicks FROM customer WHERE segments.date DURING LAST_30_DAYS");
  for (const d of daily) {
    const data = { spend: Number(d.metrics.costMicros || 0) / 1e6, leads: Math.round(Number(d.metrics.conversions || 0)), clicks: Number(d.metrics.clicks || 0), messages: 0 };
    await prisma.adDaily.upsert({
      where: { companyId_date_platform: { companyId, date: d.segments.date, platform: "GOOGLE" } },
      create: { companyId, date: d.segments.date, platform: "GOOGLE", ...data }, update: data,
    });
  }
  return n;
}

export async function setGoogleCampaignStatus(companyId: string, campaignId: string, status: "ACTIVE" | "PAUSED") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  await gfetch(c, `${ADS()}/customers/${cid(c)}/campaigns:mutate`, {
    method: "POST",
    body: JSON.stringify({
      operations: [{ update: { resourceName: `customers/${cid(c)}/campaigns/${campaignId}`, status: status === "ACTIVE" ? "ENABLED" : "PAUSED" }, updateMask: "status" }],
    }),
  }, true);
  await prisma.adStat.updateMany({ where: { companyId, externalAdId: `g:${campaignId}` }, data: { status, lastAction: `${status} (manual) ${new Date().toISOString().slice(0, 10)}` } });
}

export type SearchDraft = { keywords: string[]; headlines: string[]; descriptions: string[]; negatives: string[] };

export async function writeSearchAd(companyId: string, offer: string, url: string): Promise<SearchDraft> {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const r = await chatJSON<SearchDraft>(
    "Tumi Google Search Ads expert. Kena-r ichcha ache emon search (high intent) er keyword dao. Headline max 30 character, description max 90 character (English ba Banglish - Google e Bangla kom search hoy). Banano dam/guarantee na.",
    `Company: ${c.name}\nOffer: ${offer}\nFAQ: ${c.faq.slice(0, 1500)}\nLanding page: ${url}\nDesh: Bangladesh
JSON: {"keywords":["15-20 ta, jemon 'ielts coaching in dhaka'"],"headlines":["12-15 ta, protita <=30 char"],"descriptions":["4 ta, protita <=90 char"],"negatives":["5-10 ta negative keyword jemon free, job, pdf"]}`,
    0.5
  );
  const cut = (a: unknown, n: number, max: number) => (Array.isArray(a) ? a : []).map((x) => String(x).trim()).filter((x) => x && x.length <= max).slice(0, n);
  return { keywords: cut(r.keywords, 20, 80), headlines: cut(r.headlines, 15, 30), descriptions: cut(r.descriptions, 4, 90), negatives: cut(r.negatives, 10, 80) };
}

/** Search campaign: budget + campaign (PAUSED) + location/language + ad group + keyword + responsive search ad */
export async function createSearchCampaign(
  companyId: string,
  i: { name: string; dailyBudget: number; url: string; draft: SearchDraft; maxCpc?: number; geo?: string[]; languages?: string[] }
) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const id = cid(c);
  if (i.draft.headlines.length < 3 || i.draft.descriptions.length < 2) throw new Error("Kompokkhe 3 ta headline ar 2 ta description lagbe");
  if (!/^https?:\/\//.test(i.url)) throw new Error("Thik landing page URL din");
  const mut = (svc: string, operations: unknown[]) =>
    gfetch(c, `${ADS()}/customers/${id}/${svc}:mutate`, { method: "POST", body: JSON.stringify({ operations }) }, true);
  const stamp = new Date().toISOString().slice(0, 16).replace("T", " ");
  const budget = await mut("campaignBudgets", [{ create: { name: `${i.name} budget ${stamp}`, amountMicros: String(Math.round(i.dailyBudget * 1e6)), deliveryMethod: "STANDARD", explicitlyShared: false } }]);
  const camp = await mut("campaigns", [{
    create: {
      name: `${i.name} ${stamp}`, status: "PAUSED", advertisingChannelType: "SEARCH",
      campaignBudget: budget.results[0].resourceName,
      targetSpend: i.maxCpc ? { cpcBidCeilingMicros: String(Math.round(i.maxCpc * 1e6)) } : {},
      networkSettings: { targetGoogleSearch: true, targetSearchNetwork: false, targetContentNetwork: false },
      containsEuPoliticalAdvertising: "DOES_NOT_CONTAIN_EU_POLITICAL_ADVERTISING",
    },
  }]);
  const campRes = camp.results[0].resourceName as string;
  const geos = i.geo?.length ? i.geo : ["2050"]; // 2050 = Bangladesh
  const langs = i.languages?.length ? i.languages : ["1000", "1056"]; // English, Bengali
  await mut("campaignCriteria", [
    ...geos.map((g) => ({ create: { campaign: campRes, location: { geoTargetConstant: `geoTargetConstants/${g}` } } })),
    ...langs.map((l) => ({ create: { campaign: campRes, language: { languageConstant: `languageConstants/${l}` } } })),
    ...i.draft.negatives.map((k) => ({ create: { campaign: campRes, negative: true, keyword: { text: k, matchType: "BROAD" } } })),
  ]);
  const ag = await mut("adGroups", [{ create: { name: `${i.name} - ad group`, campaign: campRes, status: "ENABLED", type: "SEARCH_STANDARD" } }]);
  const agRes = ag.results[0].resourceName as string;
  await mut("adGroupCriteria", i.draft.keywords.map((k) => ({ create: { adGroup: agRes, status: "ENABLED", keyword: { text: k, matchType: "PHRASE" } } })));
  await mut("adGroupAds", [{
    create: {
      adGroup: agRes, status: "ENABLED",
      ad: {
        finalUrls: [i.url],
        responsiveSearchAd: { headlines: i.draft.headlines.map((text) => ({ text })), descriptions: i.draft.descriptions.map((text) => ({ text })) },
      },
    },
  }]);
  const campaignId = campRes.split("/").pop()!;
  await prisma.adStat.upsert({
    where: { companyId_externalAdId: { companyId, externalAdId: `g:${campaignId}` } },
    create: { companyId, externalAdId: `g:${campaignId}`, platform: "GOOGLE", adName: `${i.name} ${stamp}`, campaignName: "Google Search", status: "PAUSED" },
    update: {},
  });
  await log(companyId, "Google Ads", `Search campaign toiri (PAUSED): ${i.name}`);
  return { campaignId };
}

/** Keyword er mashik search (Keyword Planner) - Google Ads connect thakle */
export async function keywordIdeas(c: Company, seeds: string[]) {
  const d = await gfetch(c, `${ADS()}/customers/${cid(c)}:generateKeywordIdeas`, {
    method: "POST",
    body: JSON.stringify({
      keywordSeed: { keywords: seeds.slice(0, 10) },
      geoTargetConstants: ["geoTargetConstants/2050"],
      language: "languageConstants/1000",
      keywordPlanNetwork: "GOOGLE_SEARCH",
    }),
  }, true);
  return (d.results || []).slice(0, 50).map((r: any) => ({
    keyword: r.text,
    monthly: Number(r.keywordIdeaMetrics?.avgMonthlySearches || 0),
    competition: r.keywordIdeaMetrics?.competition || "",
    lowBid: Number(r.keywordIdeaMetrics?.lowTopOfPageBidMicros || 0) / 1e6,
    highBid: Number(r.keywordIdeaMetrics?.highTopOfPageBidMicros || 0) / 1e6,
  }));
}

// ======================= GOOGLE BUSINESS PROFILE =======================
export async function listLocations(c: Company) {
  const acc = await gfetch(c, "https://mybusinessaccountmanagement.googleapis.com/v1/accounts");
  const out: { name: string; title: string; address: string }[] = [];
  for (const a of acc.accounts || []) {
    const l = await gfetch(c, `https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title,storefrontAddress&pageSize=100`).catch(() => ({ locations: [] }));
    for (const x of l.locations || []) {
      out.push({ name: `${a.name}/${x.name}`, title: x.title, address: (x.storefrontAddress?.addressLines || []).join(", ") });
    }
  }
  return out;
}

const gbp = (c: Company) => {
  if (!c.gbpLocation) throw new Error("Google Business location select korun");
  return `https://mybusiness.googleapis.com/v4/${c.gbpLocation}`;
};

export async function listReviews(c: Company) {
  const d = await gfetch(c, `${gbp(c)}/reviews?pageSize=50`);
  return {
    average: d.averageRating || 0,
    total: d.totalReviewCount || 0,
    reviews: (d.reviews || []).map((r: any) => ({
      id: r.reviewId, name: r.reviewer?.displayName || "", stars: ({ ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 } as Record<string, number>)[r.starRating] || 0,
      comment: r.comment || "", time: r.createTime, reply: r.reviewReply?.comment || "",
    })),
  };
}

export async function draftReviewReply(companyId: string, review: { name: string; stars: number; comment: string }) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const r = await chatJSON<{ reply: string }>(
    "Tumi business owner er hoye Google review er uttor dao. Chhoto, shotti, dhonnobad diye. Kharap review hole khoma chao, problem shomadhaner jonno phone/inbox e jogajog korte bolo, tormo na. Personal tottho (phone/email) review e likhbe na jodi FAQ te public na thake.",
    `Company: ${c.name}\nFAQ: ${c.faq.slice(0, 1500)}\nReview (${review.stars}★) by ${review.name}: "${review.comment || "(lekha nai)"}"\nReviewer je bhashay likhse sei bhashay uttor dao.\nJSON: {"reply":"max 400 character"}`,
    0.4
  );
  return String(r.reply || "").slice(0, 900);
}

export async function replyReview(c: Company, reviewId: string, comment: string) {
  await gfetch(c, `${gbp(c)}/reviews/${reviewId}/reply`, { method: "PUT", body: JSON.stringify({ comment }) });
}

export async function postToGbp(c: Company, text: string, url = "") {
  const body: Record<string, unknown> = { languageCode: "en", summary: text.slice(0, 1500), topicType: "STANDARD" };
  if (url) body.callToAction = { actionType: "LEARN_MORE", url };
  return gfetch(c, `${gbp(c)}/localPosts`, { method: "POST", body: JSON.stringify(body) });
}
