// Background kaj (proti minute ekta "tick"):
//  - proti minute: due post publish
//  - 3 minute por por: Messenger/Instagram DM + Facebook Lead Ads form er notun lead (webhook na thakleo)
//  - 15 minute por por: comment check + reply
//  - 30 minute por por: Auto Content (post kome gele nije notun batch)
//  - 5 minute por por: lead der auto follow-up (WhatsApp/SMS)
//  - 60 minute por por: ad performance sync + Ads autopilot (pause/scale)
import { prisma } from "./db";
import { log, publishDuePosts, runCommunity } from "./agents";
import { syncInbox } from "./inbox";
import { syncLeadForms } from "./leads";
import { optimizeAds, syncAdStats } from "./ads";
import { maybeAutoRun } from "./autopilot";
import { runFollowUps } from "./growth";
import { runAutoCalls } from "./calls";
import { resumeBatches } from "./ugc";
import { resumeAiVideos } from "./aivideo";
import { syncGoogleAds } from "./google";
import { syncTikTok } from "./tiktok";
import { createAlert } from "./control";
import { runReminders } from "./booking";

const g = globalThis as unknown as { hxScheduler?: boolean };

let tick = 0;
let running = false;

async function safe(label: string, companyId: string, fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e: any) {
    console.error(`[${label}]`, e.message);
    // ek-i error bar bar log na kore, shudhu ghontay ekbar
    if (tick % 60 === 0) await log(companyId, label, `Error: ${e.message}`).catch(() => {});
  }
}

async function loop() {
  if (running) return;
  running = true;
  try {
    // pathate giye app bondho hoye gele: nije abar pathabo na, manush jachai korbe
    const stuck = await prisma.post.findMany({ where: { status: "PUBLISHING", claimedAt: { lt: new Date(Date.now() - 30 * 60_000) } }, take: 20 });
    for (const p of stuck) {
      await prisma.post.updateMany({ where: { id: p.id, status: "PUBLISHING" }, data: { status: "UNKNOWN", error: "Pathanor majhe bondho hoyechilo - page check korun" } });
      await createAlert(p.companyId, `stuck:${p.id}`, "Post gese kina jachai korun", p.topic || p.id);
    }

    await publishDuePosts();

    if (tick % 10 === 4) {
      const companies = await prisma.company.findMany({ where: { bookingReminder: true }, select: { id: true } });
      for (const c of companies) await safe("Reminder", c.id, () => runReminders(c.id));
    }

    if (tick % 3 === 0) {
      const accounts = await prisma.socialAccount.findMany({ where: { platform: { in: ["FACEBOOK", "INSTAGRAM"] } } });
      for (const acc of accounts) {
        await safe("Inbox", acc.companyId, () => syncInbox(acc));
        if (acc.platform === "FACEBOOK") await safe("Leads", acc.companyId, () => syncLeadForms(acc));
      }
    }

    if (tick % 5 === 2) {
      const companies = await prisma.company.findMany({ where: { followUpOn: true }, select: { id: true } });
      for (const c of companies) await safe("Follow-up", c.id, () => runFollowUps(c.id));
    }

    // UGC video: server restart er por adha-shesh batch abar chalu
    if (tick % 5 === 1) await resumeBatches().catch(() => {});
    if (tick % 5 === 1) await resumeAiVideos().catch(() => {});

    // AI auto call: 2 minute por por (shokal 9 - rat 9)
    if (tick % 2 === 1) {
      const companies = await prisma.company.findMany({ where: { autoCallOn: true }, select: { id: true } });
      for (const c of companies) await safe("AI Call", c.id, () => runAutoCalls(c.id));
    }

    if (tick % 15 === 0) {
      const companies = await prisma.company.findMany({
        where: { accounts: { some: { platform: { in: ["FACEBOOK", "INSTAGRAM"] } } } },
        select: { id: true },
      });
      for (const c of companies) await safe("Community", c.id, () => runCommunity(c.id));
    }

    // Auto Content: 30 minute por por - shamner post kome gele notun batch
    if (tick % 30 === 5) {
      const companies = await prisma.company.findMany({ where: { autoContentOn: true }, select: { id: true } });
      for (const c of companies) await safe("Auto Content", c.id, () => maybeAutoRun(c.id));
    }

    if (tick % 60 === 0) {
      const companies = await prisma.company.findMany({
        where: { accounts: { some: { platform: "FACEBOOK", adAccountId: { not: "" } } } },
        select: { id: true },
      });
      // Google Ads + TikTok
      const others = await prisma.company.findMany({
        where: { OR: [{ googleRefresh: { not: "" }, gadsCustomerId: { not: "" } }, { tiktokToken: { not: "" } }] },
        select: { id: true },
      });
      for (const c of others) {
        await safe("Google Ads", c.id, () => syncGoogleAds(c.id));
        await safe("TikTok", c.id, () => syncTikTok(c.id));
      }
      for (const c of companies) {
        await safe("Ads", c.id, async () => {
          await syncAdStats(c.id);
          await optimizeAds(c.id);
        });
      }
    }
  } catch (e: any) {
    console.error("[scheduler]", e.message);
  } finally {
    tick++;
    running = false;
  }
}

export function startScheduler() {
  if (g.hxScheduler) return;
  g.hxScheduler = true;
  console.log("[scheduler] Haeli-X marketing scheduler chalu");
  setTimeout(loop, 15_000);
  setInterval(loop, 60_000);
}
