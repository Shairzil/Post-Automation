// Niyom gulor test: npm test (database/internet lage na)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aeoDetect, aeoMetrics, budgetProblem, daysLeft, exposure, isStopMessage, isUncertainError, normalizeContact,
  parseCommand, parseCsv, periodRange, permissionProblem, planCrmImport, postHash, releaseDigest, releaseProblem,
} from "../lib/rules";

const post = {
  id: "p1", platform: "FACEBOOK", type: "IMAGE", caption: "Hello", hashtags: "#a", imageFile: "a.jpg", videoFile: "",
  mediaFiles: "[]", accountId: "acc", scheduledAt: new Date("2026-01-10T10:00:00Z"),
};

test("opt-out: puro 'stop' message dhore, sadharon kotha na", () => {
  for (const t of ["STOP", "stop.", "Unsubscribe", "don't message me", "message diben na", "আর মেসেজ দিবেন না", "বন্ধ করুন"]) assert.equal(isStopMessage(t), true, t);
  for (const t of ["bus stop er kache office?", "stop loss ki", "course kobe shuru", ""]) assert.equal(isStopMessage(t), false, t);
  assert.equal(normalizeContact("01712-345678"), "8801712345678");
  assert.equal(normalizeContact("+880 1712345678"), "8801712345678");
});

test("double post: network error holei shudhu 'jani na'", () => {
  assert.equal(isUncertainError("fetch failed"), true);
  assert.equal(isUncertainError("The operation was aborted due to timeout"), true);
  assert.equal(isUncertainError("Meta: Invalid OAuth access token"), false);
});

test("approval: kichu bodlale digest mile na", () => {
  const release = { status: "APPROVED", expiresAt: new Date("2026-02-01T00:00:00Z") };
  const approved = { ...post, releaseHash: postHash(post) };
  const now = new Date("2026-01-09T00:00:00Z");
  assert.equal(releaseProblem(approved, release, now), "");
  assert.notEqual(releaseProblem({ ...approved, caption: "Hello!" }, release, now), "");
  assert.notEqual(releaseProblem({ ...approved, scheduledAt: new Date("2026-01-11T10:00:00Z") }, release, now), "");
  assert.notEqual(releaseProblem(approved, { ...release, status: "REVOKED" }, now), "");
  assert.notEqual(releaseProblem(approved, release, new Date("2026-02-02T00:00:00Z")), "");
  assert.notEqual(releaseProblem(approved, null, now), "");
  assert.notEqual(releaseDigest([post], 1000), releaseDigest([post], 2000));
});

test("budget: chalu ad er baki din o hisab hoy", () => {
  assert.equal(daysLeft("2026-01-30", ""), 2);
  assert.equal(daysLeft("2026-01-10", "2026-01-12"), 3);
  assert.equal(daysLeft("2026-01-10", "2026-01-05"), 0);
  const holds = [{ dailyBudget: 100, endsOn: "" }];
  assert.equal(exposure(500, holds, "2026-01-30"), 700);
  assert.equal(budgetProblem(1000, 500, holds, { dailyBudget: 150, endsOn: "" }, "2026-01-30"), "");
  assert.notEqual(budgetProblem(1000, 500, holds, { dailyBudget: 151, endsOn: "" }, "2026-01-30"), "");
  assert.equal(budgetProblem(0, 99999, holds, { dailyBudget: 9999, endsOn: "" }, "2026-01-30"), "");
});

test("permission: member publish/ad ON korte pare na, viewer shudhu dekhe", () => {
  const off = { memberCanPublish: false }, on = { memberCanPublish: true };
  const member = { role: "MEMBER" };
  assert.notEqual(permissionProblem(member, off, "POST", "posts/:id/publish", {}), "");
  assert.equal(permissionProblem(member, on, "POST", "posts/:id/publish", {}), "");
  assert.notEqual(permissionProblem(member, off, "PATCH", "posts/:id", { status: "APPROVED" }), "");
  assert.equal(permissionProblem(member, off, "PATCH", "posts/:id", { caption: "x" }), "");
  assert.notEqual(permissionProblem(member, on, "POST", "adstats/:adId/status", { status: "ACTIVE" }), "");
  assert.equal(permissionProblem(member, off, "POST", "adstats/:adId/status", { status: "PAUSED" }), "");
  assert.notEqual(permissionProblem({ role: "MANAGER" }, off, "POST", "releases/:id/approve", {}), "");
  assert.equal(permissionProblem({ role: "VIEWER" }, on, "GET", "posts", {}), "");
  assert.notEqual(permissionProblem({ role: "VIEWER" }, on, "GET", "google/connect", {}), "");
  assert.notEqual(permissionProblem({ role: "VIEWER" }, on, "GET", "leads/export", {}), "");
  assert.notEqual(permissionProblem({ role: "VIEWER" }, on, "POST", "leads", {}), "");
  assert.equal(permissionProblem({ role: "OWNER" }, off, "POST", "releases/:id/approve", {}), "");
});

test("AI visibility: fail uttor hisab e dhore na", () => {
  assert.deepEqual(aeoDetect("Try NextED, see nexted.app", "nextED", "https://www.nexted.app/x"), { mentioned: true, cited: true });
  assert.deepEqual(aeoDetect("nextedu is different", "nextED", ""), { mentioned: false, cited: false });
  const m = aeoMetrics([
    { engine: "a", answer: "", mentioned: true, cited: false, error: "" },
    { engine: "a", answer: "", mentioned: false, cited: false, error: "timeout" },
  ]);
  assert.equal(m.valid, 1);
  assert.equal(m.mentionShare, 100);
});

test("CRM import: duplicate bad, golmele record dhore rakhe", () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""'), [["a", "b"], ["x, y", 'he said "hi"']]);
  const known = [{ id: "1", phone: "8801712345678", email: "a@x.com" }, { id: "2", phone: "8801912345678", email: "b@x.com" }];
  const r = planCrmImport(
    "name,phone,email,status\nOld,01712345678,,new\nMix,01712345678,b@x.com,new\nFamily,01712345678,c@x.com,new\nNew,01812345678,,paid\nBad,123,,new\nAgain,01812345678,,new",
    known
  );
  assert.equal(r.duplicate.length, 2);
  assert.equal(r.conflict.length, 2);
  assert.equal(r.invalid.length, 1);
  assert.equal(r.create.length, 1);
  assert.equal(r.create[0].status, "CONVERTED");
});

test("command: songkhya proshno ar kaj bujhe", () => {
  assert.deepEqual(parseCommand("ei mashe koto lead"), { kind: "query", metric: "leads", period: "thisMonth", bySource: false });
  assert.deepEqual(parseCommand("inbox dekhao"), { kind: "nav", tab: "messages" });
  assert.equal(parseCommand("stop list e 01712345678").kind, "action");
  assert.equal(parseCommand("abhawa kemon").kind, "unknown");
  const { from, to } = periodRange("lastMonth", new Date("2026-03-15T12:00:00Z"));
  assert.equal(from.toISOString(), "2026-01-31T18:00:00.000Z");
  assert.equal(to.toISOString(), "2026-02-28T18:00:00.000Z");
});
