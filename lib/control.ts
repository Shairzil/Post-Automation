// Control layer: stop list, alert, audit, mash er approval, ad budget
import { prisma } from "./db";
import { HttpError } from "./auth";
import { emailOn, sendEmail } from "./email";
import { budgetProblem, dhakaDate, exposure, monthOf, monthRange, normalizeContact, postHash, releaseDigest, releaseProblem } from "./rules";

// ---------------- Stop list ----------------
export async function isSuppressed(companyId: string, contact: string) {
  const c = normalizeContact(contact);
  if (!c) return false;
  return !!(await prisma.suppression.findUnique({ where: { companyId_contact: { companyId, contact: c } } }));
}
export async function suppress(companyId: string, contact: string, source: string) {
  const c = normalizeContact(contact);
  if (!c || (!c.includes("@") && c.length < 10)) throw new HttpError(400, "Thik phone ba email din");
  await prisma.suppression.upsert({
    where: { companyId_contact: { companyId, contact: c } }, update: {}, create: { companyId, contact: c, source },
  });
  if (c.includes("@")) await prisma.lead.updateMany({ where: { companyId, email: c }, data: { emailOptOut: true } });
  return c;
}

// ---------------- Alert ----------------
export async function createAlert(companyId: string, key: string, title: string, body = "") {
  try {
    await prisma.alert.create({ data: { companyId, key, title, body: body.slice(0, 2000) } });
  } catch (e: any) {
    if (e?.code === "P2002") return false; // age theke ache
    console.error("[alert]", e.message);
    return false;
  }
  const c = await prisma.company.findUnique({ where: { id: companyId }, include: { users: { where: { role: "OWNER" }, take: 1 } } });
  if (c?.alertEmail && emailOn(c) && c.users[0]) {
    await sendEmail(c, c.users[0].email, `[Alert] ${title}`, `${body}\n\nDashboard → Alerts & Audit`).catch((e) => console.error("[alert email]", e.message));
  }
  return true;
}

// ---------------- Audit ----------------
const SECRET = /pass|token|key|secret/i;
export async function audit(e: { companyId: string; userId: string; userName: string; action: string; target?: string; ok: boolean; body?: any; error?: string }) {
  let detail = e.error || "";
  if (!detail && e.body && typeof e.body === "object") {
    detail = JSON.stringify(e.body, (k, v) => (k && SECRET.test(k) ? "***" : typeof v === "string" && v.length > 200 ? v.slice(0, 200) + "…" : v));
  }
  await prisma.auditEvent
    .create({ data: { companyId: e.companyId, userId: e.userId, userName: e.userName, action: e.action, target: e.target || "", ok: e.ok, detail: detail.slice(0, 1500) } })
    .catch((err) => console.error("[audit]", err.message));
}

// ---------------- Mash er approval ----------------
async function monthPosts(companyId: string, month: string) {
  const { from, to } = monthRange(month);
  return prisma.post.findMany({
    where: { companyId, status: { in: ["DRAFT", "APPROVED"] }, scheduledAt: { gte: new Date(Math.max(from.getTime(), Date.now())), lt: to } },
    orderBy: { scheduledAt: "asc" },
  });
}

export async function buildRelease(companyId: string, month: string, adBudgetCap: number) {
  const posts = await monthPosts(companyId, month);
  if (!posts.length) throw new HttpError(400, "Ei mashe shamne kono schedule kora Draft/Approved post nai");
  await prisma.release.updateMany({ where: { companyId, month, status: "REVIEW" }, data: { status: "SUPERSEDED" } });
  return prisma.release.create({
    data: {
      companyId, month, adBudgetCap, digest: releaseDigest(posts, adBudgetCap),
      postIds: JSON.stringify(posts.map((p) => p.id)), expiresAt: monthRange(month).to,
    },
  });
}

export async function releaseView(companyId: string, id: string) {
  const r = await prisma.release.findFirst({ where: { id, companyId } });
  if (!r) throw new HttpError(404, "Approval pawa jay nai");
  const posts = await prisma.post.findMany({ where: { companyId, id: { in: JSON.parse(r.postIds) } }, orderBy: { scheduledAt: "asc" } });
  return { ...r, posts };
}

export async function approveRelease(companyId: string, id: string, by: string) {
  const r = await releaseView(companyId, id);
  if (r.status !== "REVIEW") throw new HttpError(409, "Ei version ar review te nai");
  const now = await monthPosts(companyId, r.month);
  // review dekhar por kichu bodlale approve hobe na
  if (releaseDigest(now, r.adBudgetCap) !== r.digest) throw new HttpError(409, "Post bodle geche - notun kore review toiri korun");
  await prisma.$transaction(async (tx) => {
    const won = await tx.release.updateMany({ where: { id, status: "REVIEW" }, data: { status: "APPROVED", approvedBy: by, approvedAt: new Date() } });
    if (!won.count) throw new HttpError(409, "Age e sidhdhanto hoye geche");
    await tx.release.updateMany({ where: { companyId, month: r.month, status: "APPROVED", id: { not: id } }, data: { status: "SUPERSEDED" } });
    for (const p of now) {
      await tx.post.update({ where: { id: p.id }, data: { status: "APPROVED", releaseId: id, releaseHash: postHash(p), error: "" } });
    }
    if (r.adBudgetCap > 0) await tx.company.update({ where: { id: companyId }, data: { adSpendCap: r.adBudgetCap } });
  });
  return { approved: now.length };
}

export async function revokeRelease(companyId: string, id: string) {
  const won = await prisma.release.updateMany({ where: { id, companyId, status: "APPROVED" }, data: { status: "REVOKED" } });
  if (!won.count) throw new HttpError(409, "Ei approval chalu nai");
  const held = await prisma.post.updateMany({ where: { companyId, releaseId: id, status: "APPROVED" }, data: { status: "DRAFT", releaseId: null, releaseHash: "" } });
  return { held: held.count };
}

/** Schedule post jawar thik age check. false hole post atke thake (Draft). */
export async function releaseGate(postId: string) {
  const p = await prisma.post.findUnique({ where: { id: postId }, include: { company: true } });
  if (!p) return false;
  if (!p.releaseId && !p.company.requireRelease) return true;
  const r = p.releaseId ? await prisma.release.findUnique({ where: { id: p.releaseId } }) : null;
  const why = releaseProblem(p, r);
  if (!why) return true;
  await prisma.post.updateMany({ where: { id: p.id, status: "APPROVED" }, data: { status: "DRAFT", error: why } });
  await createAlert(p.companyId, `hold:${p.id}:${postHash(p).slice(0, 8)}`, "Ekta post atke ache", `"${p.topic || p.caption.slice(0, 60)}": ${why}`);
  return false;
}

// ---------------- Ad budget ----------------
export async function budgetStatus(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const today = dhakaDate(new Date());
  const [daily, holds] = await Promise.all([
    prisma.adDaily.findMany({ where: { companyId, date: { startsWith: monthOf(new Date()) } } }),
    prisma.budgetHold.findMany({ where: { companyId, releasedAt: null }, orderBy: { createdAt: "desc" } }),
  ]);
  const spent = daily.reduce((t, d) => t + d.spend, 0);
  return { cap: c.adSpendCap, currency: c.currency, month: monthOf(new Date()), spent, exposure: exposure(spent, holds, today), holds };
}

/** Ad ON/scale korar age budget dhore rakha. Ek company te ek shomoy e ekta hisab (lock). Hold id ferot. */
export async function reserveBudget(companyId: string, adKey: string, dailyBudget: number, endsOn: string, by: string) {
  const today = dhakaDate(new Date());
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${companyId}))`;
    const c = await tx.company.findUniqueOrThrow({ where: { id: companyId } });
    const daily = await tx.adDaily.findMany({ where: { companyId, date: { startsWith: monthOf(new Date()) } } });
    const open = await tx.budgetHold.findMany({ where: { companyId, releasedAt: null } });
    const why = budgetProblem(c.adSpendCap, daily.reduce((t, d) => t + d.spend, 0), open.filter((h) => h.adKey !== adKey), { dailyBudget, endsOn }, today);
    if (why) return { id: "", previous: "", why };
    const old = open.find((h) => h.adKey === adKey);
    if (old) await tx.budgetHold.update({ where: { id: old.id }, data: { releasedAt: new Date() } });
    const h = await tx.budgetHold.create({ data: { companyId, adKey, dailyBudget, endsOn, by } });
    return { id: h.id, previous: old?.id || "", why: "" };
  });
}
/** Meta te kaj fail hole hold ferot */
export async function undoHold(h: { id: string; previous: string }) {
  if (h.id) await prisma.budgetHold.update({ where: { id: h.id }, data: { releasedAt: new Date() } });
  if (h.previous) await prisma.budgetHold.update({ where: { id: h.previous }, data: { releasedAt: null } });
}
export async function releaseHold(companyId: string, adKey: string) {
  await prisma.budgetHold.updateMany({ where: { companyId, adKey, releasedAt: null }, data: { releasedAt: new Date() } });
}
