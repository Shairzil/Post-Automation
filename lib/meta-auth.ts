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

/** Token er permission ar meyad (Facebook na janale null) */
async function tokenInfo(token: string): Promise<{ scopes: string[]; expiresAt: number } | null> {
  const app = metaLoginEnabled() ? `${process.env.META_APP_ID}|${process.env.META_APP_SECRET}` : "";
  for (const by of [token, app].filter(Boolean)) {
    const d = await graph("debug_token", by, "GET", { input_token: token }).catch(() => null);
    if (Array.isArray(d?.data?.scopes)) return { scopes: d.data.scopes, expiresAt: Number(d.data.expires_at) || 0 };
  }
  return null;
}
const NO_POST = "Token e pages_manage_posts permission nai - post hobe na. Graph API Explorer e oita add kore notun User token nin.";

/**
 * Je token-i dewa hok (User ba Page), page e post korar moto Page token ber kore ane.
 * User token diye page er nam pora jay kintu post kora jay na - tai ekhanei bodle ney ba porishkar error dey.
 */
export async function resolvePageToken(platform: string, externalId: string, rawToken: string): Promise<{ token: string; name: string; pageId: string }> {
  const raw = rawToken.trim();
  const me = await graph("me", raw, "GET", { fields: "id,name" });
  if (platform === "FACEBOOK" && String(me.id) === externalId) {
    const info = await tokenInfo(raw);
    if (info && !info.scopes.includes("pages_manage_posts")) throw new Error(NO_POST);
  }
  if (platform === "FACEBOOK" && String(me.id) === externalId) return { token: raw, name: me.name || "", pageId: externalId }; // age thekei Page token
  if (platform === "INSTAGRAM") {
    const own = await graph(String(me.id), raw, "GET", { fields: "instagram_business_account{id,username}" }).catch(() => null);
    if (own?.instagram_business_account?.id === externalId) return { token: raw, name: own.instagram_business_account.username || "", pageId: String(me.id) };
  }

  // User token: permission dekho
  const perms = await graph("me/permissions", raw).catch(() => null);
  const granted = new Set<string>((perms?.data || []).filter((x: any) => x.status === "granted").map((x: any) => x.permission));
  const needed = platform === "FACEBOOK" ? ["pages_show_list", "pages_manage_posts", "pages_read_engagement"] : ["pages_show_list", "instagram_basic", "instagram_content_publish"];
  const missing = granted.size ? needed.filter((x) => !granted.has(x)) : [];
  if (missing.length) throw new Error(`Token e ei permission nai: ${missing.join(", ")}. Graph API Explorer e add kore notun token nin.`);

  const pages = await listMetaPages(await toLongLived(raw));
  const page = pages.find((p) => (platform === "FACEBOOK" ? p.id === externalId : p.instagram_business_account?.id === externalId));
  if (page?.access_token) return { token: page.access_token, name: platform === "FACEBOOK" ? page.name : page.instagram_business_account?.username || "", pageId: page.id };
  throw new Error(pages.length
    ? `Ei ID (${externalId}) token er page list e nai. Token e ache: ${pages.map((p) => `${p.name} = ${platform === "FACEBOOK" ? p.id : p.instagram_business_account?.id || "IG nai"}`).join(", ")}`
    : "Ei token e kono page nai. Token newar shomoy page ta select kore Allow din.");
}

/** Rakha token diye ekhon post kora jabe kina */
export async function checkPostToken(acc: { platform: string; externalId: string; accessToken: string }): Promise<{ ok: boolean; message: string }> {
  try {
    const me = await graph("me", acc.accessToken, "GET", { fields: "id,name" });
    if (acc.platform === "FACEBOOK") {
      if (String(me.id) !== acc.externalId) return { ok: false, message: "Eta User token, Page token na - post hobe na. Update chapun." };
      const info = await tokenInfo(acc.accessToken);
      if (!info) return { ok: true, message: "Page token thik ache" };
      if (!info.scopes.includes("pages_manage_posts")) return { ok: false, message: NO_POST };
      const till = info.expiresAt ? ` (${new Date(info.expiresAt * 1000).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" })} porjonto cholbe)` : " (meyad shesh nai)";
      return { ok: true, message: `Post kora jabe${till}` };
    }
    await graph(acc.externalId, acc.accessToken, "GET", { fields: "username" });
    return { ok: true, message: "Token thik ache" };
  } catch (e: any) {
    const m = String(e.message);
    if (/expired|validating access token|session/i.test(m)) return { ok: false, message: "Token er meyad shesh - Update chapun." };
    return { ok: false, message: /^Meta:/.test(m) ? m : "Facebook er sathe jogajog hocche na (internet check korun)" };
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
