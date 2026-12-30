// Appointment booking: slot toiri, public page theke book, reminder
import { prisma } from "./db";
import { HttpError } from "./auth";
import { sendToContact } from "./messaging";
import { ingestLead } from "./leads";
import { createAlert } from "./control";
import { TZ_OFFSET_MS, normalizeContact } from "./rules";

const nice = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short" });

export async function createSlots(companyId: string, i: { from: string; to: string; times: string; minutes: number; capacity: number; skipFriday?: boolean }) {
  const times = String(i.times || "").split(",").map((t) => t.trim()).filter((t) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t));
  const from = Date.parse(i.from), to = Date.parse(i.to || i.from);
  if (!times.length || isNaN(from) || isNaN(to) || to < from) throw new HttpError(400, "Date ar time thik din (jemon 11:00, 15:30)");
  if ((to - from) / 86400_000 > 62) throw new HttpError(400, "Ekbare 2 mash er beshi na");
  const data: { companyId: string; startAt: Date; minutes: number; capacity: number }[] = [];
  for (let day = from; day <= to; day += 86400_000) {
    if (i.skipFriday && new Date(day).getUTCDay() === 5) continue;
    for (const t of times) {
      const [h, m] = t.split(":").map(Number);
      const startAt = new Date(day + h * 3600_000 + m * 60_000 - TZ_OFFSET_MS);
      if (startAt.getTime() > Date.now()) {
        data.push({ companyId, startAt, minutes: Math.min(240, Math.max(10, Number(i.minutes) || 30)), capacity: Math.min(50, Math.max(1, Number(i.capacity) || 1)) });
      }
    }
  }
  const r = await prisma.slot.createMany({ data, skipDuplicates: true });
  return { created: r.count };
}

const active = { status: { in: ["BOOKED", "ATTENDED", "NO_SHOW"] } };

export async function openSlots(companyId: string) {
  const slots = await prisma.slot.findMany({
    where: { companyId, startAt: { gt: new Date() } }, orderBy: { startAt: "asc" }, take: 200,
    include: { _count: { select: { bookings: { where: active } } } },
  });
  return slots.filter((s) => s._count.bookings < s.capacity).map((s) => ({ id: s.id, startAt: s.startAt, minutes: s.minutes, label: nice(s.startAt) }));
}

/** Shesh seat duijon ek shathe chaileo ekjon e pabe (row lock) */
export async function book(companyId: string, slotId: string, name: string, phone: string) {
  const p = normalizeContact(phone);
  if (!name.trim() || p.length < 10 || p.length > 15 || p.includes("@")) throw new HttpError(400, "Nam ar thik phone number din");
  const booking = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Slot" WHERE id = ${slotId} FOR UPDATE`;
    const slot = await tx.slot.findFirst({ where: { id: slotId, companyId, startAt: { gt: new Date() } }, include: { bookings: true } });
    if (!slot) throw new HttpError(404, "Ei somoy ar nai");
    const mine = slot.bookings.find((b) => b.phone === p);
    if (mine && mine.status !== "CANCELLED") return { ...mine, startAt: slot.startAt, fresh: false };
    if (slot.bookings.filter((b) => b.status !== "CANCELLED").length >= slot.capacity) throw new HttpError(409, "Ei somoy bhore geche - onno somoy nin");
    const b = mine
      ? await tx.booking.update({ where: { id: mine.id }, data: { status: "BOOKED", name, remindedAt: null } })
      : await tx.booking.create({ data: { companyId, slotId, name: name.trim().slice(0, 80), phone: p } });
    return { ...b, startAt: slot.startAt, fresh: true };
  });
  if (booking.fresh) {
    const old = await prisma.lead.findFirst({ where: { companyId, phone: p } });
    const leadId = old?.id || (await ingestLead(companyId, { name, phone: p, contact: p, source: "Booking", message: `Appointment: ${nice(booking.startAt)}` })).lead.id;
    await prisma.booking.update({ where: { id: booking.id }, data: { leadId } });
    await createAlert(companyId, `book:${booking.id}`, "Notun appointment", `${name} (${p}) - ${nice(booking.startAt)}`);
  }
  return { ok: true, when: nice(booking.startAt) };
}

export async function runReminders(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  if (!c.bookingReminder) return 0;
  const due = await prisma.booking.findMany({
    where: { companyId, status: "BOOKED", remindedAt: null, slot: { startAt: { gt: new Date(), lt: new Date(Date.now() + 3 * 3600_000) } } },
    include: { slot: true }, take: 50,
  });
  let n = 0;
  for (const b of due) {
    const mine = await prisma.booking.updateMany({ where: { id: b.id, remindedAt: null }, data: { remindedAt: new Date() } });
    if (!mine.count) continue;
    await sendToContact(c, b.phone, `${b.name}, ${c.name} e apnar appointment: ${nice(b.slot.startAt)}.`, b.name).then(() => n++).catch((e) => console.error("[reminder]", e.message));
  }
  return n;
}
