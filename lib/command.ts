// Command panel: likhe proshno / kaj. Songkhya code e hisab hoy, AI shudhu bujhte shahajjo kore.
import { prisma } from "./db";
import { HttpError } from "./auth";
import { chatJSON } from "./ai";
import { quickPost } from "./agents";
import { setAdStatus } from "./ads";
import { buildRelease, suppress } from "./control";
import { Command, METRICS, Metric, PERIODS, Period, dhakaDate, monthOf, parseCommand, periodRange } from "./rules";

const TABS = ["overview", "status", "auto", "studio", "messages", "campaigns", "posts", "ads", "inbox", "leads", "profit", "landing", "customers", "payments", "reports", "accounts", "settings", "seo", "email", "release", "booking", "aeo", "crmimport", "agency", "alerts"];

async function value(companyId: string, metric: Metric, from: Date, to: Date): Promise<number | null> {
  const range = { gte: from, lt: to };
  const spend = async () => {
    const rows = await prisma.adDaily.findMany({ where: { companyId, date: { gte: dhakaDate(from), lte: dhakaDate(new Date(to.getTime() - 1)) } } });
    return rows.reduce((t, r) => t + r.spend, 0);
  };
  if (metric === "leads") return prisma.lead.count({ where: { companyId, createdAt: range, source: { not: "CRM Import" } } });
  if (metric === "sales") return prisma.lead.count({ where: { companyId, soldAt: range } });
  if (metric === "revenue") return (await prisma.lead.aggregate({ where: { companyId, soldAt: range }, _sum: { saleValue: true } }))._sum.saleValue || 0;
  if (metric === "posts") return prisma.post.count({ where: { companyId, status: "PUBLISHED", publishedAt: range } });
  if (metric === "bookings") return prisma.booking.count({ where: { companyId, createdAt: range, status: { not: "CANCELLED" } } });
  if (metric === "adSpend") return spend();
  const n = await prisma.lead.count({ where: { companyId, createdAt: range, source: "Facebook Lead Ad" } });
  return n ? (await spend()) / n : null; // lead 0 hole CPL bola jay na
}

async function understand(text: string): Promise<Command> {
  const local = parseCommand(text);
  if (local.kind !== "unknown") return local;
  try {
    const r = await chatJSON<any>(
      `User er command ke JSON e bodlao. Shudhu ei gulor ekta:
{"kind":"query","metric":${JSON.stringify(METRICS)},"period":${JSON.stringify(PERIODS)},"bySource":bool}
{"kind":"nav","tab":${JSON.stringify(TABS)}}
{"kind":"action","action":"draft_post","args":{"topic":"","platform":"FACEBOOK|INSTAGRAM|LINKEDIN"}}
{"kind":"action","action":"add_optout","args":{"contact":""}}
{"kind":"action","action":"build_release","args":{"month":"YYYY-MM"}}
{"kind":"action","action":"pause_ad","args":{"adName":""}}
{"kind":"unknown"}
Aj ${dhakaDate(new Date())}. Na bujhle unknown.`,
      text.slice(0, 500), 0
    );
    if (r?.kind === "query" && METRICS.includes(r.metric) && PERIODS.includes(r.period)) return r;
    if (r?.kind === "nav" && TABS.includes(r.tab)) return r;
    if (r?.kind === "action" && ["draft_post", "add_optout", "build_release", "pause_ad"].includes(r.action)) return { kind: "action", action: r.action, args: r.args || {} };
  } catch { /* AI na thakle */ }
  return { kind: "unknown" };
}

export async function ask(companyId: string, text: string) {
  const cmd = await understand(text);
  if (cmd.kind === "nav") return { kind: "nav", tab: cmd.tab };
  if (cmd.kind === "action") return { kind: "confirm", action: cmd.action, args: cmd.args };
  if (cmd.kind !== "query") return { kind: "answer", text: "Bujhte pari nai. Jemon: 'ei mashe koto lead', 'goto mash khoroch', 'inbox dekhao', 'draft: admission offer'." };
  const { from, to, label } = periodRange(cmd.period as Period);
  const len = to.getTime() - from.getTime();
  const now = await value(companyId, cmd.metric, from, to);
  const before = await value(companyId, cmd.metric, new Date(from.getTime() - len), from);
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const money = ["revenue", "adSpend", "cpl"].includes(cmd.metric) ? ` ${c.currency}` : "";
  const show = (n: number | null) => (n === null ? "hisab kora jay na" : `${Math.round(n * 100) / 100}${money}`);
  let rows: { label: string; value: number }[] = [];
  if (cmd.bySource && (cmd.metric === "leads" || cmd.metric === "sales")) {
    const field = cmd.metric === "leads" ? { createdAt: { gte: from, lt: to } } : { soldAt: { gte: from, lt: to } };
    const g = await prisma.lead.groupBy({ by: ["source"], where: { companyId, ...field }, _count: { _all: true } });
    rows = g.map((x) => ({ label: x.source || "Unknown", value: x._count._all })).sort((a, b) => b.value - a.value);
  }
  return { kind: "answer", text: `${label} - ${cmd.metric}: ${show(now)} (age er shoman shomoy: ${show(before)})`, rows, asOf: new Date() };
}

export async function runAction(companyId: string, action: string, args: any, by: string) {
  if (action === "draft_post") {
    const topic = String(args?.topic || "").trim();
    if (!topic) throw new HttpError(400, "Topic din");
    const platform = ["FACEBOOK", "INSTAGRAM", "LINKEDIN"].includes(args.platform) ? args.platform : "FACEBOOK";
    const post = await quickPost(companyId, { platform, type: "IMAGE", stage: "AWARENESS", topic });
    await prisma.post.update({ where: { id: post.id }, data: { status: "DRAFT" } }); // command theke sob somoy Draft
    return { text: "Draft toiri hoyeche (Draft tab e dekhun)", tab: "status" };
  }
  if (action === "add_optout") return { text: `${await suppress(companyId, String(args?.contact || ""), "COMMAND")} stop list e gelo`, tab: "alerts" };
  if (action === "build_release") {
    const month = /^\d{4}-\d{2}$/.test(args?.month) ? args.month : monthOf(new Date());
    const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
    await buildRelease(companyId, month, c.adSpendCap);
    return { text: `${month} er review toiri - owner approve korbe`, tab: "release" };
  }
  if (action === "pause_ad") {
    const name = String(args?.adName || "").trim();
    const hits = name ? await prisma.adStat.findMany({ where: { companyId, platform: "META", status: "ACTIVE", adName: { contains: name, mode: "insensitive" } } }) : [];
    if (hits.length !== 1) throw new HttpError(400, hits.length ? "Ek er beshi ad mile - Ads Manager theke bachai korun" : "Ei name e chalu ad nai");
    await setAdStatus(companyId, hits[0].externalAdId, "PAUSED", by);
    return { text: `Pause: ${hits[0].adName}`, tab: "ads" };
  }
  throw new HttpError(400, "Ochena kaj");
}
