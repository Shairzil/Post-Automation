// AI calling: notun lead e AI phone kore, fol CRM e lekhe
//  - VAPI: vapi.ai (assistant + phone number apnar Vapi dashboard e banano)
//  - WEBHOOK: apnar nijer calling agent (jemon E:\Calling agent) - app lead pathay, agent call kore fol ferot dey
import { createHmac } from "crypto";
import { isSuppressed } from "./control";
import type { Company, Lead } from "@prisma/client";
import { prisma } from "./db";
import { log } from "./agents";
import { addActivity } from "./growth";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

export function callingOn(c: Company) {
  if (c.callProvider === "VAPI") return !!(c.vapiKey && c.vapiAssistantId && c.vapiPhoneId);
  if (c.callProvider === "WEBHOOK") return !!c.callWebhookUrl;
  return false;
}

export function callbackUrl(c: Company) {
  return `${appUrl()}/api/webhooks/call/${c.publicKey}`;
}

/** Ekta lead ke AI call */
export async function startAiCall(companyId: string, leadId: string, by = "") {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const lead = await prisma.lead.findFirstOrThrow({ where: { id: leadId, companyId } });
  if (!callingOn(c)) throw new Error("AI calling set kora nai (Settings → AI calling)");
  if (!lead.phone) throw new Error("Lead er phone number nai");
  if (await isSuppressed(companyId, lead.phone)) throw new Error("Ei number stop list e ache - call kora hoy nai");
  const vars = {
    name: lead.name, company: c.name, offer: c.offer, faq: c.faq.slice(0, 3000), lead_message: lead.message, source: lead.source,
  };
  let callId = "";
  if (c.callProvider === "VAPI") {
    const res = await fetch("https://api.vapi.ai/call", {
      method: "POST",
      headers: { Authorization: `Bearer ${c.vapiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        assistantId: c.vapiAssistantId,
        phoneNumberId: c.vapiPhoneId,
        customer: { number: `+${lead.phone}`, name: lead.name.slice(0, 40) },
        assistantOverrides: { variableValues: vars, server: { url: callbackUrl(c) } },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Vapi: ${Array.isArray(data.message) ? data.message.join(", ") : data.message || res.status}`);
    callId = String(data.id || "");
  } else {
    const body = JSON.stringify({ event: "call.request", leadId: lead.id, phone: `+${lead.phone}`, ...vars, callbackUrl: callbackUrl(c) });
    const res = await fetch(c.callWebhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-HX-Signature": createHmac("sha256", c.publicKey).update(body).digest("hex") },
      body,
    });
    if (!res.ok) throw new Error(`Calling agent ${res.status}: ${(await res.text()).slice(0, 150)}`);
    const data = await res.json().catch(() => ({}));
    callId = String(data.callId || data.id || lead.id);
  }
  await prisma.lead.update({ where: { id: lead.id }, data: { lastAiCall: new Date() } });
  await addActivity(companyId, lead.id, { type: "AI_CALL", outcome: `AI_CALL:${callId}`, note: "AI call shuru hoyeche", by: by || "AI" });
  return { callId };
}

/** Call shesh hole (Vapi end-of-call-report ba nijer agent er callback) */
export async function handleCallResult(companyKey: string, payload: any) {
  const c = await prisma.company.findUnique({ where: { publicKey: companyKey } });
  if (!c) return false;
  let callId = "", leadId = "", summary = "", transcript = "", interested: boolean | null = null, outcome = "", next = "";
  const msg = payload?.message;
  if (msg?.type) {
    // Vapi: shudhu end-of-call-report e kaj
    if (msg.type !== "end-of-call-report") return true;
    callId = String(msg.call?.id || "");
    summary = String(msg.analysis?.summary || msg.summary || "");
    transcript = String(msg.artifact?.transcript || msg.transcript || "");
    const sd = msg.analysis?.structuredData || {};
    if (typeof sd.interested === "boolean") interested = sd.interested;
    outcome = String(sd.outcome || msg.endedReason || "");
    next = String(sd.nextFollowUpAt || "");
  } else {
    // nijer agent - X-HX-Signature diye jachai route e
    callId = String(payload.callId || "");
    leadId = String(payload.leadId || "");
    summary = String(payload.summary || "");
    transcript = String(payload.transcript || "");
    if (typeof payload.interested === "boolean") interested = payload.interested;
    outcome = String(payload.outcome || "");
    next = String(payload.nextFollowUpAt || "");
  }
  let lead: Lead | null = null;
  if (leadId) lead = await prisma.lead.findFirst({ where: { id: leadId, companyId: c.id } });
  if (!lead && callId) {
    const act = await prisma.leadActivity.findFirst({ where: { companyId: c.id, outcome: `AI_CALL:${callId}` } });
    if (act) lead = await prisma.lead.findUnique({ where: { id: act.leadId } });
  }
  if (!lead) return false;
  const noAnswer = /no-answer|busy|voicemail|failed|did-not-answer|customer-did-not/i.test(outcome);
  await addActivity(c.id, lead.id, {
    type: "AI_CALL",
    outcome: noAnswer ? "AI call: dhore nai" : interested === true ? "AI call: agrohi" : interested === false ? "AI call: agrohi na" : `AI call: ${outcome || "shesh"}`,
    note: [summary, transcript && `--- Transcript ---\n${transcript.slice(0, 6000)}`].filter(Boolean).join("\n\n"),
    by: "AI",
  });
  const data: Record<string, unknown> = {};
  if (!noAnswer) {
    if (!lead.contactedAt) data.contactedAt = new Date();
    if (lead.status === "NEW") data.status = interested ? "INTERESTED" : "CONTACTED";
    else if (interested && lead.status === "CONTACTED") data.status = "INTERESTED";
  }
  const nextDate = next ? new Date(next) : null;
  if (nextDate && !isNaN(nextDate.getTime())) data.nextFollowUpAt = nextDate;
  else if (noAnswer || interested) data.nextFollowUpAt = new Date(Date.now() + (noAnswer ? 4 : 24) * 3600_000);
  if (Object.keys(data).length) await prisma.lead.update({ where: { id: lead.id }, data });
  await log(c.id, "AI Call", `${lead.name}: ${noAnswer ? "dhore nai" : interested ? "agrohi" : "call shesh"}`);
  return true;
}

/** Scheduler: X minute e keu call na dile AI call (shokal 9 - rat 9, Dhaka shomoy) */
export async function runAutoCalls(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.autoCallOn || !callingOn(c)) return 0;
  const hour = Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Dhaka", hour: "numeric", hour12: false }));
  if (hour < 9 || hour >= 21) return 0;
  const before = new Date(Date.now() - Math.max(1, c.autoCallAfterMin) * 60_000);
  const leads = await prisma.lead.findMany({
    where: {
      companyId, status: "NEW", contactedAt: null, lastAiCall: null, phone: { not: "" },
      createdAt: { lte: before, gte: new Date(Date.now() - 24 * 3600_000) },
    },
    take: 5,
    orderBy: { score: "desc" },
  });
  let n = 0;
  for (const l of leads) {
    try { await startAiCall(companyId, l.id, "Auto"); n++; } catch (e: any) {
      await prisma.lead.update({ where: { id: l.id }, data: { lastAiCall: new Date() } });
      await addActivity(companyId, l.id, { type: "AI_CALL", outcome: "AI call FAILED", note: e.message, by: "Auto" });
    }
  }
  return n;
}
