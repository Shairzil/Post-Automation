// Influencer marketing + Competitor research
// Instagram Business Discovery: apnar connected Instagram business account diye onno public business/creator account er
// follower, post, like dekha jay (personal account er data dey na).
import { randomBytes } from "crypto";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { graph } from "./social";

async function igAccount(companyId: string) {
  const acc = await prisma.socialAccount.findFirst({ where: { companyId, platform: "INSTAGRAM", externalId: { not: "TEST" } } });
  if (!acc) throw new Error("Instagram business account connect kora nai (Social Accounts)");
  return acc;
}

export type IgProfile = {
  username: string; name: string; bio: string; followers: number; posts: number; website: string;
  avgLikes: number; avgComments: number; engagement: number; postsPerWeek: number;
  recent: { caption: string; likes: number; comments: number; time: string; url: string; type: string }[];
};

/** Instagram public business/creator profile er tottho */
export async function igLookup(companyId: string, handle: string): Promise<IgProfile> {
  const acc = await igAccount(companyId);
  const u = handle.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "").trim();
  if (!u) throw new Error("Instagram username din");
  const d = await graph(acc.externalId, acc.accessToken, "GET", {
    fields: `business_discovery.username(${u}){username,name,biography,website,followers_count,media_count,media.limit(12){caption,like_count,comments_count,timestamp,permalink,media_type}}`,
  }).catch((e: Error) => {
    throw new Error(`${e.message} - account ta public business/creator hote hobe`);
  });
  const b = d.business_discovery || {};
  const media = (b.media?.data || []) as any[];
  const likes = media.map((m) => Number(m.like_count || 0)), comments = media.map((m) => Number(m.comments_count || 0));
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const followers = Number(b.followers_count || 0);
  let perWeek = 0;
  if (media.length >= 2) {
    const span = (new Date(media[0].timestamp).getTime() - new Date(media[media.length - 1].timestamp).getTime()) / (7 * 86400_000);
    perWeek = span > 0 ? media.length / span : media.length;
  }
  return {
    username: b.username || u, name: b.name || "", bio: b.biography || "", website: b.website || "",
    followers, posts: Number(b.media_count || 0),
    avgLikes: Math.round(avg(likes)), avgComments: Math.round(avg(comments)),
    engagement: followers ? Math.round(((avg(likes) + avg(comments)) / followers) * 10000) / 100 : 0,
    postsPerWeek: Math.round(perWeek * 10) / 10,
    recent: media.map((m) => ({
      caption: String(m.caption || "").slice(0, 300), likes: Number(m.like_count || 0), comments: Number(m.comments_count || 0),
      time: m.timestamp, url: m.permalink, type: m.media_type,
    })),
  };
}

// ======================= INFLUENCER =======================
export function influencerCode() {
  return "IN" + randomBytes(3).toString("hex").toUpperCase();
}

export async function influencerStats(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const list = await prisma.influencer.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } });
  const leads = list.length
    ? await prisma.lead.findMany({ where: { companyId, refBy: { in: list.map((i) => i.code) } }, select: { refBy: true, status: true, saleValue: true } })
    : [];
  return list.map((i) => {
    const mine = leads.filter((l) => l.refBy === i.code);
    const sales = mine.filter((l) => l.status === "CONVERTED");
    const revenue = sales.reduce((a, l) => a + (l.saleValue || c.avgSaleValue || 0), 0);
    const profit = c.profitPerSale ? sales.length * c.profitPerSale - i.fee : null;
    return { ...i, leads: mine.length, sales: sales.length, revenue, profit, cpl: mine.length && i.fee ? i.fee / mine.length : 0 };
  });
}

export async function influencerPitch(companyId: string, influencerId: string, budget = "") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const i = await prisma.influencer.findFirstOrThrow({ where: { id: influencerId, companyId } });
  let s: any = {};
  try { s = JSON.parse(i.stats || "{}"); } catch {}
  const r = await chatJSON<{ fit: number; why: string; message: string; contentIdeas: string[] }>(
    "Tumi influencer marketing manager. Shotti mullayon koro (follower kom/engagement kom hole bolo). Outreach message chhoto, shomman diye, collaboration proposal.",
    `Amader company: ${c.name}\nOffer: ${c.offer}\nAudience: ${c.audience}\nBudget: ${budget || "aloche"}
Influencer: ${i.name} (@${i.handle}) ${i.platform}, niche ${i.niche || "-"}, followers ${i.followers}, engagement ${i.engagement}%
Bio: ${s.bio || "-"}\nRecent posts: ${(s.recent || []).slice(0, 5).map((p: any) => p.caption.slice(0, 120)).join(" | ")}
JSON: {"fit":0-100,"why":"2 line - amader audience er sathe mile kina, engagement real kina","message":"DM/email outreach message (Banglish)","contentIdeas":["3 ta post/reel idea"]}`,
    0.5
  );
  return { fit: Math.max(0, Math.min(100, Number(r.fit) || 0)), why: r.why || "", message: r.message || "", contentIdeas: r.contentIdeas || [] };
}

// ======================= COMPETITOR =======================
export function adLibraryUrl(name: string, country = "BD") {
  const u = new URL("https://www.facebook.com/ads/library/");
  u.searchParams.set("active_status", "active");
  u.searchParams.set("ad_type", "all");
  u.searchParams.set("country", country);
  u.searchParams.set("q", name);
  u.searchParams.set("search_type", "keyword_unordered");
  return u.toString();
}

export async function refreshCompetitor(companyId: string, id: string) {
  const comp = await prisma.competitor.findFirstOrThrow({ where: { id, companyId } });
  let snapshot: any = {};
  try { snapshot = JSON.parse(comp.snapshot || "{}"); } catch {}
  if (comp.igHandle) {
    snapshot.instagram = await igLookup(companyId, comp.igHandle);
    snapshot.checkedAt = new Date().toISOString();
  }
  return prisma.competitor.update({ where: { id }, data: { snapshot: JSON.stringify(snapshot) } });
}

export async function analyzeCompetitor(companyId: string, id: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const comp = await prisma.competitor.findFirstOrThrow({ where: { id, companyId } });
  let s: any = {};
  try { s = JSON.parse(comp.snapshot || "{}"); } catch {}
  const ig = s.instagram;
  const top = ig ? [...ig.recent].sort((a: any, b: any) => b.likes + b.comments - (a.likes + a.comments)).slice(0, 5) : [];
  const r = await chatJSON<{ positioning: string; hooks: string[]; offers: string[]; strengths: string[]; gaps: string[]; actions: string[] }>(
    "Tumi marketing strategist. Protijogir ad/post dekhe amader jonno kaj er shujog ber koro. Copy kora na - better kora. Banglish e.",
    `Amra: ${c.name} - ${c.offer}\nProtijogi: ${comp.name} ${comp.website ? `(${comp.website})` : ""}
${ig ? `Instagram: ${ig.followers} follower, engagement ${ig.engagement}%, shoptahe ${ig.postsPerWeek} post\nShobcheye valo post: ${top.map((p: any) => `[${p.likes} like] ${p.caption.slice(0, 150)}`).join(" | ")}` : ""}
Ad Library theke paste kora ad:\n${comp.adsNotes.slice(0, 5000) || "(nai)"}
JSON: {"positioning":"ora nijeder kivabe bikri kore, 2 line","hooks":["ora je hook use kore"],"offers":["ora je offer/dam dey"],"strengths":["oder shakti"],"gaps":["ja ora kore na / customer er obhijog"],"actions":["amader 5 ta kaj - ad, offer, content"]}`,
    0.4
  );
  return prisma.competitor.update({ where: { id }, data: { analysis: JSON.stringify(r) } });
}
