// Lav-loss hisab, protita ad er shiddhanto, Sales CRM, auto follow-up,
// landing page AI, ar purono customer (review / referral / offer).
import { randomBytes } from "crypto";
import type { AdStat, Company, Lead } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { log } from "./agents";
import { channels, fill, sendToContact } from "./messaging";
import { sendCapi } from "./tracking";

export const LEAD_STATUSES = ["NEW", "CONTACTED", "INTERESTED", "CONVERTED", "LOST"] as const;
export const OPEN = ["NEW", "CONTACTED", "INTERESTED"];
const day = 86400_000;
const ymd = (d: Date) => d.toISOString().slice(0, 10);

// ======================= 1. PROFIT & NUMBERS =======================
export type Period = { from: Date; to: Date; label: string };

export function period(kind: string): Period {
  const now = new Date();
  if (kind === "last30") return { from: new Date(now.getTime() - 30 * day), to: now, label: "Last 30 din" };
  if (kind === "lastMonth") {
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { from, to: new Date(now.getFullYear(), now.getMonth(), 1), label: "Gato mash" };
  }
  return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: now, label: "Ei mash" };
}

export async function profitSummary(companyId: string, kind = "month") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const p = period(kind);
  const [daily, leads, sold] = await Promise.all([
    prisma.adDaily.findMany({ where: { companyId, date: { gte: ymd(p.from), lt: ymd(new Date(p.to.getTime() + day)) } } }),
    prisma.lead.findMany({ where: { companyId, createdAt: { gte: p.from, lte: p.to } }, select: { source: true, utmCampaign: true, utmSource: true, status: true, contactedAt: true, createdAt: true } }),
    prisma.lead.findMany({ where: { companyId, status: "CONVERTED", soldAt: { gte: p.from, lte: p.to } }, select: { saleValue: true, source: true, utmCampaign: true, utmSource: true } }),
  ]);

  const adSpend = daily.reduce((a, d) => a + d.spend, 0);
  // onno khoroch mash er joto din gese tar onupate
  const monthDays = new Date(p.from.getFullYear(), p.from.getMonth() + 1, 0).getDate();
  const daysIn = Math.max(1, Math.min(monthDays, Math.ceil((p.to.getTime() - p.from.getTime()) / day)));
  const otherCost = kind === "last30" ? c.otherMonthlyCost : (c.otherMonthlyCost * daysIn) / monthDays;
  const totalCost = adSpend + otherCost;
  const sales = sold.length;
  const revenue = sold.reduce((a, l) => a + (l.saleValue || c.avgSaleValue || 0), 0);
  const grossProfit = sales * c.profitPerSale;
  const net = grossProfit - totalCost;
  const nLeads = leads.length;
  const cpl = nLeads ? adSpend / nLeads : 0;
  const conv = nLeads ? (sales / nLeads) * 100 : 0;
  const cac = sales ? totalCost / sales : 0;
  const roas = adSpend ? revenue / adSpend : 0;
  const breakEvenSales = c.profitPerSale ? Math.ceil(totalCost / c.profitPerSale) : 0;
  const maxCac = c.maxCac || (c.profitPerSale ? c.profitPerSale * 0.5 : 0);
  const maxCplAllowed = maxCac && conv ? (maxCac * conv) / 100 : 0;

  // budget pace (shudhu "ei mash")
  let projected = 0;
  if (kind === "month") projected = (adSpend / daysIn) * monthDays;

  const slow = leads.filter((l) => !l.contactedAt && l.status === "NEW" && Date.now() - l.createdAt.getTime() > 5 * 60_000).length;

  // source / campaign onujayi
  const bySrc = new Map<string, { leads: number; sales: number; revenue: number }>();
  const key = (l: { source: string; utmCampaign: string; utmSource: string }) =>
    l.utmCampaign ? `${l.utmSource || l.source} · ${l.utmCampaign}` : l.source;
  for (const l of leads) { const k = key(l); const v = bySrc.get(k) || { leads: 0, sales: 0, revenue: 0 }; v.leads++; bySrc.set(k, v); }
  for (const l of sold) { const k = key(l); const v = bySrc.get(k) || { leads: 0, sales: 0, revenue: 0 }; v.sales++; v.revenue += l.saleValue || c.avgSaleValue || 0; bySrc.set(k, v); }

  const warnings: { level: "red" | "amber" | "green"; text: string }[] = [];
  if (!c.profitPerSale) warnings.push({ level: "amber", text: "\"Protita bikri te lav\" deya nai - ta chara lav-loss hisab hobe na." });
  if (!daily.length) warnings.push({ level: "amber", text: "Ad khorocher data nai. Ads Manager e \"Performance sync\" chapun (Ad account lagbe)." });
  if (c.profitPerSale && totalCost > 0) {
    if (net < 0) warnings.push({ level: "red", text: `LOSS cholche: ${fmtN(-net)} ${c.currency}. Break-even er jonno ${breakEvenSales} ta bikri lagbe, hoyeche ${sales} ta.` });
    else warnings.push({ level: "green", text: `Lav e achen: ${fmtN(net)} ${c.currency}.` });
  }
  if (maxCac && cac > maxCac) warnings.push({ level: "red", text: `CAC ${fmtN(cac)} > Max CAC ${fmtN(maxCac)}. Kharap ad bondho korun ba offer/sales thik korun.` });
  if (nLeads >= 20 && conv < 3) warnings.push({ level: "amber", text: `Lead beshi kintu bikri kom (${conv.toFixed(1)}%). Shomossha ad e na - lead er maan ba sales follow-up e.` });
  if (adSpend > 0 && nLeads === 0) warnings.push({ level: "red", text: "Taka khoroch hocche kintu lead nai - offer, creative ba targeting bodlan." });
  if (c.monthlyBudget && projected > c.monthlyBudget * 1.05) warnings.push({ level: "amber", text: `Ei hare cholle mash e ${fmtN(projected)} khoroch hobe, budget ${fmtN(c.monthlyBudget)}.` });
  if (slow) warnings.push({ level: "red", text: `${slow} ta notun lead e 5 minute er beshi shomoy keu call/message dey nai.` });

  return {
    period: { label: p.label, from: p.from, to: p.to },
    settings: { currency: c.currency, profitPerSale: c.profitPerSale, avgSaleValue: c.avgSaleValue, maxCac: c.maxCac, monthlyBudget: c.monthlyBudget, otherMonthlyCost: c.otherMonthlyCost },
    adSpend, otherCost, totalCost, leads: nLeads, sales, revenue, grossProfit, net, cpl, conv, cac, roas,
    breakEvenSales, maxCacUsed: maxCac, maxCplAllowed, projected, slowLeads: slow,
    bySource: [...bySrc.entries()].map(([k, v]) => ({ source: k, ...v, conv: v.leads ? (v.sales / v.leads) * 100 : 0 })).sort((a, b) => b.leads - a.leads),
    daily: daily.sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ date: d.date, spend: d.spend, leads: d.leads + d.messages })),
    warnings,
  };
}

const fmtN = (n: number) => Math.round(n).toLocaleString("en-US");

// ======================= 2. PROTITA AD ER SHIDDHANTO =======================
export type Decision = "SCALE" | "KEEP" | "WAIT" | "FIX" | "PAUSE";

/** Kon ad e kotogulo bikri hoyeche (30 din): Lead Ad er ad nam / UTM content / campaign nam diye milano */
function salesForAd(s: AdStat, sold: Pick<Lead, "campaign" | "utmContent" | "utmCampaign">[]) {
  const name = s.adName.trim().toLowerCase();
  if (!name) return 0;
  return sold.filter((l) => {
    const content = l.utmContent.trim().toLowerCase();
    if (content) return content === name || content === s.externalAdId;
    return l.campaign.toLowerCase().split(" / ").includes(name);
  }).length;
}

export async function adDecisions(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const stats = await prisma.adStat.findMany({ where: { companyId }, orderBy: [{ spend: "desc" }, { updatedAt: "desc" }], take: 200 });
  const since = new Date(Date.now() - 30 * day);
  const sold = await prisma.lead.findMany({
    where: { companyId, status: "CONVERTED", soldAt: { gte: since } },
    select: { campaign: true, utmContent: true, utmCampaign: true },
  });
  const maxCac = c.maxCac || (c.profitPerSale ? c.profitPerSale * 0.5 : 0);
  return stats.map((s) => {
    const results = s.leads || s.messages;
    const sales30 = salesForAd(s, sold);
    const cac = sales30 ? s.spend30 / sales30 : 0;
    const profit30 = c.profitPerSale ? sales30 * c.profitPerSale - s.spend30 : null;
    let decision: Decision = "KEEP";
    let why = "";
    if (s.spend < (c.minSpendToJudge || 0)) {
      decision = "WAIT"; why = `Ekhono ${Math.round(s.spend)} khoroch - ${c.minSpendToJudge} er age bichar korben na (3-5 din shomoy din).`;
    } else if (results === 0) {
      decision = "PAUSE"; why = "Taka khoroch hoyeche kintu ekta lead/message o ashe nai.";
    } else if (maxCac && sales30 > 0 && cac > maxCac) {
      decision = "PAUSE"; why = `CAC ${Math.round(cac)} > Max CAC ${Math.round(maxCac)} - loss e cholche.`;
    } else if (maxCac && s.leads30 >= 10 && sales30 === 0) {
      decision = "FIX"; why = `${s.leads30} ta lead kintu ekta o bikri nai - lead er maan (form e proshno) ba sales follow-up thik korun.`;
    } else if (c.maxCpl > 0 && s.cpl > c.maxCpl) {
      decision = sales30 > 0 ? "FIX" : "PAUSE"; why = `CPL ${Math.round(s.cpl)} > Max CPL ${c.maxCpl}.`;
    } else if (maxCac && sales30 > 0 && cac <= maxCac * 0.7) {
      decision = "SCALE"; why = `CAC ${Math.round(cac)} - Max CAC er onek niche. Budget 20% barano jay.`;
    } else if (!maxCac && c.targetCpl > 0 && results >= 3 && s.cpl <= c.targetCpl) {
      decision = "SCALE"; why = `CPL ${Math.round(s.cpl)} target er niche (bikri track korle aro nishchit hobe).`;
    } else {
      why = sales30 ? `CAC ${Math.round(cac)} - thik ache, cholte din.` : "Thik cholche. Bikri CRM e \"Sold\" korle CAC dekhabe.";
    }
    if (s.status && s.status !== "ACTIVE" && decision !== "SCALE") why = `(${s.status}) ` + why;
    return { ...s, sales30, cac, profit30, decision, why };
  });
}

// ======================= 3. SALES CRM =======================
export function referralCode() {
  return randomBytes(4).toString("hex").slice(0, 6).toUpperCase();
}

export async function addActivity(companyId: string, leadId: string, a: { type: string; outcome?: string; note?: string; by?: string }) {
  return prisma.leadActivity.create({
    data: { companyId, leadId, type: a.type, outcome: (a.outcome || "").slice(0, 100), note: (a.note || "").slice(0, 2000), by: a.by || "" },
  });
}

/** Status bodlano: CONVERTED hole bikri, referral code, Meta te "Purchase" */
export async function updateLead(
  companyId: string,
  leadId: string,
  u: { status?: string; saleValue?: number; lostReason?: string; nextFollowUpAt?: string | null; assignedTo?: string },
  by = ""
) {
  const lead = await prisma.lead.findFirstOrThrow({ where: { id: leadId, companyId } });
  const data: Record<string, unknown> = {};
  if (u.status && u.status !== lead.status) {
    if (!LEAD_STATUSES.includes(u.status as any)) throw new Error("Bhul status");
    data.status = u.status;
    if (u.status !== "NEW" && !lead.contactedAt) data.contactedAt = new Date();
    if (u.status === "CONVERTED") {
      data.soldAt = new Date();
      data.nextFollowUpAt = null;
      if (!lead.referralCode) data.referralCode = await uniqueCode();
    }
    if (u.status === "LOST") data.nextFollowUpAt = null;
  }
  if (u.saleValue !== undefined && Number.isFinite(u.saleValue) && u.saleValue >= 0) data.saleValue = u.saleValue;
  if (typeof u.lostReason === "string") data.lostReason = u.lostReason.slice(0, 300);
  if (u.nextFollowUpAt !== undefined) data.nextFollowUpAt = u.nextFollowUpAt ? new Date(u.nextFollowUpAt) : null;
  if (typeof u.assignedTo === "string") data.assignedTo = u.assignedTo.slice(0, 80);
  const fresh = await prisma.lead.update({ where: { id: leadId }, data });

  if (data.status) {
    const extra = data.status === "CONVERTED" ? ` (${fresh.saleValue || ""})` : data.status === "LOST" && fresh.lostReason ? ` - ${fresh.lostReason}` : "";
    await addActivity(companyId, leadId, { type: "STATUS", outcome: `${lead.status} -> ${data.status}`, note: extra.trim(), by });
    if (data.status === "CONVERTED") {
      await log(companyId, "Sales", `Bikri: ${fresh.name}${fresh.saleValue ? ` (${fresh.saleValue})` : ""}`);
      await sendCapi(leadId, "Purchase").catch(() => {});
    }
  }
  return fresh;
}

async function uniqueCode() {
  for (let i = 0; i < 5; i++) {
    const code = referralCode();
    if (!(await prisma.lead.findUnique({ where: { referralCode: code } }))) return code;
  }
  return referralCode() + referralCode().slice(0, 2);
}

/** Call log: outcome + note + porer follow-up */
export async function logCall(companyId: string, leadId: string, b: { outcome: string; note?: string; nextFollowUpAt?: string | null; type?: string }, by = "") {
  const lead = await prisma.lead.findFirstOrThrow({ where: { id: leadId, companyId } });
  await addActivity(companyId, leadId, { type: b.type || "CALL", outcome: b.outcome, note: b.note, by });
  const data: Record<string, unknown> = {};
  if (!lead.contactedAt) data.contactedAt = new Date();
  if (lead.status === "NEW") data.status = "CONTACTED";
  if (/interested|agrohi/i.test(b.outcome) && OPEN.includes(lead.status)) data.status = "INTERESTED";
  if (b.nextFollowUpAt !== undefined) data.nextFollowUpAt = b.nextFollowUpAt ? new Date(b.nextFollowUpAt) : null;
  else if (/no answer|busy|call back|dhore nai/i.test(b.outcome)) data.nextFollowUpAt = new Date(Date.now() + day);
  return prisma.lead.update({ where: { id: leadId }, data });
}

export async function crmBoard(companyId: string) {
  const now = new Date();
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const [callNow, today, counts] = await Promise.all([
    prisma.lead.findMany({ where: { companyId, status: "NEW", contactedAt: null }, orderBy: [{ score: "desc" }, { createdAt: "desc" }], take: 50 }),
    prisma.lead.findMany({ where: { companyId, status: { in: OPEN }, nextFollowUpAt: { lte: end } }, orderBy: { nextFollowUpAt: "asc" }, take: 100 }),
    prisma.lead.groupBy({ by: ["status"], where: { companyId }, _count: true }),
  ]);
  return {
    callNow: callNow.map((l) => ({ ...l, waitingMin: Math.round((now.getTime() - l.createdAt.getTime()) / 60000) })),
    today: today.map((l) => ({ ...l, overdue: !!l.nextFollowUpAt && l.nextFollowUpAt < now })),
    counts: Object.fromEntries(counts.map((x) => [x.status, x._count])),
  };
}

// ======================= 4. AUTO FOLLOW-UP (WhatsApp / SMS) =======================
export type FollowStep = { day: number; text: string };

export const DEFAULT_FOLLOWUPS: FollowStep[] = [
  { day: 0, text: "Assalamu alaikum {name}, {company} e agroho dekhanor jonno dhonnobad! Amader team shighroi apnake call korbe. Kono proshno thakle ei number e reply korun." },
  { day: 2, text: "{name}, {offer} niye kono proshno ache? Free consultation er jonno ekta shomoy bolun - amra call korbo." },
  { day: 5, text: "{name}, ei mash er offer shesh hocche. Seat/slot rakhte chaile aj e reply korun. - {company}" },
];

export function readFollowUps(c: Company): FollowStep[] {
  try {
    const v = JSON.parse(c.followUpPlan || "[]");
    if (Array.isArray(v) && v.length) {
      return v.map((x: any) => ({ day: Math.max(0, Number(x.day) || 0), text: String(x.text || "") })).filter((x) => x.text).sort((a, b) => a.day - b.day);
    }
  } catch {}
  return DEFAULT_FOLLOWUPS;
}

/** Scheduler theke: kono lead er porer auto message er shomoy hole pathay. Bikri/LOST hole thame. */
export async function runFollowUps(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.followUpOn) return 0;
  const ch = channels(c);
  if (!ch.whatsapp && !ch.sms) return 0;
  const steps = readFollowUps(c);
  if (!steps.length) return 0;
  const leads = await prisma.lead.findMany({
    where: { companyId, status: { in: OPEN }, phone: { not: "" }, autoStep: { lt: steps.length }, createdAt: { gte: new Date(Date.now() - 45 * day) } },
    take: 50,
    orderBy: { createdAt: "asc" },
  });
  let sent = 0;
  for (const l of leads) {
    const st = steps[l.autoStep];
    // day 0 message lead ashar 2 minute por (spam na lage)
    const due = l.createdAt.getTime() + st.day * day + (st.day === 0 ? 2 * 60_000 : 0);
    if (Date.now() < due) continue;
    const msg = fill(st.text, { name: l.name.split(" ")[0] || "", company: c.name, offer: c.offer || "amader service" });
    try {
      const via = await sendToContact(c, l.phone, msg, l.name);
      await addActivity(companyId, l.id, { type: "AUTO", outcome: `${via} follow-up #${l.autoStep + 1}`, note: msg, by: "Auto" });
      sent++;
    } catch (e: any) {
      await addActivity(companyId, l.id, { type: "AUTO", outcome: `Follow-up #${l.autoStep + 1} FAILED`, note: e.message, by: "Auto" });
    }
    // fail holeo porer step e jay, jate ek-i lead e bar bar try na kore
    await prisma.lead.update({ where: { id: l.id }, data: { autoStep: l.autoStep + 1 } });
  }
  if (sent) await log(companyId, "Follow-up", `${sent} ta auto follow-up gese`);
  return sent;
}

// ======================= 5. LANDING PAGE (AI) =======================
export type LandingContent = {
  headline: string; sub: string; bullets: string[]; offer: string; urgency: string; cta: string;
  proof: string[]; faq: { q: string; a: string }[]; thanks: string;
};

function brandText(c: Company) {
  return `Company: ${c.name}\nIndustry: ${c.industry || "-"}\nMain offer: ${c.offer || "-"}\nAudience: ${c.audience || "-"}\nBrand voice: ${c.brandVoice}\nFAQ / tottho: ${c.faq || "-"}\nLanguage: ${c.language}`;
}

export async function writeLanding(companyId: string, offer: string, audience = "") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const r = await chatJSON<LandingContent & { questions: string[]; title: string }>(
    "Tumi ekjon conversion copywriter. Ek page e EK-TAI offer ar EK-TA form - jate visitor form puron kore. Shotti kotha lekho; FAQ te je tottho nai ta banabe na (dam, result guarantee, review er sankhya - bananor kono dorkar nai).",
    `${brandText(c)}
Ei page er offer: ${offer}
Kar jonno: ${audience || c.audience || "-"}
Language: ${c.language === "English" ? "English" : c.language === "Banglish" ? "Banglish" : "Bangla script"}
JSON:
{"title":"page er chhoto nam","headline":"8-12 shobder benefit headline","sub":"1-2 line - ki pabe, kar jonno",
"bullets":["4-5 ta benefit, protita 1 line"],"offer":"form puron korle ki pabe (free consultation/mock test...)",
"urgency":"shotti urgency (shimito seat/ei mash) - na thakle khali","cta":"button lekha 2-4 shobdo",
"proof":["2-3 ta trust point (FAQ/brand theke, banano number na)"],
"faq":[{"q":"","a":""}],"questions":["form e 1-2 ta qualifying proshno, jemon 'Kobe shuru korte chan?'"],
"thanks":"form submit er por dhonnobad message"}`,
    0.6
  );
  return {
    title: String(r.title || offer).slice(0, 80),
    content: {
      headline: r.headline || offer, sub: r.sub || "", bullets: (r.bullets || []).slice(0, 6), offer: r.offer || "", urgency: r.urgency || "",
      cta: r.cta || "Submit", proof: (r.proof || []).slice(0, 4), faq: (r.faq || []).slice(0, 6), thanks: r.thanks || "Dhonnobad! Amra shighroi jogajog korbo.",
    } as LandingContent,
    questions: (r.questions || []).slice(0, 3).map(String),
  };
}

export function slugify(s: string) {
  const base = s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "offer";
  return `${base}-${randomBytes(2).toString("hex")}`;
}

// ======================= 6. PURONO CUSTOMER: review / referral / offer =======================
export async function customers(companyId: string) {
  const list = await prisma.lead.findMany({ where: { companyId, status: "CONVERTED" }, orderBy: { soldAt: "desc" }, take: 500 });
  const codes = list.map((l) => l.referralCode).filter(Boolean) as string[];
  const refs = codes.length
    ? await prisma.lead.findMany({ where: { companyId, refBy: { in: codes } }, select: { refBy: true, status: true } })
    : [];
  return list.map((l) => {
    const mine = refs.filter((r) => r.refBy === l.referralCode);
    return { ...l, referred: mine.length, referredSold: mine.filter((r) => r.status === "CONVERTED").length };
  });
}

export async function writeBroadcast(companyId: string, kind: string, extra = "") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const goal =
    kind === "review" ? `Customer ke review dite onurodh. Review link: {review_link}`
    : kind === "referral" ? `Bondhu ke refer korte bolo - bondhu {ref_link} link diye form puron korle doujon e benefit pabe (${extra || "discount/bonus"}).`
    : kind === "offer" ? `Purono customer der jonno notun offer / upsell: ${extra || c.offer}`
    : extra || "Shubheccha / update";
  const r = await chatJSON<{ text: string }>(
    "Tumi ekjon customer relationship writer. Chhoto, personal, shomman diye WhatsApp/SMS message lekho (max 300 character). Spam er moto na.",
    `${brandText(c)}
Uddeshyo: ${goal}
Placeholder use korbe: {name} (customer er nam)${kind === "review" ? ", {review_link}" : kind === "referral" ? ", {ref_link}" : ""}.
JSON: {"text":"message"}`,
    0.6
  );
  return String(r.text || "").slice(0, 600);
}

export async function broadcast(
  companyId: string,
  text: string,
  opts: { ids?: string[]; channel?: "auto" | "WHATSAPP" | "SMS"; landingUrl?: string; by?: string }
) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const where = { companyId, status: "CONVERTED", phone: { not: "" }, ...(opts.ids?.length ? { id: { in: opts.ids } } : {}) };
  const list = await prisma.lead.findMany({ where, take: 1000 });
  let ok = 0, fail = 0;
  const errors: string[] = [];
  for (const l of list) {
    const ref = l.referralCode && opts.landingUrl ? `${opts.landingUrl}${opts.landingUrl.includes("?") ? "&" : "?"}ref=${l.referralCode}` : "";
    const msg = fill(text, { name: l.name.split(" ")[0] || "", company: c.name, review_link: c.reviewUrl || "", ref_link: ref, code: l.referralCode || "" });
    try {
      const via = await sendToContact(c, l.phone, msg, l.name, opts.channel || "auto");
      await addActivity(companyId, l.id, { type: via, outcome: "Broadcast", note: msg, by: opts.by || "" });
      ok++;
    } catch (e: any) {
      fail++;
      if (errors.length < 3) errors.push(`${l.name}: ${e.message}`);
    }
    await new Promise((r) => setTimeout(r, 300)); // gateway er rate limit
  }
  await log(companyId, "Customers", `Broadcast: ${ok} ta gese, ${fail} ta fail`);
  return { total: list.length, ok, fail, errors };
}
