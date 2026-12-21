// Facebook / Instagram / LinkedIn API kaj
import type { Post, SocialAccount } from "@prisma/client";
import { mediaMime, publicMediaUrl, readMedia } from "./ai";

const V = () => process.env.META_GRAPH_VERSION || "v23.0";
const GRAPH = () => `https://graph.facebook.com/${V()}`;
const LI_VERSION = () => process.env.LINKEDIN_VERSION || "202511";

// ---------------- Meta helper ----------------
export async function graph(
  pathPart: string,
  token: string,
  method: "GET" | "POST" = "GET",
  params: Record<string, unknown> = {},
  base = GRAPH()
) {
  const url = new URL(`${base}/${pathPart.replace(/^\//, "")}`);
  let body: BodyInit | undefined;
  if (method === "GET") {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    url.searchParams.set("access_token", token);
  } else {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      form.set(k, typeof v === "object" ? JSON.stringify(v) : String(v));
    }
    form.set("access_token", token);
    body = form;
  }
  const res = await fetch(url, { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    throw new Error(`Meta: ${data?.error?.error_user_msg || data?.error?.message || res.statusText}`);
  }
  return data;
}

export async function graphMultipart(pathPart: string, token: string, form: FormData, base = GRAPH()) {
  form.set("access_token", token);
  const res = await fetch(`${base}/${pathPart}`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`Meta: ${data?.error?.message || res.statusText}`);
  return data;
}

export async function fileBlob(name: string) {
  const buf = await readMedia(name);
  return new Blob([new Uint8Array(buf)], { type: mediaMime(name) });
}

function needsPublicUrl() {
  const u = process.env.APP_URL || "";
  if (!u.startsWith("https://") || u.includes("localhost")) {
    throw new Error("Instagram e media post korte APP_URL ekta public https address hote hobe (VPS e deploy korun).");
  }
}

function fullCaption(post: Post) {
  const tags = post.hashtags.trim();
  return tags ? `${post.caption}\n\n${tags}` : post.caption;
}

// ---------------- Account import / check ----------------
/** Meta user token diye page + connected Instagram account list ane */
export async function listMetaPages(userToken: string) {
  const data = await graph("me/accounts", userToken, "GET", {
    fields: "id,name,access_token,instagram_business_account{id,username}",
    limit: 100,
  });
  return (data.data || []) as Array<{
    id: string; name: string; access_token: string;
    instagram_business_account?: { id: string; username: string };
  }>;
}

export async function checkAccount(acc: { platform: string; externalId: string; accessToken: string }) {
  if (acc.platform === "FACEBOOK") return (await graph(acc.externalId, acc.accessToken, "GET", { fields: "name" })).name;
  if (acc.platform === "INSTAGRAM") return (await graph(acc.externalId, acc.accessToken, "GET", { fields: "username" })).username;
  return acc.externalId;
}

// ---------------- Test page (Facebook chara test) ----------------
export const TEST_ID = "TEST";
export const isTest = (acc: { externalId: string; pageId?: string }) => acc.externalId === TEST_ID;

// ---------------- Publish ----------------
export function carouselFiles(post: Post) {
  let extra: string[] = [];
  try { extra = JSON.parse(post.mediaFiles || "[]"); } catch {}
  return [post.imageFile, ...extra].filter(Boolean).slice(0, 10);
}

export async function publishPost(post: Post, acc: SocialAccount): Promise<string> {
  if (isTest(acc)) return `test-${Date.now()}`; // app er Test Page e "post" hoy, Facebook e jay na
  if (post.type === "STORY") {
    if (acc.platform === "FACEBOOK") return facebookStory(post, acc);
    if (acc.platform === "INSTAGRAM") return instagramStory(post, acc);
    throw new Error("LinkedIn e Story nai - Facebook ba Instagram select korun");
  }
  if (post.type === "CAROUSEL") {
    if (carouselFiles(post).length < 2) throw new Error("Carousel e kompokkhe 2 ta chobi lagbe");
    if (acc.platform === "FACEBOOK") return facebookCarousel(post, acc);
    if (acc.platform === "INSTAGRAM") return instagramCarousel(post, acc);
    throw new Error("LinkedIn e carousel ekhono support kora hoy nai");
  }
  if (acc.platform === "FACEBOOK") return publishFacebook(post, acc);
  if (acc.platform === "INSTAGRAM") return publishInstagram(post, acc);
  if (acc.platform === "LINKEDIN") return publishLinkedIn(post, acc);
  throw new Error("Unknown platform " + acc.platform);
}

async function publishFacebook(post: Post, acc: SocialAccount) {
  const msg = fullCaption(post);
  if (post.videoFile) {
    const form = new FormData();
    form.set("description", msg);
    form.set("source", await fileBlob(post.videoFile), post.videoFile);
    const d = await graphMultipart(`${acc.externalId}/videos`, acc.accessToken, form, `https://graph-video.facebook.com/${V()}`);
    return d.id as string;
  }
  if (post.imageFile) {
    const form = new FormData();
    form.set("caption", msg);
    form.set("source", await fileBlob(post.imageFile), post.imageFile);
    const d = await graphMultipart(`${acc.externalId}/photos`, acc.accessToken, form);
    return (d.post_id || d.id) as string;
  }
  const d = await graph(`${acc.externalId}/feed`, acc.accessToken, "POST", { message: msg });
  return d.id as string;
}

// ---------------- Story ----------------
async function facebookStory(post: Post, acc: SocialAccount) {
  if (!post.imageFile) throw new Error("Facebook Story te chobi lagbe (video story ekhono na)");
  const form = new FormData();
  form.set("published", "false");
  form.set("source", await fileBlob(post.imageFile), post.imageFile);
  const photo = await graphMultipart(`${acc.externalId}/photos`, acc.accessToken, form);
  const d = await graph(`${acc.externalId}/photo_stories`, acc.accessToken, "POST", { photo_id: photo.id });
  return (d.post_id || d.id || photo.id) as string;
}

async function waitContainer(id: string, token: string) {
  for (let i = 0; i < 36; i++) {
    const s = await graph(id, token, "GET", { fields: "status_code" });
    if (s.status_code === "FINISHED") return;
    if (s.status_code === "ERROR") throw new Error("Instagram media process korte parlo na");
    await new Promise((r) => setTimeout(r, 5000));
  }
}

async function instagramStory(post: Post, acc: SocialAccount) {
  if (!post.imageFile && !post.videoFile) throw new Error("Story te chobi ba video lagbe");
  needsPublicUrl();
  const params: Record<string, unknown> = { media_type: "STORIES" };
  if (post.videoFile) params.video_url = publicMediaUrl(post.videoFile);
  else params.image_url = publicMediaUrl(post.imageFile);
  const c = await graph(`${acc.externalId}/media`, acc.accessToken, "POST", params);
  await waitContainer(c.id, acc.accessToken);
  const pub = await graph(`${acc.externalId}/media_publish`, acc.accessToken, "POST", { creation_id: c.id });
  return pub.id as string;
}

// ---------------- Carousel (onek chobi ek post e) ----------------
async function facebookCarousel(post: Post, acc: SocialAccount) {
  const ids: string[] = [];
  for (const f of carouselFiles(post)) {
    const form = new FormData();
    form.set("published", "false");
    form.set("source", await fileBlob(f), f);
    ids.push((await graphMultipart(`${acc.externalId}/photos`, acc.accessToken, form)).id);
  }
  const params: Record<string, unknown> = { message: fullCaption(post) };
  ids.forEach((id, i) => (params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id })));
  const d = await graph(`${acc.externalId}/feed`, acc.accessToken, "POST", params);
  return d.id as string;
}

async function instagramCarousel(post: Post, acc: SocialAccount) {
  needsPublicUrl();
  const children: string[] = [];
  for (const f of carouselFiles(post)) {
    const c = await graph(`${acc.externalId}/media`, acc.accessToken, "POST", { image_url: publicMediaUrl(f), is_carousel_item: true });
    children.push(c.id);
  }
  const parent = await graph(`${acc.externalId}/media`, acc.accessToken, "POST", {
    media_type: "CAROUSEL", children: children.join(","), caption: fullCaption(post),
  });
  await waitContainer(parent.id, acc.accessToken);
  const pub = await graph(`${acc.externalId}/media_publish`, acc.accessToken, "POST", { creation_id: parent.id });
  return pub.id as string;
}

async function publishInstagram(post: Post, acc: SocialAccount) {
  if (!post.imageFile && !post.videoFile) throw new Error("Instagram e image ba video lagbe");
  needsPublicUrl();
  const params: Record<string, unknown> = { caption: fullCaption(post) };
  if (post.videoFile) {
    params.media_type = "REELS";
    params.video_url = publicMediaUrl(post.videoFile);
    if (post.imageFile) params.cover_url = publicMediaUrl(post.imageFile);
  } else {
    params.image_url = publicMediaUrl(post.imageFile);
  }
  const container = await graph(`${acc.externalId}/media`, acc.accessToken, "POST", params);
  // video process hote somoy lage
  for (let i = 0; i < 36; i++) {
    const s = await graph(container.id, acc.accessToken, "GET", { fields: "status_code" });
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR") throw new Error("Instagram media process korte parlo na");
    await new Promise((r) => setTimeout(r, 5000));
  }
  const pub = await graph(`${acc.externalId}/media_publish`, acc.accessToken, "POST", { creation_id: container.id });
  return pub.id as string;
}

async function liFetch(url: string, token: string, init: RequestInit = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "LinkedIn-Version": LI_VERSION(),
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`LinkedIn ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res;
}

async function publishLinkedIn(post: Post, acc: SocialAccount) {
  if (post.videoFile) throw new Error("LinkedIn video ekhono support kora hoy nai — image ba text post din");
  const body: Record<string, unknown> = {
    author: acc.externalId,
    commentary: fullCaption(post).replace(/([(){}\[\]<>@|~_*#\\])/g, "\\$1"),
    visibility: "PUBLIC",
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };
  if (post.imageFile) {
    const init = await liFetch("https://api.linkedin.com/rest/images?action=initializeUpload", acc.accessToken, {
      method: "POST",
      body: JSON.stringify({ initializeUploadRequest: { owner: acc.externalId } }),
    });
    const { value } = await init.json();
    const up = await fetch(value.uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${acc.accessToken}` },
      body: new Uint8Array(await readMedia(post.imageFile)),
    });
    if (!up.ok) throw new Error("LinkedIn image upload hoy nai");
    body.content = { media: { id: value.image } };
  }
  const res = await liFetch("https://api.linkedin.com/rest/posts", acc.accessToken, {
    method: "POST",
    body: JSON.stringify(body),
  });
  return res.headers.get("x-restli-id") || "published";
}

// ---------------- Comments ----------------
export type RawComment = { externalId: string; authorName: string; message: string };

export async function fetchComments(post: Post, acc: SocialAccount): Promise<RawComment[]> {
  if (!post.externalId || isTest(acc)) return [];
  if (acc.platform === "FACEBOOK") {
    const d = await graph(`${post.externalId}/comments`, acc.accessToken, "GET", { fields: "id,message,from", limit: 50 });
    return (d.data || [])
      .filter((c: any) => c.from?.id !== acc.externalId) // nijer page er comment bad
      .map((c: any) => ({ externalId: c.id, authorName: c.from?.name || "User", message: c.message || "" }));
  }
  if (acc.platform === "INSTAGRAM") {
    const d = await graph(`${post.externalId}/comments`, acc.accessToken, "GET", { fields: "id,text,username", limit: 50 });
    return (d.data || []).map((c: any) => ({ externalId: c.id, authorName: c.username || "User", message: c.text || "" }));
  }
  return []; // LinkedIn comment er jonno Community Management API approval lage
}

export async function replyToComment(platform: string, commentId: string, message: string, acc: SocialAccount) {
  if (platform === "FACEBOOK") return graph(`${commentId}/comments`, acc.accessToken, "POST", { message });
  if (platform === "INSTAGRAM") return graph(`${commentId}/replies`, acc.accessToken, "POST", { message });
  throw new Error("Ei platform e auto reply support nai");
}

// ---------------- Metrics ----------------
export async function fetchMetrics(post: Post, acc: SocialAccount) {
  if (!post.externalId || isTest(acc)) return {};
  if (acc.platform === "FACEBOOK") {
    const d = await graph(post.externalId, acc.accessToken, "GET", {
      fields: "reactions.summary(true).limit(0),comments.summary(true).limit(0),shares",
    });
    return {
      reactions: d.reactions?.summary?.total_count ?? 0,
      comments: d.comments?.summary?.total_count ?? 0,
      shares: d.shares?.count ?? 0,
    };
  }
  if (acc.platform === "INSTAGRAM") {
    const d = await graph(post.externalId, acc.accessToken, "GET", { fields: "like_count,comments_count" });
    return { likes: d.like_count ?? 0, comments: d.comments_count ?? 0 };
  }
  return {};
}

// ---------------- Ads (Facebook post boost) ----------------
export async function boostFacebookPost(
  post: Post,
  acc: SocialAccount,
  o: { dailyBudget: number; days: number; countries: string[]; ageMin: number; ageMax: number }
) {
  if (acc.platform !== "FACEBOOK") throw new Error("Shudhu Facebook post boost kora jay");
  if (isTest(acc)) throw new Error("Test page e ad hoy na - asol page connect korun");
  if (!acc.adAccountId) throw new Error("Ei page er sathe Ad Account ID dewa nai (Accounts tab)");
  if (!post.externalId) throw new Error("Age post publish korun");
  const act = `act_${acc.adAccountId.replace(/^act_/, "")}`;
  const name = `HX Boost - ${post.topic || post.id}`.slice(0, 90);

  const campaign = await graph(`${act}/campaigns`, acc.accessToken, "POST", {
    name,
    objective: "OUTCOME_ENGAGEMENT",
    status: "PAUSED",
    special_ad_categories: [],
    is_adset_budget_sharing_enabled: false,
  });
  const start = new Date(Date.now() + 10 * 60_000);
  const end = new Date(start.getTime() + o.days * 86400_000);
  const adset = await graph(`${act}/adsets`, acc.accessToken, "POST", {
    name: name + " - adset",
    campaign_id: campaign.id,
    daily_budget: Math.round(o.dailyBudget * 100), // minor unit (poisa/cent)
    billing_event: "IMPRESSIONS",
    optimization_goal: "POST_ENGAGEMENT",
    destination_type: "ON_POST",
    bid_strategy: "LOWEST_COST_WITHOUT_CAP",
    targeting: { geo_locations: { countries: o.countries }, age_min: o.ageMin, age_max: o.ageMax },
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    status: "PAUSED",
  });
  const storyId = post.externalId.includes("_") ? post.externalId : `${acc.externalId}_${post.externalId}`;
  const creative = await graph(`${act}/adcreatives`, acc.accessToken, "POST", {
    name: name + " - creative",
    object_story_id: storyId,
  });
  const ad = await graph(`${act}/ads`, acc.accessToken, "POST", {
    name: name + " - ad",
    adset_id: adset.id,
    creative: { creative_id: creative.id },
    status: "PAUSED",
  });
  return { campaignId: campaign.id as string, adSetId: adset.id as string, adId: ad.id as string };
}

// ---------------- Messenger / Instagram DM ----------------
/** Page token diye DM pathay (Messenger ba Instagram). 24 ghontar moddhe user message dile tobei jay. */
export async function sendMessage(acc: SocialAccount, recipientId: string, text: string) {
  if (isTest(acc)) throw new Error("Test page e message hoy na");
  const d = await graph("me/messages", acc.accessToken, "POST", {
    recipient: { id: recipientId },
    message: { text: text.slice(0, 1900) },
    messaging_type: "RESPONSE",
  });
  return (d.message_id as string) || `sent-${Date.now()}`;
}

/** Comment er manush ke inbox e private reply ("Inbox e details dilam") - comment er 7 din er moddhe */
export async function sendPrivateReply(acc: SocialAccount, commentId: string, text: string) {
  return graph("me/messages", acc.accessToken, "POST", {
    recipient: { comment_id: commentId },
    message: { text: text.slice(0, 1900) },
  });
}

export type RawThread = {
  participantId: string;
  participantName: string;
  updated: string;
  messages: { id: string; text: string; fromId: string; created: string }[];
};

/** Polling: page er recent conversation (webhook chara local e o kaj kore) */
export async function fetchConversations(acc: SocialAccount): Promise<RawThread[]> {
  if (isTest(acc)) return [];
  const pageId = acc.platform === "FACEBOOK" ? acc.externalId : acc.pageId;
  if (!pageId) return [];
  const d = await graph(`${pageId}/conversations`, acc.accessToken, "GET", {
    platform: acc.platform === "FACEBOOK" ? "messenger" : "instagram",
    fields: "id,updated_time,participants,messages.limit(10){id,message,from,created_time}",
    limit: 20,
  });
  const self = acc.externalId;
  return (d.data || []).map((c: any) => {
    const other = (c.participants?.data || []).find((p: any) => p.id !== self && p.id !== pageId) || {};
    return {
      participantId: other.id || "",
      participantName: other.name || other.username || "User",
      updated: c.updated_time,
      messages: (c.messages?.data || []).map((m: any) => ({
        id: m.id, text: m.message || "", fromId: m.from?.id || "", created: m.created_time,
      })),
    };
  }).filter((t: RawThread) => t.participantId);
}

export async function messengerName(acc: SocialAccount, psid: string) {
  try {
    const d = await graph(psid, acc.accessToken, "GET", { fields: acc.platform === "INSTAGRAM" ? "name,username" : "name" });
    return d.name || d.username || "";
  } catch {
    return "";
  }
}

/** Page ke app er webhook e subscribe kore (lead, message, comment real-time) */
export async function subscribePage(acc: SocialAccount) {
  if (isTest(acc)) throw new Error("Test page e webhook lage na");
  const pageId = acc.platform === "FACEBOOK" ? acc.externalId : acc.pageId;
  return graph(`${pageId}/subscribed_apps`, acc.accessToken, "POST", {
    subscribed_fields: "leadgen,messages,messaging_postbacks,feed",
  });
}
