// Lead jekhan thekei asuk (Lead Ads form, comment, inbox, website) - ek jaygay joma + score + CRM e pathano
import { createHmac } from "crypto";
import type { SocialAccount } from "@prisma/client";
import { prisma } from "./db";
import { graph, isTest } from "./social";
import { log, scoreLead } from "./agents";
import { extractEmail, extractPhone } from "./messaging";
import { sendCapi } from "./tracking";

export type LeadInput = {
  name: string;
  contact?: string;
  source: string;
  message?: string;
  fields?: Record<string, string>;
  externalId?: string;
  campaign?: string;
  phone?: string;
  email?: string;
  utm?: { source?: string; medium?: string; campaign?: string; content?: string };
  landing?: string;
  refBy?: string;
  tracking?: Record<string, string>; // ip, ua, fbc, fbp, eventId, url
};

/** Notun lead save kore, AI score dey, CRM e pathay. Ek-i externalId duibar ashle notun banay na. */
export async function ingestLead(companyId: string, i: LeadInput) {
  if (i.externalId) {
    const old = await prisma.lead.findUnique({ where: { externalId: i.externalId } });
    if (old) return { lead: old, created: false };
  }
  const lead = await prisma.lead.create({
    data: {
      companyId,
      name: i.name || "Unknown",
      contact: i.contact || "",
      source: i.source,
      message: i.message || "",
      fields: JSON.stringify(i.fields || {}),
      externalId: i.externalId,
      campaign: i.campaign || i.utm?.campaign || "",
      phone: i.phone ? extractPhone(i.phone) : extractPhone(i.contact || ""),
      email: (i.email || extractEmail(i.contact || "")).toLowerCase(),
      utmSource: (i.utm?.source || "").slice(0, 100),
      utmMedium: (i.utm?.medium || "").slice(0, 100),
      utmCampaign: (i.utm?.campaign || "").slice(0, 200),
      utmContent: (i.utm?.content || "").slice(0, 200),
      landing: i.landing || "",
      refBy: (i.refBy || "").toUpperCase().slice(0, 20),
      tracking: JSON.stringify(i.tracking || {}),
    },
  });
  await log(companyId, "Leads", `Notun lead: ${lead.name} (${i.source})`);
  await scoreLead(lead.id).catch(() => {});
  await pushToCrm(lead.id).catch(() => {});
  await sendCapi(lead.id, "Lead").catch(() => {});
  return { lead, created: true };
}

/** CRM / Google Sheet webhook e lead POST kore (Settings e URL dile) */
export async function pushToCrm(leadId: string) {
  const lead = await prisma.lead.findUniqueOrThrow({ where: { id: leadId }, include: { company: true } });
  const url = lead.company.crmWebhookUrl;
  if (!url) return false;
  const body = JSON.stringify({
    event: "lead.created",
    company: lead.company.name,
    lead: {
      id: lead.id, name: lead.name, contact: lead.contact, phone: lead.phone, email: lead.email, source: lead.source, campaign: lead.campaign,
      utm: { source: lead.utmSource, medium: lead.utmMedium, campaign: lead.utmCampaign, content: lead.utmContent },
      message: lead.message, score: lead.score, temperature: lead.temperature, nextAction: lead.nextAction,
      fields: JSON.parse(lead.fields || "{}"), createdAt: lead.createdAt,
    },
  });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (lead.company.crmWebhookSecret) {
    headers["X-HX-Signature"] = createHmac("sha256", lead.company.crmWebhookSecret).update(body).digest("hex");
  }
  try {
    const res = await fetch(url, { method: "POST", headers, body, redirect: "follow" });
    if (!res.ok) throw new Error(`CRM ${res.status}`);
    await prisma.lead.update({ where: { id: leadId }, data: { crmStatus: "SENT" } });
    return true;
  } catch (e: any) {
    await prisma.lead.update({ where: { id: leadId }, data: { crmStatus: "FAILED" } });
    await log(lead.companyId, "Leads", `CRM e pathano jay nai: ${e.message}`);
    return false;
  }
}

// ---------------- Facebook Lead Ads (Instant Form) ----------------
type MetaLead = {
  id: string;
  created_time?: string;
  field_data?: { name: string; values: string[] }[];
  ad_name?: string;
  campaign_name?: string;
  form_id?: string;
};

function parseMetaLead(l: MetaLead) {
  const fields: Record<string, string> = {};
  for (const f of l.field_data || []) fields[f.name] = (f.values || []).join(", ");
  const get = (...keys: string[]) => keys.map((k) => fields[k]).find(Boolean) || "";
  const name = get("full_name", "name") || [get("first_name"), get("last_name")].filter(Boolean).join(" ") || "Lead";
  const contact = [get("phone_number", "phone"), get("email")].filter(Boolean).join(" / ");
  const message = Object.entries(fields)
    .filter(([k]) => !["full_name", "first_name", "last_name", "phone_number", "email"].includes(k))
    .map(([k, v]) => `${k.replace(/_/g, " ")}: ${v}`)
    .join("; ");
  return { name, contact, message, fields };
}

export async function ingestMetaLead(acc: SocialAccount, l: MetaLead) {
  const p = parseMetaLead(l);
  return ingestLead(acc.companyId, {
    ...p,
    source: "Facebook Lead Ad",
    externalId: `meta:${l.id}`,
    campaign: [l.campaign_name, l.ad_name].filter(Boolean).join(" / "),
    utm: { source: "facebook", medium: "lead_ad", campaign: l.campaign_name || "", content: l.ad_name || "" },
  });
}

const LEAD_FIELDS = "id,created_time,field_data,ad_name,campaign_name,form_id";

/** Webhook theke lead id ashle puro data ane */
export async function fetchAndIngestLead(acc: SocialAccount, leadgenId: string) {
  const l = await graph(leadgenId, acc.accessToken, "GET", { fields: LEAD_FIELDS });
  return ingestMetaLead(acc, l);
}

/** Polling: page er shob lead form theke notun lead ane (webhook na thakleo kaj kore) */
export async function syncLeadForms(acc: SocialAccount) {
  if (acc.platform !== "FACEBOOK" || isTest(acc)) return 0;
  const since = acc.lastLeadSync ? Math.floor(acc.lastLeadSync.getTime() / 1000) - 600 : Math.floor(Date.now() / 1000) - 30 * 86400;
  const forms = await graph(`${acc.externalId}/leadgen_forms`, acc.accessToken, "GET", { fields: "id,name", limit: 50 });
  let added = 0;
  for (const f of forms.data || []) {
    const leads = await graph(`${f.id}/leads`, acc.accessToken, "GET", {
      fields: LEAD_FIELDS,
      limit: 100,
      filtering: JSON.stringify([{ field: "time_created", operator: "GREATER_THAN", value: since }]),
    }).catch(() => ({ data: [] }));
    for (const l of leads.data || []) {
      const r = await ingestMetaLead(acc, l);
      if (r.created) added++;
    }
  }
  await prisma.socialAccount.update({ where: { id: acc.id }, data: { lastLeadSync: new Date() } });
  return added;
}
