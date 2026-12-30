/**
 * Ek mash er simulation - NAKOL Meta diye. Kono asol post/message/ad jay na.
 * Alada test database lagbe (nijer data te cholbe na):
 *   1. Postgres e "marketing_sim" nam e khali database banan
 *   2. PowerShell:  $env:TEST_DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/marketing_sim"
 *                   $env:DATABASE_URL=$env:TEST_DATABASE_URL; npx prisma db push --skip-generate; npm run simulate
 */
import assert from "node:assert/strict";

const url = process.env.TEST_DATABASE_URL || "";
const dbName = url.split("?")[0].split("/").pop() || "";
if (!/test|sim|e2e/i.test(dbName)) {
  console.error('TEST_DATABASE_URL din, database er nam e "test" ba "sim" thakte hobe. Asol database e cholbe na.');
  process.exit(1);
}
process.env.DATABASE_URL = url;

// shob network call nakol: kichui baire jay na
let mode: "ok" | "timeout" = "ok";
let sent = 0;
let adPosts = 0;
globalThis.fetch = (async (input: any, init?: any) => {
  const u = String(input instanceof URL ? input : input?.url || input);
  if (mode === "timeout") throw new TypeError("fetch failed");
  if ((init?.method || "GET") === "GET") return Response.json({ daily_budget: "10000" }); // 100.00 / din
  if (/\/feed|\/photos/.test(u)) return Response.json({ id: `fake_${++sent}` });
  adPosts++;
  return Response.json({ success: true });
}) as typeof fetch;

async function main() {
  const { prisma } = await import("../lib/db");
  const control = await import("../lib/control");
  const agents = await import("../lib/agents");
  const ads = await import("../lib/ads");
  const messaging = await import("../lib/messaging");
  const rules = await import("../lib/rules");

  const stamp = Date.now();
  const company = await prisma.company.create({ data: { name: `Simulation ${stamp}`, publicKey: `sim${stamp}`, alertEmail: false, requireRelease: true } as any });
  const cid = company.id;
  const step = (s: string) => console.log("  ✓", s);
  try {
    const acc = await prisma.socialAccount.create({ data: { companyId: cid, platform: "FACEBOOK", externalId: "111", name: "Sim page", accessToken: "fake", adAccountId: "act_1" } as any });
    // 1) 30 ta post
    const base = Date.now() + 3600_000;
    for (let i = 0; i < 30; i++) {
      await prisma.post.create({ data: { companyId: cid, accountId: acc.id, platform: "FACEBOOK", type: "TEXT", topic: `Day ${i + 1}`, caption: `Post ${i + 1}`, scheduledAt: new Date(base + i * 60_000), status: "DRAFT" } as any });
    }
    const month = rules.monthOf(new Date(base));
    const inMonth = await prisma.post.count({ where: { companyId: cid, scheduledAt: { lt: rules.monthRange(month).to } } });
    const review = await control.buildRelease(cid, month, 3_000_000);
    await control.approveRelease(cid, review.id, "Sim owner");
    step(`${inMonth} ta post ek approval e`);

    const all = await prisma.post.findMany({ where: { companyId: cid, releaseId: review.id }, orderBy: { scheduledAt: "asc" } });
    const due = async (id: string) => {
      // shomoy egiye deya: hash e scheduledAt ache, tai direct gate + publisher
      if (!(await control.releaseGate(id))) return false;
      await agents.runPublisher(id).catch(() => {});
      return true;
    };
    // 2) approve er por edit -> atke
    await prisma.post.update({ where: { id: all[0].id }, data: { caption: "bodle deya" } });
    assert.equal(await due(all[0].id), false);
    assert.equal((await prisma.post.findUniqueOrThrow({ where: { id: all[0].id } })).status, "DRAFT");
    step("approve er por bodlano post jay nai");

    // 3) ek-i post duibar ek shathe
    const before = sent;
    await Promise.allSettled([agents.runPublisher(all[1].id), agents.runPublisher(all[1].id), agents.runPublisher(all[1].id)]);
    assert.equal(sent - before, 1);
    step("3 bar ek shathe chaileo 1 bar post");

    // 4) timeout -> UNKNOWN, nije abar jay na
    mode = "timeout";
    await due(all[2].id);
    mode = "ok";
    assert.equal((await prisma.post.findUniqueOrThrow({ where: { id: all[2].id } })).status, "UNKNOWN");
    const b2 = sent;
    await assert.rejects(agents.runPublisher(all[2].id));
    assert.equal(sent, b2);
    step("uttor harale 'jachai korun', abar pathay na");

    // 5) baki mash
    for (const p of all.slice(3)) await due(p.id);
    const published = await prisma.post.count({ where: { companyId: cid, status: "PUBLISHED" } });
    assert.equal(published, all.length - 2);
    step(`${published} ta publish, kono duplicate nai (nakol call: ${sent})`);

    // 6) revoke
    const extra = await prisma.post.create({ data: { companyId: cid, accountId: acc.id, platform: "FACEBOOK", type: "TEXT", caption: "extra", scheduledAt: new Date(base), status: "APPROVED" } as any });
    assert.equal(await due(extra.id), false);
    step("approval chara post atke (requireRelease)");

    // 7) opt-out
    await control.suppress(cid, "01712345678", "SIM");
    await assert.rejects(messaging.sendToContact(await prisma.company.findUniqueOrThrow({ where: { id: cid } }), "+8801712345678", "hi", "X"), /stop list/);
    step("stop list er number e message jay nai");

    // 8) budget: limit e duita ad ek shathe
    const today = rules.dhakaDate(new Date());
    const oneAd = 100 * rules.daysLeft(today, "");
    await prisma.company.update({ where: { id: cid }, data: { adSpendCap: oneAd } });
    for (const n of [1, 2]) await prisma.adStat.create({ data: { companyId: cid, externalAdId: `ad${n}`, adSetId: `set${n}`, adName: `Ad ${n}`, status: "PAUSED" } as any });
    const r = await Promise.allSettled([ads.setAdStatus(cid, "ad1", "ACTIVE"), ads.setAdStatus(cid, "ad2", "ACTIVE")]);
    assert.equal(r.filter((x) => x.status === "fulfilled").length, 1);
    step("budget limit: duitar moddhe ekta ad-i ON holo");
    const winner = r[0].status === "fulfilled" ? "ad1" : "ad2";
    await ads.setAdStatus(cid, winner, "PAUSED");
    assert.equal((await control.budgetStatus(cid)).holds.length, 0);
    step("pause korle budget ferot");

    console.log("\nSimulation PASS");
  } finally {
    // simulation er data muche fela
    for (const m of ["suppression", "auditEvent", "alert", "release", "budgetHold"] as const) await (prisma[m] as any).deleteMany({ where: { companyId: cid } });
    await prisma.company.delete({ where: { id: cid } });
    await prisma.$disconnect();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
