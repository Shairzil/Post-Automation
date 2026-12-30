// Meta Ads: campaign (Leads/Messages/Traffic/Awareness), location/budget/schedule/placement/language/audience,
// lead form, image/video/carousel ad, performance sync, auto pause/scale
import { createAlert, releaseHold, reserveBudget, undoHold } from "./control";
import { isUncertainError } from "./rules";
import { createHash } from "crypto";
import type { Company, SocialAccount } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { TEST_ID, fileBlob, graph, graphMultipart } from "./social";
import { log } from "./agents";

export const OBJECTIVES = ["LEADS", "MESSAGES", "TRAFFIC", "AWARENESS"] as const;
export type Objective = (typeof OBJECTIVES)[number];

const act = (id: string) => `act_${id.replace(/^act_/, "")}`;

// ================= Ads copywriter (AI) =================
export type AdVariant = { primaryText: string; headline: string; description: string };
export type AdDraft = {
  variants: AdVariant[];
  cards: { headline: string; description: string; imageIdea: string }[];
  interests: string[];
  imagePrompt: string;
  form: { headline: string; questions: { label: string; options: string[] }[] };
};

export async function writeAdCopy(c: Company, i: { objective: string; goal: string; offer: string; audience: string }) {
  const lang = c.language === "English" ? "English" : c.language === "Banglish" ? "Banglish (Bangla in English letters)" : "Bangla";
  return chatJSON<AdDraft>(
    `Tumi Bangladesh market er senior Meta Ads specialist ar direct-response copywriter.
3 ta alada angle er ad variant lekho (A/B test): 1) pain/problem, 2) benefit/result, 3) social proof/urgency.
Primary text 40-90 word, prothom line e hook. Headline max 40 char. Description max 30 char. Language: ${lang}.`,
    `Company: ${c.name} (${c.industry})
Offer: ${i.offer || c.offer}
Goal: ${i.goal}
Audience: ${i.audience || c.audience}
Objective: ${i.objective} (LEADS=instant form e info nibe, MESSAGES=inbox e message korbe, TRAFFIC=website e jabe, AWARENESS=reach)
FAQ: ${c.faq.slice(0, 800)}

JSON: {"variants":[{"primaryText":"","headline":"","description":""}],
"interests":["Meta Ads e search kora jay emon 4-8 ta English interest nam, jemon IELTS, Study abroad"],
"imagePrompt":"ad image er English prompt, text chara",
"cards":[{"headline":"carousel card headline (max 40 char)","description":"max 30 char","imageIdea":"English image idea"}],
"form":{"headline":"lead form er upore lekha","questions":[{"label":"qualifying question","options":["option1","option2"]}]}}
form.questions 2-4 ta (nam/phone/email chara - oigula auto thakbe). options khali hole free text.
cards: carousel er jonno 3-5 ta card, protita alada benefit/step.`,
    0.8
  );
}

// ================= helpers =================
async function uploadAdImage(acc: SocialAccount, imageFile: string) {
  const form = new FormData();
  form.set("filename", await fileBlob(imageFile), imageFile);
  const d = await graphMultipart(`${act(acc.adAccountId)}/adimages`, acc.accessToken, form);
  const first = Object.values(d.images || {})[0] as { hash?: string } | undefined;
  if (!first?.hash) throw new Error("Ad image upload hoy nai");
  return first.hash;
}

async function uploadAdVideo(acc: SocialAccount, videoFile: string) {
  const form = new FormData();
  form.set("source", await fileBlob(videoFile), videoFile);
  const d = await graphMultipart(`${act(acc.adAccountId)}/advideos`, acc.accessToken, form, `https://graph-video.facebook.com/${process.env.META_GRAPH_VERSION || "v23.0"}`);
  const id = d.id as string;
  // Meta video process korte somoy ney - ready hoa porjonto opekkha (max ~3 min)
  for (let i = 0; i < 36; i++) {
    const st = await graph(id, acc.accessToken, "GET", { fields: "status" }).catch(() => null);
    const vs = st?.status?.video_status;
    if (vs === "ready") return id;
    if (vs === "error") throw new Error("Meta video process korte parlo na");
    await new Promise((r) => setTimeout(r, 5000));
  }
  return id; // ekhono processing - tobuo chesta
}

async function search(acc: SocialAccount, type: string, q: string, extra: Record<string, unknown> = {}) {
  const d = await graph("search", acc.accessToken, "GET", { type, q, limit: 1, ...extra }).catch(() => ({ data: [] }));
  return d.data?.[0];
}

async function resolveInterests(acc: SocialAccount, names: string[]) {
  const out: { id: string; name: string }[] = [];
  for (const n of names.filter(Boolean).slice(0, 10)) {
    const hit = await search(acc, "adinterest", n);
    if (hit && !out.find((x) => x.id === hit.id)) out.push({ id: hit.id, name: hit.name });
  }
  return out;
}

async function resolveLocales(acc: SocialAccount, names: string[]) {
  const keys: number[] = [];
  for (const n of names.filter(Boolean).slice(0, 5)) {
    const hit = await search(acc, "adlocale", n);
    if (hit?.key !== undefined && !keys.includes(hit.key)) keys.push(hit.key);
  }
  return keys;
}

/** Shohor / elaka / division khoje (UI te dekhanor jonno) */
export async function searchLocations(companyId: string, q: string) {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: "FACEBOOK" } });
  if (!acc) throw new Error("Facebook page connect korun");
  const d = await graph("search", acc.accessToken, "GET", {
    type: "adgeolocation", q, limit: 10,
    location_types: JSON.stringify(["city", "region", "neighborhood", "subcity", "zip", "country"]),
  });
  return (d.data || []).map((x: any) => ({
    key: String(x.key), name: x.name, type: x.type, region: x.region || "", country: x.country_code || "",
    supportsRadius: x.type === "city",
  }));
}

// ================= Audience (retargeting / list / lookalike) =================
export async function listAudiences(companyId: string) {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: "FACEBOOK", adAccountId: { not: "" } } });
  if (!acc) return [];
  const d = await graph(`${act(acc.adAccountId)}/customaudiences`, acc.accessToken, "GET", {
    fields: "id,name,subtype,approximate_count_lower_bound,approximate_count_upper_bound,operation_status", limit: 100,
  });
  return (d.data || []).map((a: any) => ({
    id: a.id, name: a.name, subtype: a.subtype,
    size: a.approximate_count_lower_bound > 0 ? `${a.approximate_count_lower_bound}-${a.approximate_count_upper_bound}` : "choto/processing",
    status: a.operation_status?.description || "",
  }));
}

export type AudienceInput = {
  type: "PAGE_ENGAGED" | "PAGE_MESSAGED" | "IG_ENGAGED" | "IG_MESSAGED" | "LEAD_FORM" | "LEADS_LIST" | "LOOKALIKE";
  name: string;
  days: number;
  sourceAudienceId?: string;
  ratio?: number; // lookalike 1-10 (%)
  country?: string;
};

function normPhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("01")) d = "88" + d; // BD 01XXXXXXXXX -> 8801XXXXXXXXX
  if (d.length === 10 && d.startsWith("1")) d = "880" + d;
  return d.length >= 10 ? d : "";
}
const sha = (v: string) => createHash("sha256").update(v).digest("hex");

export async function createAudience(companyId: string, i: AudienceInput) {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: "FACEBOOK", adAccountId: { not: "" } } });
  if (!acc) throw new Error("Ad account wala Facebook page nai");
  const a = act(acc.adAccountId);
  const retention = Math.min(365, Math.max(1, i.days || 30)) * 86400;
  const name = i.name || `HX ${i.type} ${i.days}d`;

  const rule = (sourceId: string, type: string, event: string) =>
    JSON.stringify({
      inclusions: {
        operator: "or",
        rules: [{ event_sources: [{ id: sourceId, type }], retention_seconds: retention, filter: { operator: "and", filters: [{ field: "event", operator: "eq", value: event }] } }],
      },
    });

  let d: any;
  if (i.type === "PAGE_ENGAGED" || i.type === "PAGE_MESSAGED") {
    d = await graph(`${a}/customaudiences`, acc.accessToken, "POST", {
      name, prefill: 1, rule: rule(acc.externalId, "page", i.type === "PAGE_ENGAGED" ? "page_engaged" : "page_messaged"),
    });
  } else if (i.type === "IG_ENGAGED" || i.type === "IG_MESSAGED") {
    const ig = await prisma.socialAccount.findFirst({ where: { companyId, platform: "INSTAGRAM" } });
    if (!ig) throw new Error("Instagram account connect kora nai");
    d = await graph(`${a}/customaudiences`, acc.accessToken, "POST", {
      name, prefill: 1, rule: rule(ig.externalId, "ig_business", i.type === "IG_ENGAGED" ? "ig_business_profile_all" : "ig_user_messaged_business"),
    });
  } else if (i.type === "LEAD_FORM") {
    d = await graph(`${a}/customaudiences`, acc.accessToken, "POST", {
      name, prefill: 1, rule: rule(acc.externalId, "lead", "lead_generation_submitted"),
    });
  } else if (i.type === "LEADS_LIST") {
    // app er lead der phone/email (SHA-256 hash kore pathano hoy - Meta raw data dekhe na)
    d = await graph(`${a}/customaudiences`, acc.accessToken, "POST", {
      name, subtype: "CUSTOM", customer_file_source: "USER_PROVIDED_ONLY", description: "Haeli-X app leads",
    });
    const leads = await prisma.lead.findMany({ where: { companyId }, select: { contact: true } });
    const rows: string[][] = [];
    for (const l of leads) {
      const parts = l.contact.split("/").map((x) => x.trim());
      const email = parts.find((x) => x.includes("@"))?.toLowerCase() || "";
      const phone = normPhone(parts.find((x) => !x.includes("@")) || "");
      if (email || phone) rows.push([phone ? sha(phone) : "", email ? sha(email) : ""]);
    }
    if (!rows.length) throw new Error("Lead e phone/email nai");
    for (let k = 0; k < rows.length; k += 5000) {
      await graph(`${d.id}/users`, acc.accessToken, "POST", { payload: { schema: ["PHONE", "EMAIL"], data: rows.slice(k, k + 5000) } });
    }
  } else if (i.type === "LOOKALIKE") {
    if (!i.sourceAudienceId) throw new Error("Lookalike er jonno source audience select korun");
    const ratio = Math.min(10, Math.max(1, i.ratio || 1)) / 100;
    d = await graph(`${a}/customaudiences`, acc.accessToken, "POST", {
      name: i.name || `HX Lookalike ${Math.round(ratio * 100)}%`, subtype: "LOOKALIKE", origin_audience_id: i.sourceAudienceId,
      lookalike_spec: JSON.stringify({ type: "similarity", ratio, country: (i.country || "BD").toUpperCase() }),
    });
  } else throw new Error("Bhul audience type");

  await log(companyId, "Ads", `Audience toiri: ${name}`);
  return { id: d.id as string };
}

// ================= Lead form =================
export type FormOptions = {
  headline: string;
  questions: { label: string; options: string[] }[];
  higherIntent?: boolean; // submit er age review - lead er quality valo
  extraFields?: string[]; // CITY, DOB, JOB_TITLE, COMPANY_NAME, GENDER
  thankYouButton?: "WEBSITE" | "CALL" | "MESSENGER" | "NONE";
  phoneNumber?: string; // CALL button er jonno (+8801...)
};

const EXTRA_FIELDS = ["CITY", "DOB", "JOB_TITLE", "COMPANY_NAME", "GENDER", "STATE"];

export async function createLeadForm(acc: SocialAccount, c: Company, name: string, f: FormOptions) {
  if (!c.privacyPolicyUrl) throw new Error("Lead form er jonno Settings e Privacy Policy URL din");
  const questions: Record<string, unknown>[] = [{ type: "FULL_NAME" }, { type: "PHONE" }, { type: "EMAIL" }];
  for (const x of f.extraFields || []) if (EXTRA_FIELDS.includes(x)) questions.push({ type: x });
  (f.questions || []).slice(0, 6).forEach((q, i) => {
    if (!q.label?.trim()) return;
    const custom: Record<string, unknown> = { type: "CUSTOM", key: `q${i + 1}`, label: q.label.slice(0, 80) };
    const opts = (q.options || []).filter(Boolean).slice(0, 10);
    if (opts.length) custom.options = opts.map((o, j) => ({ key: `q${i + 1}_o${j + 1}`, value: o.slice(0, 50) }));
    questions.push(custom);
  });

  const btn = f.thankYouButton || (c.website ? "WEBSITE" : "NONE");
  let thankYou: Record<string, unknown> = { title: "Dhonnobad!", body: "Amader team khub shighroi apnar sathe jogajog korbe.", button_type: "NONE" };
  if (btn === "WEBSITE" && c.website) thankYou = { ...thankYou, button_type: "VIEW_WEBSITE", button_text: "Website dekhun", website_url: c.website };
  if (btn === "CALL") {
    const ph = (f.phoneNumber || "").replace(/[^\d+]/g, "");
    if (!ph) throw new Error("Call button er jonno phone number din");
    thankYou = { ...thankYou, button_type: "CALL_BUSINESS", button_text: "Ekhoni call korun", business_phone_number: ph.startsWith("+") ? ph : `+${normPhone(ph)}` };
  }
  if (btn === "MESSENGER") thankYou = { ...thankYou, button_type: "MESSAGE_BUSINESS", button_text: "Messenger e kotha bolun" };

  const d = await graph(`${acc.externalId}/leadgen_forms`, acc.accessToken, "POST", {
    name: `${name} - form ${new Date().toISOString().slice(0, 16)}`,
    locale: "en_US",
    questions,
    privacy_policy: { url: c.privacyPolicyUrl, link_text: "Privacy Policy" },
    context_card: { title: (f.headline || c.name).slice(0, 60), style: "PARAGRAPH_STYLE", content: [(c.offer || c.name).slice(0, 200)] },
    thank_you_page: thankYou,
    is_optimized_for_quality: !!f.higherIntent,
    ...(c.website ? { follow_up_action_url: c.website } : {}),
  });
  return d.id as string;
}

// ================= Campaign banano =================
export type LocationPick = { key?: string; name: string; type: string; radiusKm?: number; lat?: number; lng?: number };

export type CreateAdInput = {
  objective: Objective;
  name: string;
  // ---- taka & somoy ----
  budgetType: "DAILY" | "LIFETIME";
  budget: number;
  startAt?: string; // ISO
  days: number;
  scheduleHours?: { from: number; to: number; days: number[] } | null; // shudhu LIFETIME
  // ---- manush ----
  countries: string[];
  locations: LocationPick[];
  ageMin: number;
  ageMax: number;
  gender: "ALL" | "MALE" | "FEMALE";
  languages: string[];
  interests: string[];
  includeAudiences: string[];
  excludeAudiences: string[];
  // ---- kothay dekhabe ----
  placements: string[]; // khali = Automatic
  // ---- creative ----
  format: "IMAGE" | "VIDEO" | "CAROUSEL";
  imageFile: string;
  videoFile?: string;
  cards?: { imageFile: string; headline: string; description: string }[];
  useInstagram?: boolean;
  variants: AdVariant[];
  form?: FormOptions;
};

const OBJ: Record<Objective, { objective: string; goal: string; destination?: string; cta: string }> = {
  LEADS: { objective: "OUTCOME_LEADS", goal: "LEAD_GENERATION", destination: "ON_AD", cta: "SIGN_UP" },
  MESSAGES: { objective: "OUTCOME_ENGAGEMENT", goal: "CONVERSATIONS", destination: "MESSENGER", cta: "MESSAGE_PAGE" },
  TRAFFIC: { objective: "OUTCOME_TRAFFIC", goal: "LINK_CLICKS", destination: "WEBSITE", cta: "LEARN_MORE" },
  AWARENESS: { objective: "OUTCOME_AWARENESS", goal: "REACH", cta: "LEARN_MORE" },
};

// UI er placement nam -> Meta er position
const PLACEMENT_MAP: Record<string, [string, string]> = {
  FB_FEED: ["facebook", "feed"],
  FB_STORY: ["facebook", "story"],
  FB_REELS: ["facebook", "facebook_reels"],
  FB_VIDEO: ["facebook", "video_feeds"],
  FB_MARKETPLACE: ["facebook", "marketplace"],
  IG_FEED: ["instagram", "stream"],
  IG_STORY: ["instagram", "story"],
  IG_REELS: ["instagram", "reels"],
  IG_EXPLORE: ["instagram", "explore"],
  MESSENGER_STORY: ["messenger", "story"],
};

function buildPlacements(list: string[]) {
  const pos: Record<string, string[]> = {};
  for (const p of list) {
    const m = PLACEMENT_MAP[p];
    if (!m) continue;
    (pos[m[0]] ||= []).push(m[1]);
  }
  const platforms = Object.keys(pos);
  if (!platforms.length) return {}; // Automatic (Advantage+ placements)
  const out: Record<string, unknown> = { publisher_platforms: platforms };
  if (pos.facebook) out.facebook_positions = pos.facebook;
  if (pos.instagram) out.instagram_positions = pos.instagram;
  if (pos.messenger) out.messenger_positions = pos.messenger;
  return out;
}

function buildGeo(i: CreateAdInput) {
  const geo: Record<string, unknown> = {};
  const cities: unknown[] = [], regions: unknown[] = [], zips: unknown[] = [], neighborhoods: unknown[] = [], custom: unknown[] = [], countries: string[] = [];
  for (const l of i.locations || []) {
    if (l.type === "pin" && l.lat !== undefined && l.lng !== undefined) {
      custom.push({ latitude: l.lat, longitude: l.lng, radius: Math.min(80, Math.max(1, l.radiusKm || 5)), distance_unit: "kilometer", name: l.name });
    } else if (l.type === "city" && l.key) {
      cities.push(l.radiusKm ? { key: l.key, radius: Math.min(80, Math.max(10, l.radiusKm)), distance_unit: "kilometer" } : { key: l.key });
    } else if (l.type === "region" && l.key) regions.push({ key: l.key });
    else if (l.type === "zip" && l.key) zips.push({ key: l.key });
    else if ((l.type === "neighborhood" || l.type === "subcity") && l.key) neighborhoods.push({ key: l.key });
    else if (l.type === "country" && l.key) countries.push(l.key);
  }
  if (cities.length) geo.cities = cities;
  if (regions.length) geo.regions = regions;
  if (zips.length) geo.zips = zips;
  if (neighborhoods.length) geo.neighborhoods = neighborhoods;
  if (custom.length) geo.custom_locations = custom;
  const anyLocal = cities.length || regions.length || zips.length || neighborhoods.length || custom.length;
  if (countries.length || !anyLocal) geo.countries = countries.length ? countries : i.countries.length ? i.countries : ["BD"];
  geo.location_types = ["home", "recent"];
  return geo;
}

export async function createAdCampaign(companyId: string, accountId: string, i: CreateAdInput) {
  const acc = await prisma.socialAccount.findFirstOrThrow({ where: { id: accountId, companyId, platform: "FACEBOOK" } });
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (acc.externalId === TEST_ID) throw new Error("Test page e ad hoy na - asol page connect korun");
  if (!acc.adAccountId) throw new Error("Ei page e Ad Account ID dewa nai (Social Accounts tab)");
  if (!i.variants.length) throw new Error("Kompokkhe ekta ad copy lagbe");
  if (i.format === "IMAGE" && !i.imageFile) throw new Error("Ad image din");
  if (i.format === "VIDEO" && (!i.videoFile || !i.imageFile)) throw new Error("Video ad e video + cover image duitai lagbe");
  if (i.format === "CAROUSEL" && (i.cards || []).filter((x) => x.imageFile).length < 2) throw new Error("Carousel e kompokkhe 2 ta card (image) lagbe");
  if ((i.objective === "TRAFFIC" || i.objective === "AWARENESS") && !c.website) throw new Error("Settings e website din");
  if (i.scheduleHours && i.budgetType !== "LIFETIME") throw new Error("Nirdishto somoy e ad chalate Lifetime budget lagbe");
  const o = OBJ[i.objective];

  let igUserId = "";
  if (i.useInstagram) {
    const ig = await prisma.socialAccount.findFirst({ where: { companyId, platform: "INSTAGRAM", pageId: acc.externalId } });
    if (!ig) throw new Error("Ei page er sathe linked Instagram account app e nai (Meta import korun)");
    igUserId = ig.externalId;
  }

  const ad = await prisma.ad.create({
    data: {
      companyId, name: i.name, objective: i.objective, dailyBudget: Math.round(i.budget), days: i.days,
      details: JSON.stringify({ ...i, form: undefined }),
    },
  });

  try {
    let formId = "";
    if (i.objective === "LEADS") formId = await createLeadForm(acc, c, i.name, i.form || { headline: c.name, questions: [] });

    // ---- media upload ----
    const imageHash = i.imageFile ? await uploadAdImage(acc, i.imageFile) : "";
    const videoId = i.format === "VIDEO" && i.videoFile ? await uploadAdVideo(acc, i.videoFile) : "";
    const cardHashes: string[] = [];
    if (i.format === "CAROUSEL") for (const card of (i.cards || []).filter((x) => x.imageFile).slice(0, 10)) cardHashes.push(await uploadAdImage(acc, card.imageFile));

    // ---- targeting ----
    const interests = await resolveInterests(acc, i.interests);
    const locales = await resolveLocales(acc, i.languages);
    const targeting: Record<string, unknown> = {
      geo_locations: buildGeo(i),
      age_min: i.ageMin,
      age_max: i.ageMax,
      targeting_automation: { advantage_audience: 0 },
      ...buildPlacements(i.placements),
    };
    if (i.gender === "MALE") targeting.genders = [1];
    if (i.gender === "FEMALE") targeting.genders = [2];
    if (interests.length) targeting.flexible_spec = [{ interests }];
    if (locales.length) targeting.locales = locales;
    if (i.includeAudiences.length) targeting.custom_audiences = i.includeAudiences.map((id) => ({ id }));
    if (i.excludeAudiences.length) targeting.excluded_custom_audiences = i.excludeAudiences.map((id) => ({ id }));

    // ---- campaign ----
    const campaign = await graph(`${act(acc.adAccountId)}/campaigns`, acc.accessToken, "POST", {
      name: `HX ${i.objective} - ${i.name}`.slice(0, 100),
      objective: o.objective,
      status: "PAUSED",
      special_ad_categories: [],
      is_adset_budget_sharing_enabled: false,
    });

    // ---- ad set: taka + somoy ----
    const start = i.startAt && new Date(i.startAt).getTime() > Date.now() ? new Date(i.startAt) : new Date(Date.now() + 15 * 60_000);
    const end = new Date(start.getTime() + Math.max(1, i.days) * 86400_000);
    const money = Math.round(i.budget * 100);
    const adsetParams: Record<string, unknown> = {
      name: `${i.name} - adset`.slice(0, 100),
      campaign_id: campaign.id,
      billing_event: "IMPRESSIONS",
      optimization_goal: o.goal,
      bid_strategy: "LOWEST_COST_WITHOUT_CAP",
      ...(o.destination ? { destination_type: o.destination } : {}),
      ...(i.objective === "LEADS" || i.objective === "MESSAGES" ? { promoted_object: { page_id: acc.externalId } } : {}),
      targeting,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      status: "PAUSED",
    };
    if (i.budgetType === "LIFETIME") adsetParams.lifetime_budget = money;
    else adsetParams.daily_budget = money;
    if (i.scheduleHours) {
      const { from, to, days } = i.scheduleHours;
      if (!(to > from)) throw new Error("Shesh somoy shuru somoyer pore hote hobe");
      adsetParams.pacing_type = ["day_parting"];
      adsetParams.adset_schedule = [{ start_minute: from * 60, end_minute: to * 60, days: days.length ? days : [0, 1, 2, 3, 4, 5, 6] }];
    }
    const adset = await graph(`${act(acc.adAccountId)}/adsets`, acc.accessToken, "POST", adsetParams);

    // ---- ads (A/B variant) ----
    const adIds: string[] = [];
    for (const [n, v] of i.variants.slice(0, 5).entries()) {
      const cta: Record<string, unknown> = { type: o.cta };
      let link = c.website || "https://facebook.com";
      if (i.objective === "LEADS") { cta.value = { lead_gen_form_id: formId }; link = "http://fb.me/"; }
      if (i.objective === "MESSAGES") { cta.value = { app_destination: "MESSENGER" }; link = "https://fb.com/messenger_doc/"; }
      if (i.objective === "TRAFFIC" || i.objective === "AWARENESS") cta.value = { link: c.website };

      const spec: Record<string, unknown> = { page_id: acc.externalId };
      if (igUserId) spec.instagram_user_id = igUserId;
      if (i.format === "VIDEO") {
        spec.video_data = {
          video_id: videoId, image_hash: imageHash, message: v.primaryText, title: v.headline, link_description: v.description,
          call_to_action: { ...cta, value: { ...(cta.value as object || {}), ...(i.objective === "TRAFFIC" || i.objective === "AWARENESS" ? { link: c.website } : { link }) } },
        };
      } else if (i.format === "CAROUSEL") {
        spec.link_data = {
          message: v.primaryText, link,
          child_attachments: (i.cards || []).filter((x) => x.imageFile).slice(0, 10).map((card, k) => ({
            link, image_hash: cardHashes[k], name: card.headline || v.headline, description: card.description || v.description, call_to_action: cta,
          })),
          multi_share_optimized: true,
          call_to_action: cta,
        };
      } else {
        spec.link_data = { image_hash: imageHash, message: v.primaryText, name: v.headline, description: v.description, link, call_to_action: cta };
      }

      const creative = await graph(`${act(acc.adAccountId)}/adcreatives`, acc.accessToken, "POST", { name: `${i.name} - v${n + 1}`, object_story_spec: spec });
      const a = await graph(`${act(acc.adAccountId)}/ads`, acc.accessToken, "POST", {
        name: `${i.name} - v${n + 1}`, adset_id: adset.id, creative: { creative_id: creative.id }, status: "PAUSED",
      });
      adIds.push(a.id);
    }

    await prisma.ad.update({
      where: { id: ad.id },
      data: { leadFormId: formId, externalCampaignId: campaign.id, externalAdSetId: adset.id, externalAdId: adIds.join(","), status: "PAUSED" },
    });
    await log(companyId, "Ads", `${i.objective} ${i.format} campaign "${i.name}" ready (PAUSED, ${adIds.length} variant). Ads Manager e check kore ON korun.`);
    return { campaignId: campaign.id, ads: adIds.length };
  } catch (e: any) {
    await prisma.ad.update({ where: { id: ad.id }, data: { status: "FAILED", error: e.message } });
    await log(companyId, "Ads", `Campaign fail: ${e.message}`);
    throw e;
  }
}

// ================= Performance =================
const LEAD_ACTIONS = ["lead", "onsite_conversion.lead_grouped", "leadgen_grouped", "offsite_conversion.fb_pixel_lead"];
const MSG_ACTIONS = ["onsite_conversion.messaging_conversation_started_7d"];

function actionCount(actions: { action_type: string; value: string }[] | undefined, types: string[]) {
  let best = 0;
  for (const a of actions || []) if (types.includes(a.action_type)) best = Math.max(best, Number(a.value) || 0);
  return best;
}

/** Last 7 diner shob ad er khoroch, lead, CPL Meta theke ane */
export async function syncAdStats(companyId: string) {
  const accounts = await prisma.socialAccount.findMany({ where: { companyId, platform: "FACEBOOK", adAccountId: { not: "" } } });
  const seen = new Set<string>();
  let count = 0;
  for (const acc of accounts) {
    const a = act(acc.adAccountId);
    if (seen.has(a)) continue;
    seen.add(a);
    const ads = await graph(`${a}/ads`, acc.accessToken, "GET", { fields: "id,name,effective_status,adset_id", limit: 200 });
    const status = new Map<string, { status: string; adset: string; name: string }>();
    for (const x of ads.data || []) status.set(x.id, { status: x.effective_status, adset: x.adset_id, name: x.name });

    const ins = await graph(`${a}/insights`, acc.accessToken, "GET", {
      level: "ad",
      date_preset: "last_7d",
      fields: "ad_id,ad_name,campaign_name,adset_id,spend,impressions,clicks,ctr,actions",
      limit: 200,
    });
    for (const r of ins.data || []) {
      const leads = actionCount(r.actions, LEAD_ACTIONS);
      const messages = actionCount(r.actions, MSG_ACTIONS);
      const spend = Number(r.spend) || 0;
      const results = leads || messages;
      const data = {
        adName: r.ad_name || "", campaignName: r.campaign_name || "", adSetId: r.adset_id || status.get(r.ad_id)?.adset || "",
        status: status.get(r.ad_id)?.status || "", spend, impressions: Number(r.impressions) || 0, clicks: Number(r.clicks) || 0,
        leads, messages, ctr: Number(r.ctr) || 0, cpl: results ? spend / results : 0,
      };
      await prisma.adStat.upsert({
        where: { companyId_externalAdId: { companyId, externalAdId: r.ad_id } },
        create: { companyId, externalAdId: r.ad_id, ...data },
        update: data,
      });
      status.delete(r.ad_id);
      count++;
    }
    // last 30 din (CAC/lav hisaber jonno)
    const ins30 = await graph(`${a}/insights`, acc.accessToken, "GET", {
      level: "ad", date_preset: "last_30d", fields: "ad_id,spend,actions", limit: 200,
    }).catch(() => ({ data: [] }));
    for (const r of ins30.data || []) {
      await prisma.adStat.updateMany({
        where: { companyId, externalAdId: r.ad_id },
        data: { spend30: Number(r.spend) || 0, leads30: actionCount(r.actions, LEAD_ACTIONS) || actionCount(r.actions, MSG_ACTIONS) },
      });
    }
    // din-bhittik mot khoroch (mashik lav-loss)
    const daily = await graph(`${a}/insights`, acc.accessToken, "GET", {
      level: "account", date_preset: "last_90d", time_increment: 1, fields: "spend,clicks,actions", limit: 100,
    }).catch(() => ({ data: [] }));
    for (const d of daily.data || []) {
      const data = {
        spend: Number(d.spend) || 0, clicks: Number(d.clicks) || 0,
        leads: actionCount(d.actions, LEAD_ACTIONS), messages: actionCount(d.actions, MSG_ACTIONS),
      };
      await prisma.adDaily.upsert({
        where: { companyId_date_platform: { companyId, date: d.date_start, platform: "META" } },
        create: { companyId, date: d.date_start, ...data },
        update: data,
      });
    }
    // data nai emon ad (notun/paused) o list e thakuk
    for (const [id, s] of status) {
      await prisma.adStat.upsert({
        where: { companyId_externalAdId: { companyId, externalAdId: id } },
        create: { companyId, externalAdId: id, adName: s.name, adSetId: s.adset, status: s.status },
        update: { status: s.status, adName: s.name },
      });
    }
  }
  return count;
}

async function tokenForAd(companyId: string) {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: "FACEBOOK", adAccountId: { not: "" } } });
  if (!acc) throw new Error("Ad account wala Facebook page nai");
  return acc.accessToken;
}

/** Ad set er daily budget (account currency). Jana na gele 0. */
async function adSetDaily(token: string, adSetId: string) {
  const as = await graph(adSetId, token, "GET", { fields: "daily_budget,end_time" }).catch(() => null);
  return { daily: Number(as?.daily_budget || 0) / 100, endsOn: String(as?.end_time || "").slice(0, 10) };
}

export async function setAdStatus(companyId: string, externalAdId: string, status: "ACTIVE" | "PAUSED", by = "") {
  const token = await tokenForAd(companyId);
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const stat = await prisma.adStat.findFirst({ where: { companyId, externalAdId } });
  let hold = { id: "", previous: "" };
  if (status === "ACTIVE" && c.adSpendCap > 0) {
    if (!stat?.adSetId) throw new Error("Budget limit chalu ache - age Performance sync korun");
    const b = await adSetDaily(token, stat.adSetId);
    if (!b.daily) throw new Error("Ei ad er daily budget jana jacche na (campaign/lifetime budget) - limit chalu thakle app theke ON kora jay na");
    const r = await reserveBudget(companyId, stat.adSetId, b.daily, b.endsOn, by);
    if (r.why) {
      await createAlert(companyId, `budget:${stat.adSetId}:${new Date().toISOString().slice(0, 10)}`, "Budget limit: ad ON hoy nai", r.why);
      throw new Error(r.why);
    }
    hold = r;
  }
  try {
    await graph(externalAdId, token, "POST", { status });
  } catch (e: any) {
    // uttor harale ad chalu hote pare, tai hold rekhe dei
    if (!isUncertainError(e.message)) await undoHold(hold);
    throw e;
  }
  await prisma.adStat.updateMany({ where: { companyId, externalAdId }, data: { status, lastAction: `${status} (manual) ${new Date().toISOString().slice(0, 10)}` } });
  if (status === "PAUSED" && stat?.adSetId) {
    const others = await prisma.adStat.count({ where: { companyId, adSetId: stat.adSetId, status: "ACTIVE" } });
    if (!others) await releaseHold(companyId, stat.adSetId);
  }
  await log(companyId, "Ads", `Ad ${externalAdId} -> ${status}`);
}

/** Ad set er daily budget bodlano - mash er limit er moddhe thakle tobei */
async function raiseBudget(companyId: string, token: string, adSetId: string, next: number, by: string) {
  const b = await adSetDaily(token, adSetId);
  const r = await reserveBudget(companyId, adSetId, next / 100, b.endsOn, by);
  if (r.why) {
    await createAlert(companyId, `budget:${adSetId}:${new Date().toISOString().slice(0, 10)}`, "Budget limit: scale hoy nai", r.why);
    return r.why;
  }
  try {
    await graph(adSetId, token, "POST", { daily_budget: next });
  } catch (e: any) {
    if (!isUncertainError(e.message)) await undoHold(r);
    throw e;
  }
  return "";
}

/** Ekta ad er ad set er daily budget 20% barano (Max daily budget er moddhe). Manual "Scale" button. */
export async function scaleAd(companyId: string, externalAdId: string, pct = 20) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const s = await prisma.adStat.findFirst({ where: { companyId, externalAdId } });
  if (!s?.adSetId) throw new Error("Ad set pawa jay nai - age Performance sync korun");
  const token = await tokenForAd(companyId);
  const as = await graph(s.adSetId, token, "GET", { fields: "daily_budget" });
  const cur = Number(as?.daily_budget || 0);
  if (!cur) throw new Error("Ei ad set e daily budget nai (campaign budget ba lifetime budget) - Ads Manager e barate hobe");
  const cap = Math.round(c.maxDailyBudget * 100);
  const next = Math.min(Math.round(cur * (1 + Math.min(pct, 30) / 100)), cap || Infinity);
  if (next <= cur) throw new Error(`Already Max daily budget (${c.maxDailyBudget}) e ache - Ads Manager e limit barate parben`);
  const why = await raiseBudget(companyId, token, s.adSetId, next, "manual");
  if (why) throw new Error(why);
  const today = new Date().toISOString().slice(0, 10);
  await prisma.adStat.update({ where: { id: s.id }, data: { lastAction: `SCALED (manual) ${today}` } });
  await log(companyId, "Ads", `Scale: ${s.adName} budget ${(cur / 100).toFixed(0)} -> ${(next / 100).toFixed(0)}`);
  return { from: cur / 100, to: next / 100 };
}

/** Ads autopilot: kharap ad pause, valo ad er ad set budget 20% barano (limit er moddhe) */
export async function optimizeAds(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.adsAutopilot) return [];
  const token = await tokenForAd(companyId);
  const today = new Date().toISOString().slice(0, 10);
  const actions: string[] = [];
  const stats = await prisma.adStat.findMany({ where: { companyId, status: "ACTIVE", platform: "META" } });
  const scaledAdsets = new Set<string>();

  for (const s of stats) {
    if (s.lastAction.endsWith(today)) continue; // din e ekbar
    if (s.spend < c.minSpendToJudge) continue;
    const results = s.leads || s.messages;
    const bad = results === 0 || (c.maxCpl > 0 && s.cpl > c.maxCpl);
    if (bad) {
      try {
        await graph(s.externalAdId, token, "POST", { status: "PAUSED" });
      } catch (e: any) {
        // pause na hole "PAUSED" dekhano jabe na - ad ekhono taka katte pare
        await createAlert(companyId, `pause:${s.externalAdId}:${today}`, "Kharap ad pause kora jay nai", `${s.adName}: ${e.message}. Ads Manager e nije check korun.`);
        continue;
      }
      if (s.adSetId && !(await prisma.adStat.count({ where: { companyId, adSetId: s.adSetId, status: "ACTIVE", id: { not: s.id } } }))) await releaseHold(companyId, s.adSetId);
      await prisma.adStat.update({ where: { id: s.id }, data: { status: "PAUSED", lastAction: `AUTO PAUSED ${today}` } });
      actions.push(`Pause: ${s.adName} (khoroch ${s.spend.toFixed(0)}, result ${results}, CPL ${s.cpl.toFixed(0)})`);
      continue;
    }
    if (c.targetCpl > 0 && results >= 3 && s.cpl <= c.targetCpl && s.adSetId && !scaledAdsets.has(s.adSetId)) {
      const as = await graph(s.adSetId, token, "GET", { fields: "daily_budget" }).catch(() => null);
      const cur = Number(as?.daily_budget || 0);
      if (!cur) continue; // campaign-level budget hole skip
      const cap = Math.round(c.maxDailyBudget * 100);
      const next = Math.min(Math.round(cur * 1.2), cap);
      if (next > cur) {
        if (await raiseBudget(companyId, token, s.adSetId, next, "autopilot")) continue;
        scaledAdsets.add(s.adSetId);
        await prisma.adStat.update({ where: { id: s.id }, data: { lastAction: `AUTO SCALED ${today}` } });
        actions.push(`Scale: ${s.adName} budget ${(cur / 100).toFixed(0)} -> ${(next / 100).toFixed(0)} (CPL ${s.cpl.toFixed(0)})`);
      }
    }
  }
  for (const a of actions) await log(companyId, "Ads Optimizer", a);
  return actions;
}
