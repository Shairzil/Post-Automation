// TikTok Ads (Business API v1.3): khoroch/fol sync, campaign ON/OFF
// Token: TikTok for Business → developers → apnar app → advertiser authorize kore long-term access token
import type { Company } from "@prisma/client";
import { prisma } from "./db";

const BASE = "https://business-api.tiktok.com/open_api/v1.3";

export const tiktokOn = (c: Company) => !!(c.tiktokToken && c.tiktokAdvertiserId);

async function tt(c: Company, path: string, params: Record<string, unknown> = {}, method: "GET" | "POST" = "GET") {
  if (!tiktokOn(c)) throw new Error("TikTok token ar advertiser ID din (Ads Channels)");
  const url = new URL(`${BASE}/${path}`);
  const init: RequestInit = { method, headers: { "Access-Token": c.tiktokToken, "Content-Type": "application/json" } };
  if (method === "GET") {
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, typeof v === "string" ? v : JSON.stringify(v));
  } else init.body = JSON.stringify(params);
  const res = await fetch(url, init);
  const d = await res.json().catch(() => ({}));
  if (d.code !== 0) throw new Error(`TikTok: ${d.message || res.status}`);
  return d.data;
}

const day = (d: Date) => d.toISOString().slice(0, 10);

async function report(c: Company, days: number, dims: string[], level: string) {
  const end = new Date(), start = new Date(Date.now() - (days - 1) * 86400_000);
  const d = await tt(c, "report/integrated/get/", {
    advertiser_id: c.tiktokAdvertiserId, report_type: "BASIC", data_level: level, dimensions: dims,
    metrics: ["spend", "impressions", "clicks", "conversion", "campaign_name"].filter((m) => level === "AUCTION_CAMPAIGN" || m !== "campaign_name"),
    start_date: day(start), end_date: day(end), page_size: 200,
  });
  return (d?.list || []) as any[];
}

export async function syncTikTok(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!tiktokOn(c)) return 0;
  const camps = await tt(c, "campaign/get/", { advertiser_id: c.tiktokAdvertiserId, page_size: 200 });
  const status = new Map<string, string>((camps?.list || []).map((x: any) => [String(x.campaign_id), x.operation_status === "ENABLE" ? "ACTIVE" : "PAUSED"]));
  const names = new Map<string, string>((camps?.list || []).map((x: any) => [String(x.campaign_id), x.campaign_name]));
  const r7 = await report(c, 7, ["campaign_id"], "AUCTION_CAMPAIGN");
  const r30 = new Map((await report(c, 30, ["campaign_id"], "AUCTION_CAMPAIGN")).map((x) => [String(x.dimensions.campaign_id), x.metrics]));
  let n = 0;
  for (const x of r7) {
    const id = String(x.dimensions.campaign_id), m = x.metrics || {};
    const spend = Number(m.spend || 0), conv = Math.round(Number(m.conversion || 0)), imp = Number(m.impressions || 0), clicks = Number(m.clicks || 0);
    const t30 = r30.get(id) || {};
    const data = {
      platform: "TIKTOK", adName: m.campaign_name || names.get(id) || id, campaignName: "TikTok", status: status.get(id) || "",
      spend, impressions: imp, clicks, leads: conv, messages: 0, ctr: imp ? (clicks / imp) * 100 : 0, cpl: conv ? spend / conv : 0,
      spend30: Number(t30.spend || 0), leads30: Math.round(Number(t30.conversion || 0)),
    };
    const externalAdId = `tt:${id}`;
    await prisma.adStat.upsert({ where: { companyId_externalAdId: { companyId, externalAdId } }, create: { companyId, externalAdId, ...data }, update: data });
    n++;
  }
  for (const d of await report(c, 30, ["stat_time_day"], "AUCTION_ADVERTISER")) {
    const date = String(d.dimensions.stat_time_day).slice(0, 10);
    const data = { spend: Number(d.metrics.spend || 0), leads: Math.round(Number(d.metrics.conversion || 0)), clicks: Number(d.metrics.clicks || 0), messages: 0 };
    await prisma.adDaily.upsert({
      where: { companyId_date_platform: { companyId, date, platform: "TIKTOK" } },
      create: { companyId, date, platform: "TIKTOK", ...data }, update: data,
    });
  }
  return n;
}

export async function setTikTokStatus(companyId: string, campaignId: string, status: "ACTIVE" | "PAUSED") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  await tt(c, "campaign/status/update/", { advertiser_id: c.tiktokAdvertiserId, campaign_ids: [campaignId], operation_status: status === "ACTIVE" ? "ENABLE" : "DISABLE" }, "POST");
  await prisma.adStat.updateMany({ where: { companyId, externalAdId: `tt:${campaignId}` }, data: { status, lastAction: `${status} (manual) ${new Date().toISOString().slice(0, 10)}` } });
}
