// Email marketing: SMTP diye newsletter / offer pathano, open-click track, unsubscribe
import nodemailer from "nodemailer";
import { createHmac } from "crypto";
import type { Company } from "@prisma/client";
import { prisma } from "./db";
import { chatJSON } from "./ai";
import { log } from "./agents";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const secret = () => process.env.APP_SECRET || process.env.META_APP_SECRET || "haeli-x-email";

/** Unsubscribe/track link er jonno sign kora token (keu onner email bondho korte parbe na) */
export function sign(v: string) {
  return createHmac("sha256", secret()).update(v).digest("hex").slice(0, 16);
}

export function emailOn(c: Company) {
  return !!(c.smtpHost && c.smtpUser && c.smtpPass);
}

function transport(c: Company) {
  if (!emailOn(c)) throw new Error("SMTP set kora nai (Settings → Email)");
  return nodemailer.createTransport({
    host: c.smtpHost,
    port: c.smtpPort || 587,
    secure: (c.smtpPort || 587) === 465,
    auth: { user: c.smtpUser, pass: c.smtpPass },
  });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);

/** Simple text -> HTML: line break, **bold**, link, button "[Button text](url)" */
export function toHtml(c: Company, text: string, opts: { campaignId?: string; leadId?: string } = {}) {
  const color = (c.brandColors.match(/#[0-9a-fA-F]{6}/) || ["#8cc21f"])[0];
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  const btnText = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 150 ? "#0b0d10" : "#ffffff";
  const track = (url: string) =>
    opts.campaignId && opts.leadId
      ? `${appUrl()}/api/public/email/click/${opts.campaignId}/${opts.leadId}/${sign(opts.campaignId + opts.leadId)}?u=${encodeURIComponent(url)}`
      : url;
  let html = esc(text)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) =>
      `<a href="${track(u)}" style="display:inline-block;background:${color};color:${btnText};padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">${t}</a>`)
    .replace(/(^|\s)(https?:\/\/[^\s<]+)/g, (_, sp, u) => `${sp}<a href="${track(u)}">${u}</a>`)
    .replace(/\n/g, "<br>");
  const unsub = opts.leadId ? `${appUrl()}/api/public/email/unsub/${opts.leadId}/${sign(opts.leadId)}` : "";
  const pixel = opts.campaignId && opts.leadId
    ? `<img src="${appUrl()}/api/public/email/open/${opts.campaignId}/${opts.leadId}/${sign(opts.campaignId + opts.leadId)}" width="1" height="1" alt="">` : "";
  return `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#222;max-width:600px;margin:auto;padding:20px">
<div style="font-weight:800;font-size:18px;margin-bottom:16px">${esc(c.name)}</div>${html}
<hr style="border:0;border-top:1px solid #eee;margin:24px 0"><div style="font-size:12px;color:#888">${esc(c.name)}${c.website ? ` · ${esc(c.website)}` : ""}${unsub ? `<br><a href="${unsub}" style="color:#888">Unsubscribe</a>` : ""}</div>${pixel}</div>`;
}

export async function sendEmail(c: Company, to: string, subject: string, text: string, opts: { campaignId?: string; leadId?: string } = {}) {
  const t = transport(c);
  const unsub = opts.leadId ? `${appUrl()}/api/public/email/unsub/${opts.leadId}/${sign(opts.leadId)}` : "";
  await t.sendMail({
    from: c.emailFrom || `${c.name} <${c.smtpUser}>`,
    to,
    subject,
    text: text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "$1: $2") + (unsub ? `\n\nUnsubscribe: ${unsub}` : ""),
    html: toHtml(c, text, opts),
    headers: unsub ? { "List-Unsubscribe": `<${unsub}>` } : undefined,
  });
}

export async function testSmtp(c: Company, to: string) {
  await transport(c).verify();
  await sendEmail(c, to, `${c.name}: Haeli-X email test`, "Email setup thik ache ✅");
}

const AUDIENCE: Record<string, object> = {
  ALL: {},
  CUSTOMERS: { status: "CONVERTED" },
  OPEN: { status: { in: ["NEW", "CONTACTED", "INTERESTED"] } },
  HOT: { temperature: "HOT", status: { not: "LOST" } },
};

export function audienceWhere(companyId: string, audience: string) {
  return { companyId, email: { not: "" }, emailOptOut: false, ...(AUDIENCE[audience] || {}) };
}

export async function writeEmail(companyId: string, goal: string, audience: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const r = await chatJSON<{ subject: string; body: string }>(
    "Tumi ekjon email marketer. Chhoto, personal, ekta-i CTA. Spam word (FREE!!!, urgent!!!) na. FAQ te je tottho nai ta banabe na.",
    `Company: ${c.name}\nOffer: ${c.offer}\nFAQ: ${c.faq || "-"}\nBrand voice: ${c.brandVoice}\nLanguage: ${c.language}
Kader jonno: ${audience === "CUSTOMERS" ? "purono customer" : audience === "HOT" ? "agrohi lead" : "lead ar customer"}
Uddeshyo: ${goal}
{name} placeholder use koro. Button dite chaile [Button lekha](https://link) format. **bold** cholbe.
JSON: {"subject":"40-60 character","body":"120-200 shobdo"}`,
    0.6
  );
  return { subject: String(r.subject || "").slice(0, 150), body: String(r.body || "") };
}

/** Background e campaign pathay (gateway limit er jonno dhire) */
export async function sendCampaign(campaignId: string) {
  const camp = await prisma.emailCampaign.findUniqueOrThrow({ where: { id: campaignId }, include: { company: true } });
  const c = camp.company;
  const leads = await prisma.lead.findMany({ where: audienceWhere(c.id, camp.audience), take: 5000 });
  await prisma.emailCampaign.update({ where: { id: camp.id }, data: { status: "SENDING" } });
  let sent = 0, failed = 0;
  for (const l of leads) {
    const vars = { name: l.name.split(" ")[0] || "", company: c.name };
    const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => (vars as Record<string, string>)[k] ?? m);
    try {
      await sendEmail(c, l.email, fill(camp.subject), fill(camp.body), { campaignId: camp.id, leadId: l.id });
      sent++;
    } catch {
      failed++;
    }
    if ((sent + failed) % 20 === 0) await prisma.emailCampaign.update({ where: { id: camp.id }, data: { sent, failed } });
    await new Promise((r) => setTimeout(r, 400));
  }
  await prisma.emailCampaign.update({ where: { id: camp.id }, data: { status: "SENT", sent, failed, sentAt: new Date() } });
  await log(c.id, "Email", `"${camp.subject}" - ${sent} ta gese, ${failed} ta fail`);
}
