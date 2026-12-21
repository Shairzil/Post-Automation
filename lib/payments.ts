// Online payment: SSLCommerz (bKash, Nagad, Rocket, card, net banking ek sathe)
// Sandbox: developer.sslcommerz.com theke free test store. Live: SSLCommerz merchant account.
// Flow: payment link (/api/public/pay/<id>) -> SSLCommerz page -> success/IPN -> validator API diye nishchit -> PAID
import type { Company, Payment } from "@prisma/client";
import { prisma } from "./db";
import { log } from "./agents";
import { addActivity, updateLead } from "./growth";
import { ingestLead } from "./leads";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
const host = (c: Company) => (c.sslLive ? "https://securepay.sslcommerz.com" : "https://sandbox.sslcommerz.com");

export function paymentsOn(c: Company) {
  return !!(c.sslStoreId && c.sslStorePass);
}

export function payLink(p: Pick<Payment, "id">) {
  return `${appUrl()}/api/public/pay/${p.id}`;
}

export async function createPayment(
  companyId: string,
  i: { amount: number; purpose: string; leadId?: string; name?: string; phone?: string; email?: string; productId?: string }
) {
  if (!(i.amount > 0)) throw new Error("Thik amount din");
  let { name = "", phone = "", email = "" } = i;
  if (i.leadId) {
    const l = await prisma.lead.findFirstOrThrow({ where: { id: i.leadId, companyId } });
    name ||= l.name; phone ||= l.phone; email ||= l.email;
  }
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  return prisma.payment.create({
    data: {
      companyId, leadId: i.leadId, productId: i.productId, name, phone, email,
      purpose: i.purpose.slice(0, 200), amount: Math.round(i.amount * 100) / 100, currency: c.currency || "BDT",
    },
  });
}

/** Link e click korle: SSLCommerz session banay, gateway URL return kore */
export async function startSession(paymentId: string) {
  const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { company: true } });
  if (p.status === "PAID") throw new Error("Ei payment already hoye geche ✓");
  const c = p.company;
  if (!paymentsOn(c)) throw new Error("Ei company te online payment chalu nai");
  const back = `${appUrl()}/api/public/pay/${p.id}`;
  const form = new URLSearchParams({
    store_id: c.sslStoreId,
    store_passwd: c.sslStorePass,
    total_amount: p.amount.toFixed(2),
    currency: p.currency || "BDT",
    tran_id: `${p.id}-${Date.now().toString(36)}`,
    success_url: `${back}/success`,
    fail_url: `${back}/fail`,
    cancel_url: `${back}/cancel`,
    ipn_url: `${back}/ipn`,
    cus_name: p.name || "Customer",
    cus_email: p.email || "customer@example.com",
    cus_phone: p.phone || "01700000000",
    cus_add1: "Dhaka",
    cus_city: "Dhaka",
    cus_country: "Bangladesh",
    shipping_method: "NO",
    product_name: (p.purpose || c.name).slice(0, 100),
    product_category: "Service",
    product_profile: "general",
    value_a: p.id,
  });
  const res = await fetch(`${host(c)}/gwprocess/v4/api.php`, { method: "POST", body: form });
  const data = await res.json().catch(() => ({}));
  if (data.status !== "SUCCESS" || !data.GatewayPageURL) throw new Error(`SSLCommerz: ${data.failedreason || "session hoy nai"}`);
  await prisma.payment.update({ where: { id: p.id }, data: { gatewayUrl: data.GatewayPageURL } });
  return data.GatewayPageURL as string;
}

/** Success ba IPN: val_id diye SSLCommerz er kache abar check (fake success atkanor jonno) */
export async function confirmPayment(paymentId: string, valId: string) {
  const p = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId }, include: { company: true } });
  if (p.status === "PAID") return p;
  const c = p.company;
  const u = new URL(`${host(c)}/validator/api/validationserverAPI.php`);
  u.searchParams.set("val_id", valId);
  u.searchParams.set("store_id", c.sslStoreId);
  u.searchParams.set("store_passwd", c.sslStorePass);
  u.searchParams.set("format", "json");
  const v = await (await fetch(u)).json().catch(() => ({}));
  const ok = (v.status === "VALID" || v.status === "VALIDATED") && String(v.value_a || "") === p.id && Number(v.amount) >= p.amount - 0.01;
  if (!ok) {
    await prisma.payment.update({ where: { id: p.id }, data: { status: "FAILED", valId } });
    await log(c.id, "Payment", `Payment jachai hoy nai (${p.purpose})`);
    return null;
  }
  const paid = await prisma.payment.update({
    where: { id: p.id },
    data: { status: "PAID", valId, cardType: String(v.card_type || ""), paidAt: new Date() },
  });
  await log(c.id, "Payment", `Taka paoa geche: ${p.amount} ${p.currency} - ${p.name} (${p.purpose})`);
  if (p.leadId) {
    const lead = await prisma.lead.findUnique({ where: { id: p.leadId } });
    if (lead && lead.status !== "CONVERTED") {
      await updateLead(c.id, lead.id, { status: "CONVERTED", saleValue: p.amount }, "Online payment");
    } else if (lead) {
      await prisma.lead.update({ where: { id: lead.id }, data: { saleValue: lead.saleValue + p.amount } });
    }
    await addActivity(c.id, p.leadId, { type: "PAYMENT", outcome: `PAID ${p.amount} ${p.currency}`, note: `${p.purpose} · ${v.card_type || ""}`, by: "SSLCommerz" });
  }
  return paid;
}

export async function markPayment(paymentId: string, status: "FAILED" | "CANCELLED") {
  await prisma.payment.updateMany({ where: { id: paymentId, status: "PENDING" }, data: { status } });
}

/** Online dokan: order -> lead + payment */
export async function placeOrder(companyKey: string, b: Record<string, string>) {
  const c = await prisma.company.findUnique({ where: { publicKey: companyKey } });
  if (!c) throw new Error("Dokan pawa jay nai");
  const product = await prisma.product.findFirst({ where: { id: String(b.productId || ""), companyId: c.id, active: true } });
  if (!product) throw new Error("Product pawa jay nai");
  const qty = Math.max(1, Math.min(20, Math.round(Number(b.qty) || 1)));
  const name = String(b.name || "").trim().slice(0, 100);
  const phone = String(b.phone || "").trim().slice(0, 20);
  if (!name || phone.replace(/\D/g, "").length < 10) throw new Error("Nam ar thik phone number din");
  const { lead } = await ingestLead(c.id, {
    name, contact: [phone, b.email].filter(Boolean).join(" / "), phone, email: b.email || "",
    source: "Online Shop", message: `Order: ${product.name} x${qty}${b.address ? ` · ${b.address}` : ""}${b.note ? ` · ${b.note}` : ""}`,
    fields: { product: product.name, qty: String(qty), address: b.address || "", note: b.note || "" },
    refBy: b.ref || "",
    utm: { source: b.utm_source, medium: b.utm_medium, campaign: b.utm_campaign, content: b.utm_content },
  });
  const pay = await createPayment(c.id, {
    amount: product.price * qty, purpose: `${product.name} x${qty}`, leadId: lead.id, productId: product.id, name, phone, email: b.email,
  });
  if (!paymentsOn(c)) return { paymentId: pay.id, payUrl: "", message: "Order hoyeche! Amra phone e jogajog kore payment er bebostha korbo." };
  return { paymentId: pay.id, payUrl: payLink(pay), message: "" };
}

/** Browser ke dekhano chhoto HTML page */
export function resultPage(title: string, text: string, ok: boolean) {
  const color = ok ? "#b6f23c" : "#ff6b6b";
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#0b0d10;color:#e8ebf0;font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center">
<div style="text-align:center;padding:30px;max-width:420px"><div style="font-size:56px;color:${color}">${ok ? "✓" : "✕"}</div>
<h1 style="font-size:22px">${title}</h1><p style="color:#b8bfcb">${text}</p></div></body></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}
