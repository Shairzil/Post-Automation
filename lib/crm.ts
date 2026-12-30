// Purono CRM theke lead ana (kauke message na pathiye) + CRM theke event ferot
import { prisma } from "./db";
import { HttpError } from "./auth";
import { normalizeContact, planCrmImport } from "./rules";
import { LEAD_STATUSES, addActivity } from "./growth";

async function plan(companyId: string, csv: string) {
  if (!csv.trim()) throw new HttpError(400, "CSV din");
  if (csv.length > 2_000_000) throw new HttpError(400, "CSV beshi boro - bhag kore din");
  const known = await prisma.lead.findMany({ where: { companyId }, select: { id: true, phone: true, email: true } });
  try { return planCrmImport(csv, known); } catch (e: any) { throw new HttpError(400, e.message); }
}

export async function previewImport(companyId: string, csv: string) {
  const p = await plan(companyId, csv);
  return {
    counts: { create: p.create.length, duplicate: p.duplicate.length, conflict: p.conflict.length, invalid: p.invalid.length },
    sample: p.create.slice(0, 10), conflict: p.conflict.slice(0, 20), invalid: p.invalid.slice(0, 20),
  };
}

export async function commitImport(companyId: string, csv: string) {
  const p = await plan(companyId, csv);
  const r = await prisma.lead.createMany({
    data: p.create.map((x) => ({
      companyId, name: x.name.slice(0, 120), phone: x.phone, email: x.email, contact: [x.phone, x.email].filter(Boolean).join(" / "),
      source: "CRM Import", status: x.status, message: x.note,
      // auto follow-up, auto call, CRM e ferot - kichui hobe na
      autoStep: 99, lastAiCall: new Date(), crmStatus: "SENT",
    })),
  });
  return { created: r.count, skipped: p.duplicate.length + p.conflict.length + p.invalid.length };
}

/** CRM er event: {eventId, event, phone|email|leadId, status?, amount?} */
export async function crmEvent(companyId: string, e: any) {
  const eventId = String(e?.eventId || "").slice(0, 100);
  const event = String(e?.event || "");
  if (!eventId || !event) throw new HttpError(400, "eventId ar event lagbe");
  const phone = e.phone ? normalizeContact(String(e.phone)) : "";
  const email = String(e.email || "").toLowerCase().trim();
  const lead = e.leadId
    ? await prisma.lead.findFirst({ where: { id: String(e.leadId), companyId } })
    : phone || email
      ? await prisma.lead.findFirst({ where: { companyId, OR: [...(phone ? [{ phone }] : []), ...(email ? [{ email }] : [])] } })
      : null;
  if (!lead) throw new HttpError(404, "Lead pawa jay nai");
  try {
    await prisma.crmEvent.create({ data: { companyId, eventId } });
  } catch (x: any) {
    if (x?.code === "P2002") return { duplicate: true };
    throw x;
  }
  const amount = Math.max(0, Number(e.amount) || 0);
  const data: Record<string, unknown> = {};
  if (event === "payment.settled") Object.assign(data, { status: "CONVERTED", saleValue: lead.saleValue + amount, soldAt: lead.soldAt || new Date() });
  else if (event === "payment.refunded") data.saleValue = Math.max(0, lead.saleValue - amount);
  else if (event === "appointment.booked" || event === "appointment.attended") { if (lead.status === "NEW" || lead.status === "CONTACTED") data.status = "INTERESTED"; }
  else if (event === "lead.status" && (LEAD_STATUSES as readonly string[]).includes(e.status)) data.status = e.status;
  else if (event !== "file.opened" && event !== "lead.qualified") throw new HttpError(400, "Ochena event");
  if (Object.keys(data).length) await prisma.lead.update({ where: { id: lead.id }, data });
  await addActivity(companyId, lead.id, { type: "STATUS", outcome: `CRM: ${event}`, note: amount ? `Amount ${amount}` : "", by: "CRM" });
  return { ok: true };
}
