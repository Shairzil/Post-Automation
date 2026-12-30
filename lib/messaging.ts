// Lead/customer ke SMS ba WhatsApp pathano (follow-up, review, referral, offer)
//  - WhatsApp: Meta WhatsApp Cloud API (phone number id + token). 24 ghontar baire
//    business theke prothom message dite approved template lage (waTemplate).
//  - SMS: jekono BD SMS gateway er URL, {to} ar {msg} placeholder diye. Jemon:
//    https://bulksmsbd.net/api/smsapi?api_key=XXX&type=text&number={to}&senderid=YYY&message={msg}
import type { Company } from "@prisma/client";
import { isSuppressed } from "./control";

const GV = process.env.META_GRAPH_VERSION || "v23.0";

/** Text theke prothom phone number (BD hole 8801XXXXXXXXX format e) */
export function extractPhone(text: string) {
  const m = String(text || "").replace(/[\s\-()]/g, "").match(/\+?\d{10,15}/);
  return m ? normalizePhone(m[0]) : "";
}

export function extractEmail(text: string) {
  const m = String(text || "").match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  return m ? m[0].toLowerCase() : "";
}

export function normalizePhone(p: string) {
  let d = String(p || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("01")) d = "88" + d; // 017xxxxxxxx -> 88017xxxxxxxx
  if (d.length === 10 && d.startsWith("1")) d = "880" + d;
  return d;
}

/** Phone e click korle WhatsApp khole (manual) */
export function waLink(phone: string, text = "") {
  const p = normalizePhone(phone);
  return p ? `https://wa.me/${p}${text ? `?text=${encodeURIComponent(text)}` : ""}` : "";
}

export function channels(c: Company) {
  return { whatsapp: !!(c.waPhoneId && c.waToken), sms: !!(c.smsApiUrl || process.env.SMS_API_URL) };
}

export function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? vars[k] : `{${k}}`));
}

export async function sendSms(c: Company, to: string, msg: string) {
  const tpl = c.smsApiUrl || process.env.SMS_API_URL || "";
  if (!tpl) throw new Error("SMS gateway URL deya nai (Settings)");
  const phone = normalizePhone(to);
  if (!phone) throw new Error("Phone number nai");
  const url = tpl.replace("{to}", encodeURIComponent(phone)).replace("{msg}", encodeURIComponent(msg));
  const res = await fetch(url, { method: "GET" });
  const body = await res.text();
  if (!res.ok) throw new Error(`SMS gateway ${res.status}: ${body.slice(0, 150)}`);
  // onek gateway 200 dey kintu body te error lekhe
  if (/error|invalid|insufficient|failed/i.test(body) && !/success|sent|accepted|"?code"?\s*:\s*"?(200|202)/i.test(body)) {
    throw new Error(`SMS gateway: ${body.slice(0, 150)}`);
  }
  return body.slice(0, 200);
}

export async function sendWhatsApp(c: Company, to: string, msg: string, name = "") {
  if (!c.waPhoneId || !c.waToken) throw new Error("WhatsApp Cloud API set kora nai (Settings)");
  const phone = normalizePhone(to);
  if (!phone) throw new Error("Phone number nai");
  const payload: Record<string, unknown> = c.waTemplate
    ? {
        messaging_product: "whatsapp",
        to: phone,
        type: "template",
        template: {
          name: c.waTemplate,
          language: { code: c.waLang || "en" },
          // template e {{1}} = nam, {{2}} = message (template e jemon thake)
          components: [{ type: "body", parameters: [{ type: "text", text: name || "there" }, { type: "text", text: msg.slice(0, 1000) }] }],
        },
      }
    : { messaging_product: "whatsapp", to: phone, type: "text", text: { body: msg.slice(0, 4000) } };
  const res = await fetch(`https://graph.facebook.com/${GV}/${c.waPhoneId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.waToken}` },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`WhatsApp: ${data?.error?.message || res.status}`);
  return data?.messages?.[0]?.id || "sent";
}

/** WhatsApp thakle WhatsApp, na thakle SMS. Kon channel e gelo seta return kore. */
export async function sendToContact(c: Company, phone: string, msg: string, name = "", prefer: "auto" | "WHATSAPP" | "SMS" = "auto") {
  // stop list e thakle kono channel e e jabe na
  if (await isSuppressed(c.id, phone)) throw new Error("Ei number stop list e ache (opt-out) - message pathano hoy nai");
  const ch = channels(c);
  const errors: string[] = [];
  const order = prefer === "SMS" ? ["SMS", "WHATSAPP"] : ["WHATSAPP", "SMS"];
  for (const k of order) {
    try {
      if (k === "WHATSAPP" && ch.whatsapp) { await sendWhatsApp(c, phone, msg, name); return "WHATSAPP"; }
      if (k === "SMS" && ch.sms) { await sendSms(c, phone, msg); return "SMS"; }
    } catch (e: any) {
      errors.push(e.message);
    }
  }
  throw new Error(errors.join(" | ") || "WhatsApp ba SMS kono tai set kora nai (Settings)");
}
