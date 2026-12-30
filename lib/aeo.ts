// AEO / GEO: AI assistant gulo brand er nam bole kina - sample niye mapa
import { prisma } from "./db";
import { HttpError } from "./auth";
import { aiProviders, chat, chatJSON } from "./ai";
import { aeoDetect, aeoMetrics } from "./rules";

export async function aeoView(companyId: string) {
  const since = new Date(Date.now() - 30 * 86400_000);
  const [questions, samples] = await Promise.all([
    prisma.aeoQuestion.findMany({ where: { companyId }, orderBy: { createdAt: "asc" } }),
    prisma.aeoSample.findMany({ where: { companyId, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 1000 }),
  ]);
  const engines = [...new Set(samples.map((s) => s.engine))];
  return {
    questions,
    samples: samples.slice(0, 40),
    engines: engines.map((engine) => ({ engine, ...aeoMetrics(samples.filter((s) => s.engine === engine)) })),
  };
}

/** Company er tottho NA diye proshno kora hoy - nahole AI nij theke brand er nam bolbe */
export async function runAeoSample(companyId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const qs = await prisma.aeoQuestion.findMany({ where: { companyId }, take: 10, orderBy: { createdAt: "asc" } });
  if (!qs.length) throw new HttpError(400, "Age kichu proshno jog korun");
  const p: any = aiProviders();
  const engine = `api:${typeof p.text === "string" && p.text ? p.text : "model"}`;
  for (const q of qs) {
    let answer = "", error = "";
    try { answer = await chat([{ role: "user", content: q.question }], { temperature: 0.3 }); } catch (e: any) { error = e.message.slice(0, 300); }
    await prisma.aeoSample.create({
      data: { companyId, questionId: q.id, engine, answer: answer.slice(0, 4000), error, ...aeoDetect(answer, c.name, c.website) },
    });
  }
  return { asked: qs.length };
}

export async function addManualSample(companyId: string, questionId: string, engine: string, answer: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const q = await prisma.aeoQuestion.findFirst({ where: { id: questionId, companyId } });
  if (!q || !answer.trim()) throw new HttpError(400, "Proshno ar uttor din");
  return prisma.aeoSample.create({
    data: { companyId, questionId, engine: `manual:${engine.slice(0, 30) || "other"}`, answer: answer.slice(0, 4000), ...aeoDetect(answer, c.name, c.website) },
  });
}

export async function draftAnswer(companyId: string, questionId: string) {
  const c = await prisma.company.findUniqueOrThrow({ where: { id: companyId } });
  const q = await prisma.aeoQuestion.findFirst({ where: { id: questionId, companyId } });
  if (!q) throw new HttpError(404, "Proshno nai");
  const r = await chatJSON<{ answer: string; missing: string[] }>(
    "Website er FAQ er jonno porishkar uttor lekho. Shudhu dewa tottho use koro, kichu banabe na. Ja janar dorkar kintu nai ta 'missing' e likho.",
    `Company: ${c.name}\nOffer: ${c.offer}\nWebsite: ${c.website}\nFAQ: ${c.faq.slice(0, 3000)}\nQuestion: ${q.question}\nJSON: {"answer":"...","missing":["..."]}`,
    0.3
  );
  const draft = [r.answer, r.missing?.length ? `\n[Jachai korun: ${r.missing.join("; ")}]` : ""].join("").slice(0, 4000);
  return prisma.aeoQuestion.update({ where: { id: q.id }, data: { draft } });
}
