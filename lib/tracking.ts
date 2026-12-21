// Meta Conversions API (server theke Pixel e event pathano)
//  - notun lead ashle "Lead"
//  - CRM e "Sold" korle "Purchase" (value shoho)
// Ete Meta bujhte pare kon manush ashole kine, tai ad aro valo manush khoje.
import { createHash } from "crypto";
import type { Company, Lead } from "@prisma/client";
import { prisma } from "./db";
import { normalizePhone } from "./messaging";

const GV = process.env.META_GRAPH_VERSION || "v23.0";
const sha = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest("hex");

export function trackingOn(c: Company) {
  return !!(c.pixelId && c.capiToken);
}

/** UTM link banano: ad/post er link e tag, jate bujha jay lead kotha theke */
export function utmLink(base: string, u: { source?: string; medium?: string; campaign?: string; content?: string }) {
  const url = new URL(base);
  if (u.source) url.searchParams.set("utm_source", u.source);
  if (u.medium) url.searchParams.set("utm_medium", u.medium);
  if (u.campaign) url.searchParams.set("utm_campaign", u.campaign);
  if (u.content) url.searchParams.set("utm_content", u.content);
  return url.toString();
}

export async function sendCapi(leadId: string, eventName: "Lead" | "Purchase") {
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, include: { company: true } });
  if (!lead || !trackingOn(lead.company)) return false;
  const sent = lead.capiSent ? lead.capiSent.split(",") : [];
  if (sent.includes(eventName)) return true;
  const ok = await postEvent(lead.company, lead, eventName);
  if (ok) await prisma.lead.update({ where: { id: lead.id }, data: { capiSent: [...sent, eventName].join(",") } });
  return ok;
}

async function postEvent(c: Company, lead: Lead, eventName: string) {
  let t: Record<string, string> = {};
  try { t = JSON.parse(lead.tracking || "{}"); } catch {}
  const user: Record<string, unknown> = { external_id: [sha(lead.id)] };
  const ph = normalizePhone(lead.phone);
  if (ph) user.ph = [sha(ph)];
  if (lead.email) user.em = [sha(lead.email)];
  const first = lead.name.split(/\s+/)[0];
  if (first && first !== "Lead" && first !== "Unknown") user.fn = [sha(first)];
  if (t.ip) user.client_ip_address = t.ip;
  if (t.ua) user.client_user_agent = t.ua;
  if (t.fbc) user.fbc = t.fbc;
  if (t.fbp) user.fbp = t.fbp;
  // Facebook Lead Ad er lead hole Meta er lead id (CRM conversion optimization)
  if (lead.externalId?.startsWith("meta:")) user.lead_id = Number(lead.externalId.slice(5)) || lead.externalId.slice(5);

  const fromWeb = !!t.ua;
  const ev: Record<string, unknown> = {
    event_name: eventName,
    event_time: Math.floor((eventName === "Purchase" && lead.soldAt ? lead.soldAt : lead.createdAt).getTime() / 1000),
    action_source: eventName === "Lead" && fromWeb ? "website" : "system_generated",
    event_id: eventName === "Lead" && t.eventId ? t.eventId : `${eventName}-${lead.id}`,
    user_data: user,
  };
  if (fromWeb && t.url) ev.event_source_url = t.url;
  if (eventName === "Purchase") {
    ev.custom_data = { currency: c.currency || "BDT", value: lead.saleValue || c.avgSaleValue || 0 };
  } else if (user.lead_id) {
    ev.custom_data = { lead_event_source: "Haeli-X", event_source: "crm" };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/${GV}/${c.pixelId}/events?access_token=${encodeURIComponent(c.capiToken)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: [ev] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error?.message || String(res.status));
    return true;
  } catch (e: any) {
    await prisma.activityLog.create({ data: { companyId: c.id, agent: "Tracking", message: `CAPI ${eventName} jay nai: ${e.message}`.slice(0, 500) } });
    return false;
  }
}

/** Pixel ID ar token thik ache kina (Settings er "Test" button) */
export async function checkPixel(c: Company) {
  if (!trackingOn(c)) throw new Error("Pixel ID ar Conversions API token din");
  const res = await fetch(`https://graph.facebook.com/${GV}/${c.pixelId}?fields=name,last_fired_time&access_token=${encodeURIComponent(c.capiToken)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Pixel check ${res.status}`);
  return { name: data.name || c.pixelId, lastFired: data.last_fired_time || null };
}
