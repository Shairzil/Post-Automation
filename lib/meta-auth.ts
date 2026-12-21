// "Login with Facebook": client ek click e page connect kore. Token nije long-lived hoy.
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { graph, listMetaPages } from "./social";
import { log } from "./agents";

const V = () => process.env.META_GRAPH_VERSION || "v23.0";
const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const redirectUri = () => `${appUrl()}/api/meta/callback`;

export const META_SCOPES = [
  "pages_show_list", "pages_read_engagement", "pages_manage_posts", "pages_manage_engagement",
  "pages_read_user_content", "pages_messaging", "pages_manage_metadata", "leads_retrieval",
  "instagram_basic", "instagram_content_publish", "instagram_manage_comments", "instagram_manage_messages",
  "ads_management", "ads_read", "business_management",
];

export function metaLoginEnabled() {
  return !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

function secret() {
  return process.env.META_APP_SECRET || "hx";
}

// state = companyId.expiry.nonce.signature (CSRF theke rokkha)
export function makeState(companyId: string) {
  const body = `${companyId}.${Date.now() + 15 * 60_000}.${randomBytes(8).toString("hex")}`;
  return `${body}.${createHmac("sha256", secret()).update(body).digest("hex").slice(0, 32)}`;
}

export function readState(state: string): string | null {
  const parts = state.split(".");
  if (parts.length !== 4) return null;
  const body = parts.slice(0, 3).join(".");
  const sig = createHmac("sha256", secret()).update(body).digest("hex").slice(0, 32);
  const a = Buffer.from(sig), b = Buffer.from(parts[3]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return parts[0];
}

export function loginUrl(companyId: string) {
  if (!metaLoginEnabled()) throw new Error(".env e META_APP_ID ar META_APP_SECRET din");
  const u = new URL(`https://www.facebook.com/${V()}/dialog/oauth`);
  u.searchParams.set("client_id", process.env.META_APP_ID!);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("state", makeState(companyId));
  u.searchParams.set("response_type", "code");
  // "Facebook Login for Business" config thakle oita, na hole scope
  if (process.env.META_LOGIN_CONFIG_ID) u.searchParams.set("config_id", process.env.META_LOGIN_CONFIG_ID);
  else u.searchParams.set("scope", META_SCOPES.join(","));
  return u.toString();
}

async function tokenCall(params: Record<string, string>) {
  const u = new URL(`https://graph.facebook.com/${V()}/oauth/access_token`);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = await fetch(u);
  const d = await res.json().catch(() => ({}));
  if (!res.ok || d.error) throw new Error(`Meta: ${d?.error?.message || res.statusText}`);
  return d.access_token as string;
}

/** Login er "code" ke user token e bodlay */
export async function exchangeCode(code: string) {
  return tokenCall({
    client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!, redirect_uri: redirectUri(), code,
  });
}

/** Short token (1-2 ghonta) -> long-lived (60 din). Er theke pawa page token er meyad nai. */
export async function toLongLived(userToken: string) {
  if (!metaLoginEnabled()) return userToken; // App ID/secret na thakle jemon ache
  try {
    return await tokenCall({
      grant_type: "fb_exchange_token", client_id: process.env.META_APP_ID!, client_secret: process.env.META_APP_SECRET!,
      fb_exchange_token: userToken,
    });
  } catch {
    return userToken; // already long-lived ba onno app er token
  }
}

/** User token diye shob page + linked Instagram import/update kore */
export async function importPages(companyId: string, rawUserToken: string, adAccountId = "") {
  const userToken = await toLongLived(rawUserToken);
  const pages = await listMetaPages(userToken);

  // ad account: ekta thakle nije bosiye dey
  let autoAd = adAccountId.replace(/^act_/, "");
  if (!autoAd) {
    const ads = await graph("me/adaccounts", userToken, "GET", { fields: "account_id,name", limit: 25 }).catch(() => ({ data: [] }));
    if ((ads.data || []).length === 1) autoAd = String(ads.data[0].account_id);
  }

  let added = 0, updated = 0;
  const upsert = async (platform: string, externalId: string, name: string, token: string, pageId: string, ad = "") => {
    const ex = await prisma.socialAccount.findFirst({ where: { companyId, platform, externalId } });
    if (ex) {
      await prisma.socialAccount.update({
        where: { id: ex.id },
        data: { accessToken: token, name, pageId, ...(ad && !ex.adAccountId ? { adAccountId: ad } : {}) },
      });
      updated++;
    } else {
      await prisma.socialAccount.create({ data: { companyId, platform, externalId, name, accessToken: token, pageId, adAccountId: ad } });
      added++;
    }
  };
  for (const p of pages) {
    await upsert("FACEBOOK", p.id, p.name, p.access_token, p.id, autoAd);
    const ig = p.instagram_business_account;
    if (ig) await upsert("INSTAGRAM", ig.id, ig.username, p.access_token, p.id);
  }
  await log(companyId, "System", `Facebook connect: ${pages.length} ta page, ${added} notun, ${updated} update`);
  return { pages: pages.length, added, updated, names: pages.map((p) => p.name) };
}

/** Meta er Data Deletion callback er signed_request theke user id ber kore */
export function parseSignedRequest(signed: string): { user_id?: string } | null {
  const [sig, payload] = signed.split(".");
  if (!sig || !payload) return null;
  const expected = createHmac("sha256", secret()).update(payload).digest("base64url");
  if (expected !== sig) return null;
  try {
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}
