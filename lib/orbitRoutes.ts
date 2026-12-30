// Control layer er API (route.ts er router e jog hoy)
import { createHmac, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { HttpError } from "./auth";
import { approveRelease, budgetStatus, buildRelease, createAlert, releaseView, revokeRelease, suppress } from "./control";
import { book, createSlots, openSlots } from "./booking";
import { addManualSample, aeoView, draftAnswer, runAeoSample } from "./aeo";
import { commitImport, crmEvent, previewImport } from "./crm";
import { ask, runAction } from "./command";
import { dhakaDate, monthOf, monthRange } from "./rules";

type Ctx = { req: Request; params: Record<string, string>; body: any; url: URL };
type AuthCtx = Ctx & { user: any; cid: string };
type Add = (method: string, pattern: string, h: (c: Ctx) => Promise<unknown>) => void;
type Auth = (method: string, pattern: string, h: (c: AuthCtx) => Promise<unknown>) => void;

const OFFERS = ["BUSINESS", "ENTERPRISE", "AGENCY", "ENTREPRENEUR", "MANAGED", "WHITE_LABEL", "CUSTOM", "PERFORMANCE"];
const BILLING = ["MONTHLY", "ANNUAL", "PERPETUAL", "MANAGED"];
const LEVELS = ["VIEWER", "EDITOR", "MANAGER"];

export function registerOrbit(add: Add, auth: Auth) {
  // ---------- settings, budget, stop list, alert, audit ----------
  auth("PATCH", "orbit/settings", async ({ cid, body }) => {
    const data: Record<string, unknown> = {};
    for (const f of ["requireRelease", "memberCanPublish", "alertEmail", "bookingOn", "bookingReminder"]) if (typeof body[f] === "boolean") data[f] = body[f];
    if (body.adSpendCap !== undefined) {
      const n = Number(body.adSpendCap);
      if (!Number.isFinite(n) || n < 0) throw new HttpError(400, "Limit thik number din");
      data.adSpendCap = n;
    }
    if (typeof body.whiteLabelName === "string") data.whiteLabelName = body.whiteLabelName.trim().slice(0, 30);
    await prisma.company.update({ where: { id: cid }, data });
    return { ok: true };
  });
  auth("GET", "budget", async ({ cid }) => budgetStatus(cid));
  auth("GET", "suppressions", async ({ cid }) => prisma.suppression.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 500 }));
  auth("POST", "suppressions", async ({ cid, body }) => ({ contact: await suppress(cid, String(body.contact || ""), "MANUAL") }));
  auth("DELETE", "suppressions/:id", async ({ cid, params }) => {
    await prisma.suppression.deleteMany({ where: { id: params.id, companyId: cid } });
    return { ok: true };
  });
  auth("GET", "alerts", async ({ cid }) => ({
    alerts: await prisma.alert.findMany({ where: { companyId: cid, status: "OPEN" }, orderBy: { createdAt: "desc" }, take: 100 }),
    audit: await prisma.auditEvent.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" }, take: 100 }),
    unsure: await prisma.post.findMany({ where: { companyId: cid, status: "UNKNOWN" }, orderBy: { claimedAt: "desc" } }),
  }));
  auth("POST", "alerts/:id/done", async ({ cid, params }) => {
    await prisma.alert.updateMany({ where: { id: params.id, companyId: cid }, data: { status: "DONE" } });
    return { ok: true };
  });
  // "gese kina jani na" post: manush page dekhe bole dey
  auth("POST", "posts/:id/verify", async ({ cid, params, body }) => {
    const data = body.posted ? { status: "PUBLISHED", publishedAt: new Date(), error: "" } : { status: "DRAFT", error: "" };
    const r = await prisma.post.updateMany({ where: { id: params.id, companyId: cid, status: "UNKNOWN" }, data });
    if (!r.count) throw new HttpError(409, "Ei post jachai er obosthay nai");
    return { ok: true };
  });

  // ---------- mash er approval ----------
  auth("GET", "releases", async ({ cid }) => prisma.release.findMany({ where: { companyId: cid, status: { not: "SUPERSEDED" } }, orderBy: { createdAt: "desc" }, take: 20 }));
  auth("POST", "releases", async ({ cid, body }) => {
    const month = String(body.month || monthOf(new Date()));
    try { monthRange(month); } catch (e: any) { throw new HttpError(400, e.message); }
    return buildRelease(cid, month, Math.max(0, Number(body.adBudgetCap) || 0));
  });
  auth("GET", "releases/:id", async ({ cid, params }) => releaseView(cid, params.id));
  auth("POST", "releases/:id/approve", async ({ cid, params, user }) => approveRelease(cid, params.id, user.name));
  auth("POST", "releases/:id/revoke", async ({ cid, params }) => revokeRelease(cid, params.id));

  // ---------- booking ----------
  auth("GET", "booking", async ({ cid, user }) => ({
    key: user.company.publicKey, on: user.company.bookingOn, reminder: user.company.bookingReminder,
    slots: await prisma.slot.findMany({ where: { companyId: cid, startAt: { gt: new Date(Date.now() - 7 * 86400_000) } }, orderBy: { startAt: "asc" }, take: 200, include: { bookings: true } }),
  }));
  auth("POST", "booking/slots", async ({ cid, body }) => createSlots(cid, body));
  auth("DELETE", "booking/slots/:id", async ({ cid, params }) => {
    const r = await prisma.slot.deleteMany({ where: { id: params.id, companyId: cid, bookings: { none: { status: "BOOKED" } } } });
    if (!r.count) throw new HttpError(400, "Booking ache - age cancel korun");
    return { ok: true };
  });
  auth("PATCH", "booking/:id", async ({ cid, params, body }) => {
    if (!["BOOKED", "ATTENDED", "NO_SHOW", "CANCELLED"].includes(body.status)) throw new HttpError(400, "Bhul status");
    await prisma.booking.updateMany({ where: { id: params.id, companyId: cid }, data: { status: body.status } });
    return { ok: true };
  });
  const bookingCompany = async (key: string) => {
    const c = await prisma.company.findUnique({ where: { publicKey: key } });
    if (!c || !c.bookingOn) throw new HttpError(404, "Booking bondho");
    return c;
  };
  add("GET", "public/book/:key", async ({ params }) => {
    const c = await bookingCompany(params.key);
    return { company: c.name, slots: await openSlots(c.id) };
  });
  add("POST", "public/book/:key", async ({ params, body }) => {
    const c = await bookingCompany(params.key);
    if (body.website) return { ok: true }; // bot honeypot
    const phone = String(body.phone || "");
    const upcoming = await prisma.booking.count({ where: { companyId: c.id, createdAt: { gt: new Date(Date.now() - 3600_000) } } });
    if (upcoming >= 60) throw new HttpError(429, "Ektu por abar cheshta korun");
    return book(c.id, String(body.slotId || ""), String(body.name || ""), phone);
  });

  // ---------- AEO / GEO ----------
  auth("GET", "aeo", async ({ cid }) => aeoView(cid));
  auth("POST", "aeo/questions", async ({ cid, body }) => {
    const question = String(body.question || "").trim().slice(0, 300);
    if (!question) throw new HttpError(400, "Proshno likhun");
    return prisma.aeoQuestion.create({ data: { companyId: cid, question } });
  });
  auth("DELETE", "aeo/questions/:id", async ({ cid, params }) => {
    await prisma.aeoSample.deleteMany({ where: { companyId: cid, questionId: params.id } });
    await prisma.aeoQuestion.deleteMany({ where: { id: params.id, companyId: cid } });
    return { ok: true };
  });
  auth("POST", "aeo/run", async ({ cid }) => runAeoSample(cid));
  auth("POST", "aeo/manual", async ({ cid, body }) => addManualSample(cid, String(body.questionId || ""), String(body.engine || ""), String(body.answer || "")));
  auth("POST", "aeo/questions/:id/draft", async ({ cid, params }) => draftAnswer(cid, params.id));

  // ---------- CRM import + CRM event ----------
  auth("POST", "crm-import/preview", async ({ cid, body }) => previewImport(cid, String(body.csv || "")));
  auth("POST", "crm-import/commit", async ({ cid, body }) => commitImport(cid, String(body.csv || "")));
  add("POST", "webhooks/crm/:key", async ({ req, params }) => {
    const c = await prisma.company.findUnique({ where: { publicKey: params.key } });
    if (!c || !c.crmWebhookSecret) throw new HttpError(401, "Settings e CRM secret din");
    const raw = await req.text();
    const a = Buffer.from(req.headers.get("x-hx-signature") || "");
    const b = Buffer.from(createHmac("sha256", c.crmWebhookSecret).update(raw).digest("hex"));
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, "Bad signature");
    let e: any;
    try { e = JSON.parse(raw); } catch { throw new HttpError(400, "Bad JSON"); }
    return crmEvent(c.id, e);
  });

  // ---------- command panel ----------
  auth("POST", "command", async ({ cid, body }) => ask(cid, String(body.text || "")));
  auth("POST", "command/run", async ({ cid, body, user }) => runAction(cid, String(body.action || ""), body.args, user.name));

  // ---------- agency / group ----------
  auth("GET", "access", async ({ cid, user }) => {
    const grants = await prisma.access.findMany({ where: { companyId: cid, revokedAt: null } });
    const users = await prisma.user.findMany({ where: { id: { in: grants.map((g) => g.userId) } }, select: { id: true, name: true, email: true } });
    return {
      grants: grants.map((g) => ({ ...g, user: users.find((u) => u.id === g.userId) })),
      mine: await myCompanies(user),
    };
  });
  auth("POST", "access", async ({ cid, body }) => {
    const email = String(body.email || "").toLowerCase().trim();
    const level = String(body.level || "");
    if (!LEVELS.includes(level)) throw new HttpError(400, "Level select korun");
    const u = await prisma.user.findUnique({ where: { email } });
    if (!u) throw new HttpError(404, "Ei email e kono account nai - age tader register korte bolun");
    if (u.companyId === cid) throw new HttpError(400, "Se to ei company r e member");
    const days = Number(body.days) || 0;
    const data = { level, expiresAt: days > 0 ? new Date(Date.now() + days * 86400_000) : null, revokedAt: null };
    await prisma.access.upsert({ where: { companyId_userId: { companyId: cid, userId: u.id } }, update: data, create: { companyId: cid, userId: u.id, ...data } });
    await createAlert(cid, `access:${u.id}:${Date.now()}`, "Notun access dewa holo", `${email} - ${level}`);
    return { ok: true };
  });
  auth("DELETE", "access/:id", async ({ cid, params }) => {
    await prisma.access.updateMany({ where: { id: params.id, companyId: cid }, data: { revokedAt: new Date() } });
    return { ok: true };
  });
  auth("POST", "access/switch", async ({ req, body, user }) => {
    const target = String(body.companyId || "");
    const allowed = (await myCompanies(user)).some((c) => c.id === target);
    if (!allowed) throw new HttpError(403, "Access nai");
    const token = (req.headers.get("cookie") || "").match(/(?:^|;\s*)hx_session=([^;]+)/)?.[1] || "";
    await prisma.session.updateMany({ where: { token, userId: user.id }, data: { activeCompanyId: target } });
    return { ok: true };
  });
  // group report: shudhu jog-fol, kono lead er tottho na
  auth("GET", "group-report", async ({ user }) => {
    const list = await myCompanies(user);
    const month = monthOf(new Date());
    const { from, to } = monthRange(month);
    const range = { gte: from, lt: to };
    const rows = [];
    for (const c of list) {
      const [leads, sales, posts, daily] = await Promise.all([
        prisma.lead.count({ where: { companyId: c.id, createdAt: range, source: { not: "CRM Import" } } }),
        prisma.lead.aggregate({ where: { companyId: c.id, soldAt: range }, _count: { _all: true }, _sum: { saleValue: true } }),
        prisma.post.count({ where: { companyId: c.id, status: "PUBLISHED", publishedAt: range } }),
        prisma.adDaily.findMany({ where: { companyId: c.id, date: { startsWith: dhakaDate(new Date()).slice(0, 7) } }, select: { spend: true } }),
      ]);
      rows.push({ company: c.name, currency: c.currency, leads, sales: sales._count._all, revenue: sales._sum.saleValue || 0, posts, adSpend: daily.reduce((t, d) => t + d.spend, 0) });
    }
    return { month, rows };
  });
  auth("GET", "contracts", async ({ cid }) => prisma.contract.findMany({ where: { companyId: cid }, orderBy: { createdAt: "desc" } }));
  auth("POST", "contracts", async ({ cid, body }) => {
    if (!String(body.clientName || "").trim() || !OFFERS.includes(body.offer) || !BILLING.includes(body.billing)) throw new HttpError(400, "Client, offer ar billing din");
    return prisma.contract.create({
      data: {
        companyId: cid, clientName: String(body.clientName).trim().slice(0, 120), offer: body.offer, billing: body.billing,
        price: Math.max(0, Number(body.price) || 0), currency: String(body.currency || "BDT").slice(0, 5),
        endsAt: body.endsAt ? new Date(body.endsAt) : null, notes: String(body.notes || "").slice(0, 1000),
      },
    });
  });
  auth("DELETE", "contracts/:id", async ({ cid, params }) => {
    await prisma.contract.deleteMany({ where: { id: params.id, companyId: cid } });
    return { ok: true };
  });
}

/** User er nijer company + joto company te access ache */
export async function myCompanies(user: { id: string; homeCompanyId?: string; companyId: string }) {
  const home = user.homeCompanyId || user.companyId;
  const grants = await prisma.access.findMany({ where: { userId: user.id, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
  return prisma.company.findMany({ where: { id: { in: [home, ...grants.map((g) => g.companyId)] } }, select: { id: true, name: true, currency: true } });
}
