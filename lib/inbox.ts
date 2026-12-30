// Inbox agent: Messenger + Instagram DM - message ana, AI reply, lead dhora
import type { Company, SocialAccount } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { fetchConversations, messengerName, sendMessage } from "./social";
import { log, scoreLead } from "./agents";
import { ingestLead, pushToCrm } from "./leads";
import { createAlert, suppress } from "./control";
import { isStopMessage } from "./rules";

type InboxAI = {
  reply: string;
  needsHuman: boolean;
  isLead: boolean;
  name?: string;
  phone?: string;
  email?: string;
  interest?: string;
  summary?: string;
};

async function getConversation(acc: SocialAccount, participantId: string, name?: string) {
  const externalId = `${acc.id}:${participantId}`;
  const existing = await prisma.conversation.findUnique({ where: { externalId } });
  if (existing) return existing;
  const participantName = name || (await messengerName(acc, participantId)) || (acc.platform === "INSTAGRAM" ? "Instagram user" : "Messenger user");
  return prisma.conversation.create({
    data: { companyId: acc.companyId, accountId: acc.id, platform: acc.platform, externalId, participantId, participantName },
  });
}

/** Ekta message save kore. true return kore jodi notun user message hoy (AI ke reply korte hobe). */
export async function storeMessage(
  acc: SocialAccount,
  m: { participantId: string; participantName?: string; id: string; text: string; fromPage: boolean; created?: string }
) {
  if (!m.id) return false;
  if (await prisma.message.findUnique({ where: { externalId: m.id } })) return false;
  const conv = await getConversation(acc, m.participantId, m.participantName);
  await prisma.message.create({
    data: {
      conversationId: conv.id, externalId: m.id, fromPage: m.fromPage, text: m.text || "(attachment)",
      status: m.fromPage ? "SENT" : "RECEIVED", createdAt: m.created ? new Date(m.created) : new Date(),
    },
  });
  await prisma.conversation.update({
    where: { id: conv.id },
    data: { lastMessageAt: new Date(), ...(m.fromPage ? {} : { unread: true }) },
  });
  return m.fromPage ? false : conv.id;
}

/** Polling: shob FB/IG account er recent DM ane, notun message e AI chalay */
export async function syncInbox(acc: SocialAccount) {
  const threads = await fetchConversations(acc);
  const self = acc.externalId;
  const pageId = acc.platform === "FACEBOOK" ? acc.externalId : acc.pageId;
  const toReply = new Set<string>();
  for (const t of threads) {
    // purono theke notun order e save
    const msgs = [...t.messages].reverse();
    for (const m of msgs) {
      const fromPage = m.fromId === self || m.fromId === pageId;
      const r = await storeMessage(acc, {
        participantId: t.participantId, participantName: t.participantName, id: m.id, text: m.text, fromPage, created: m.created,
      });
      if (r) toReply.add(r); // runInboxAgent nije check kore shesh message user er kina
    }
  }
  for (const convId of toReply) await runInboxAgent(convId).catch((e) => log(acc.companyId, "Inbox", `AI reply fail: ${e.message}`));
  return toReply.size;
}

function brief(c: Company) {
  return `Company: ${c.name} (${c.industry})
Offer: ${c.offer}
Website: ${c.website}
FAQ / tottho (shudhu eta theke dam, process, thikana bolbe):
${c.faq || "(FAQ dewa nai - dam/details jiggesh korle bolo team jogajog korbe)"}`;
}

/** Conversation er last message dekhe AI reply banay; autopilot ON hole pathiye dey */
export async function runInboxAgent(conversationId: string) {
  const conv = await prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: { company: true, account: true, messages: { orderBy: { createdAt: "desc" }, take: 12 } },
  });
  const history = [...conv.messages].reverse();
  const last = history[history.length - 1];
  if (!last || last.fromPage) return null; // shesh message amader - reply lagbe na

  const c = conv.company;
  // "stop / message diben na" -> AI chup, lead er number stop list e
  if (isStopMessage(last.text)) {
    const lead = conv.leadId ? await prisma.lead.findUnique({ where: { id: conv.leadId } }) : null;
    if (lead?.phone) await suppress(c.id, lead.phone, conv.platform);
    await prisma.conversation.update({ where: { id: conv.id }, data: { aiPaused: true, draft: "", needsHuman: true, summary: "Message bondho korte boleche" } });
    await createAlert(c.id, `stop:${conv.id}`, `${conv.participantName} message bondho korte boleche`, "AI reply bondho kora holo.");
    return null;
  }
  const ai = await chatJSON<InboxAI>(
    `Tumi ${c.name} er inbox assistant (Messenger/Instagram). Brand voice: ${c.brandVoice}.
Niyom:
- User je language e likhe (Bangla/Banglish/English) oi language e uttor dao. Chhoto, 1-4 line, friendly.
- Shudhu FAQ er tottho diye dam/process bolo. Na jana jinish banabe na - bolo "amader team apnake details janabe" ar needsHuman true.
- Agroho dekhale naturally phone number chao jate counsellor call korte pare.
- Rag/complaint/refund/legal hole needsHuman true.`,
    `${brief(c)}

Conversation (${conv.participantName}):
${history.map((m) => `${m.fromPage ? "Page" : "User"}: ${m.text}`).join("\n")}

JSON: {"reply":"...","needsHuman":false,"isLead":true/false,"name":"","phone":"","email":"","interest":"ki chay 1 line","summary":"conversation 1 line"}`,
    0.4
  );

  const reply = (ai.reply || "").trim();
  await prisma.conversation.update({
    where: { id: conv.id },
    data: { draft: reply, needsHuman: !!ai.needsHuman, summary: ai.summary || conv.summary },
  });

  // lead
  const contact = [ai.phone, ai.email].filter(Boolean).join(" / ");
  if (ai.isLead || contact) {
    const extId = `conv:${conv.id}`;
    const { lead, created } = await ingestLead(c.id, {
      name: ai.name || conv.participantName,
      contact,
      source: conv.platform === "FACEBOOK" ? "Messenger" : "Instagram DM",
      message: ai.interest || last.text,
      externalId: extId,
    });
    if (!conv.leadId) await prisma.conversation.update({ where: { id: conv.id }, data: { leadId: lead.id } });
    if (!created && contact && !lead.contact) {
      await prisma.lead.update({ where: { id: lead.id }, data: { contact, message: ai.interest || lead.message } });
      await scoreLead(lead.id).catch(() => {});
      if (lead.crmStatus !== "SENT") await pushToCrm(lead.id).catch(() => {});
    }
  }

  if (c.autopilot && !conv.aiPaused && !ai.needsHuman && reply) {
    await sendDm(conv.id, reply).catch(() => {});
  } else if (ai.needsHuman) {
    await createAlert(c.id, `human:${conv.id}:${last.id}`, `${conv.participantName}: manush er uttor dorkar`, last.text.slice(0, 300));
    await log(c.id, "Inbox", `${conv.participantName} er sathe manush kotha bola dorkar`);
  }
  return reply;
}

export async function sendDm(conversationId: string, text: string) {
  const conv = await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId }, include: { account: true } });
  const body = text.trim();
  if (!body) throw new Error("Message khali");
  try {
    const mid = await sendMessage(conv.account, conv.participantId, body);
    await prisma.message.create({ data: { conversationId, externalId: mid, fromPage: true, text: body, status: "SENT" } });
    await prisma.conversation.update({ where: { id: conversationId }, data: { draft: "", unread: false, lastMessageAt: new Date() } });
  } catch (e: any) {
    await log(conv.companyId, "Inbox", `DM jay nai (${conv.participantName}): ${e.message}`);
    throw e;
  }
}

// ---------------- Webhook theke message ----------------
type WebhookMessaging = {
  sender: { id: string };
  recipient: { id: string };
  timestamp?: number;
  message?: { mid: string; text?: string; is_echo?: boolean };
};

export async function handleWebhookMessaging(acc: SocialAccount, ev: WebhookMessaging) {
  if (!ev.message?.mid) return;
  const echo = !!ev.message.is_echo;
  const participantId = echo ? ev.recipient.id : ev.sender.id;
  if (echo) {
    // amader app pathale already save ache; na thakle manush Business Suite theke reply diyeche -> AI chup
    await new Promise((r) => setTimeout(r, 3000));
    const known = await prisma.message.findUnique({ where: { externalId: ev.message.mid } });
    if (known) return;
    await storeMessage(acc, { participantId, id: ev.message.mid, text: ev.message.text || "", fromPage: true });
    await prisma.conversation.updateMany({ where: { externalId: `${acc.id}:${participantId}` }, data: { aiPaused: true } });
    return;
  }
  const convId = await storeMessage(acc, {
    participantId, id: ev.message.mid, text: ev.message.text || "", fromPage: false,
    created: ev.timestamp ? new Date(ev.timestamp).toISOString() : undefined,
  });
  if (convId) await runInboxAgent(convId).catch((e) => log(acc.companyId, "Inbox", `AI reply fail: ${e.message}`));
}
