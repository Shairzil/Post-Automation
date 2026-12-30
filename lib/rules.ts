// Niyom gulo (pure function) - database/network chara, tai sohoje test kora jay.
import { createHash } from "crypto";

export const TZ_OFFSET_MS = 6 * 3600_000; // Asia/Dhaka
export const dhakaDate = (d: Date) => new Date(d.getTime() + TZ_OFFSET_MS).toISOString().slice(0, 10);
export const monthOf = (d: Date) => dhakaDate(d).slice(0, 7);

export function monthRange(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error("Month YYYY-MM hobe");
  const [y, m] = month.split("-").map(Number);
  return { from: new Date(Date.UTC(y, m - 1, 1) - TZ_OFFSET_MS), to: new Date(Date.UTC(y, m, 1) - TZ_OFFSET_MS) };
}

// ---------------- Opt-out ----------------
const STOP_PATTERNS = [
  /^(please )?(stop|unsubscribe|opt ?out)( please)?$/,
  /^stop (messaging|texting|sending)( me)?( messages)?$/,
  /^(do not|dont|don't) (message|text|call|contact) me( again)?$/,
  /^(ar )?(message|sms|call) (diben|dio|diyen|dibe|deben|dien) na$/,
  /^(message|sms|call)? ?bondho (koren|korun|koro)$/,
  /^(আর )?(মেসেজ|এসএমএস|কল) (দিবেন|দেবেন|দিও|দিয়েন) না$/,
  /^(মেসেজ )?বন্ধ (করুন|করেন|করো)$/,
];
/** Puro message ta "bondho koro" hole true. "bus stop er kache" te false. */
export function isStopMessage(text: string) {
  const t = String(text || "").toLowerCase().replace(/[.!।,?]+/g, " ").replace(/\s+/g, " ").trim();
  return !!t && STOP_PATTERNS.some((p) => p.test(t));
}

export function normalizeContact(c: string) {
  const s = String(c || "").trim().toLowerCase();
  if (s.includes("@")) return s;
  let d = s.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("01")) d = "88" + d;
  if (d.length === 10 && d.startsWith("1")) d = "880" + d;
  return d;
}

// ---------------- Double post ----------------
/** Network e uttor haray gele post ta gese kina jana nai - tokhon nije abar pathano jabe na. */
export const isUncertainError = (msg: string) =>
  /fetch failed|timed? ?out|timeout|ECONNRESET|ECONNABORTED|EPIPE|socket hang up|aborted|network|other side closed|UND_ERR|\b50[234]\b/i.test(msg || "");

// ---------------- Mash er approval ----------------
export type PostLike = {
  platform: string; type: string; caption: string; hashtags: string; imageFile: string; videoFile: string;
  mediaFiles: string; accountId: string | null; scheduledAt: Date | string | null;
};
export function postHash(p: PostLike) {
  const at = p.scheduledAt ? new Date(p.scheduledAt).toISOString().slice(0, 16) : "";
  const parts = [p.platform, p.type, p.caption, p.hashtags, p.imageFile, p.videoFile, p.mediaFiles || "[]", p.accountId || "", at];
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
export function releaseDigest(posts: (PostLike & { id: string })[], adBudgetCap: number) {
  const list = posts.map((p) => [p.id, postHash(p)]).sort((a, b) => a[0].localeCompare(b[0]));
  return createHash("sha256").update(JSON.stringify({ list, adBudgetCap })).digest("hex");
}
export function releaseProblem(
  post: PostLike & { releaseHash: string },
  release: { status: string; expiresAt: Date } | null,
  now = new Date()
): string {
  if (!release) return "Ei post kono approval e nai";
  if (release.status !== "APPROVED") return "Approval batil hoyeche";
  if (now >= release.expiresAt) return "Approval er meyad shesh";
  if (post.releaseHash !== postHash(post)) return "Approval er por post bodle geche - abar approve korun";
  return "";
}

// ---------------- Ad budget ----------------
export type Hold = { dailyBudget: number; endsOn: string };
export function daysLeft(today: string, endsOn: string) {
  const monthEnd = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const end = endsOn && endsOn < monthEnd ? endsOn : monthEnd;
  if (end < today) return 0;
  return Math.round((Date.parse(end) - Date.parse(today)) / 86400_000) + 1;
}
/** Ei mashe joto khoroch hoyeche + chalu ad gulo mash shesh porjonto joto khoroch korte pare */
export const exposure = (spent: number, holds: Hold[], today: string) =>
  spent + holds.reduce((t, h) => t + h.dailyBudget * daysLeft(today, h.endsOn), 0);

export function budgetProblem(cap: number, spent: number, holds: Hold[], add: Hold, today: string) {
  if (!cap) return "";
  const now = exposure(spent, holds, today);
  const extra = add.dailyBudget * daysLeft(today, add.endsOn);
  if (now + extra <= cap) return "";
  return `Mash er ad limit ${cap}: khoroch + chalu ad = ${Math.round(now)}, ei kaj e aro ${Math.round(extra)} lagbe. Limit barano owner er sidhdhanto.`;
}

// ---------------- Role permission ----------------
export type Actor = { role: string };
export const canPublish = (u: Actor, c: { memberCanPublish: boolean }) =>
  u.role === "OWNER" || u.role === "MANAGER" || (u.role === "MEMBER" && c.memberCanPublish);

const OWNER_ROUTES = new Set([
  "POST accounts", "POST accounts/meta-import", "PATCH accounts/:id", "DELETE accounts/:id",
  "POST customers/broadcast", "POST email/campaigns/:id/send", "POST adstats/:adId/scale",
  "POST releases/:id/approve", "POST releases/:id/revoke", "PATCH orbit/settings", "DELETE suppressions/:id",
  "POST access", "DELETE access/:id", "GET google/connect", "POST google/disconnect", "PATCH company", "POST accounts/:id/webhook", "POST contracts", "DELETE contracts/:id", "POST crm-import/commit",
]);
const ALWAYS_OK = new Set(["POST auth/logout", "POST access/switch"]);

/** "" = anumoti ache, na hole karon */
export function permissionProblem(u: Actor, c: { memberCanPublish: boolean }, method: string, pattern: string, body: any): string {
  const key = `${method} ${pattern}`;
  if (u.role === "OWNER" || ALWAYS_OK.has(key)) return "";
  if (OWNER_ROUTES.has(key)) return "Ei kaj shudhu owner korte pare";
  if (u.role === "VIEWER") return method === "GET" && pattern !== "leads/export" ? "" : "Apni shudhu dekhte paren";
  if (key === "POST adstats/:adId/status" && body?.status === "ACTIVE") return "Ad ON kora (taka khoroch) shudhu owner er kaj";
  if (canPublish(u, c)) return "";
  if (key === "POST posts/:id/publish") return "Post publish korar anumoti nai";
  if (["POST gbp/post", "POST gbp/reviews/:rid/reply", "DELETE campaigns/:id"].includes(key)) return "Ei kaj er jonno publish anumoti lagbe";
  const wantsApprove =
    (key === "PATCH posts/:id" && body?.status === "APPROVED") ||
    (key === "POST auto/schedule" && Array.isArray(body?.items) && body.items.some((i: any) => i?.status === "APPROVED")) ||
    key === "POST posts/bulk" || key === "PATCH auto";
  return wantsApprove ? "Approve/schedule korar anumoti nai - Draft rakhun, owner approve korbe" : "";
}

// ---------------- AEO / GEO ----------------
export type Sample = { engine: string; answer: string; mentioned: boolean; cited: boolean; error: string };
export function aeoDetect(answer: string, brand: string, website: string) {
  const a = String(answer || "").toLowerCase();
  const domain = String(website || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0];
  const b = String(brand || "").trim().toLowerCase();
  const esc = b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const mentioned = !!b && new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, "u").test(a);
  return { mentioned, cited: !!domain && domain.includes(".") && a.includes(domain) };
}
export function aeoMetrics(rows: Sample[]) {
  const valid = rows.filter((r) => !r.error);
  const pct = (n: number) => (valid.length ? Math.round((n / valid.length) * 100) : null);
  return {
    attempts: rows.length, valid: valid.length, errors: rows.length - valid.length,
    mentions: valid.filter((r) => r.mentioned).length, mentionShare: pct(valid.filter((r) => r.mentioned).length),
    citations: valid.filter((r) => r.cited).length, citationShare: pct(valid.filter((r) => r.cited).length),
  };
}

// ---------------- CRM import ----------------
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === "," || ch === "\t") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export type CrmRow = { line: number; name: string; phone: string; email: string; status: string; note: string };
export type Known = { id: string; phone: string; email: string };
const STATUS_MAP: Record<string, string> = {
  new: "NEW", contacted: "CONTACTED", interested: "INTERESTED", converted: "CONVERTED", paid: "CONVERTED", "file opened": "CONVERTED", lost: "LOST",
};
export function planCrmImport(text: string, known: Known[]) {
  const [head, ...body] = parseCsv(text);
  if (!head) throw new Error("CSV khali");
  const h = head.map((x) => x.trim().toLowerCase());
  const col = (...names: string[]) => h.findIndex((x) => names.includes(x));
  const ix = {
    name: col("name", "full_name", "full name", "nam"), phone: col("phone", "mobile", "phone_number", "number", "contact"),
    email: col("email", "e-mail"), status: col("status", "stage"), note: col("note", "notes", "message", "remarks"),
  };
  if (ix.phone < 0 && ix.email < 0) throw new Error("CSV te phone ba email column lagbe");
  const create: CrmRow[] = [], duplicate: CrmRow[] = [], conflict: CrmRow[] = [], invalid: CrmRow[] = [];
  const seen: Known[] = [...known];
  body.forEach((r, i) => {
    const get = (k: number) => (k >= 0 ? (r[k] || "").trim() : "");
    const rawPhone = normalizeContact(get(ix.phone).replace(/@.*/, ""));
    const email = get(ix.email).toLowerCase();
    const row: CrmRow = {
      line: i + 2, name: get(ix.name) || "Unknown", phone: rawPhone.length >= 10 && rawPhone.length <= 15 ? rawPhone : "",
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "", status: STATUS_MAP[get(ix.status).toLowerCase()] || "CONTACTED", note: get(ix.note).slice(0, 1000),
    };
    if (!row.phone && !row.email) return void invalid.push(row);
    const byPhone = row.phone ? seen.find((k) => k.phone === row.phone) : undefined;
    const byEmail = row.email ? seen.find((k) => k.email === row.email) : undefined;
    // duita alada manush er sathe mile gele nije merge kora hobe na
    if (byPhone && byEmail && byPhone.id !== byEmail.id) return void conflict.push(row);
    const hit = byPhone || byEmail;
    if (hit) {
      // ek-i phone kintu alada email (family phone) -> manush dekhbe
      if (byPhone && row.email && byPhone.email && byPhone.email !== row.email) return void conflict.push(row);
      return void duplicate.push(row);
    }
    seen.push({ id: `row${i}`, phone: row.phone, email: row.email });
    create.push(row);
  });
  return { create, duplicate, conflict, invalid };
}

// ---------------- Command panel (AI chara o cholbe) ----------------
export const METRICS = ["leads", "sales", "revenue", "adSpend", "cpl", "posts", "bookings"] as const;
export const PERIODS = ["today", "7d", "30d", "thisMonth", "lastMonth"] as const;
export type Metric = (typeof METRICS)[number];
export type Period = (typeof PERIODS)[number];
export type Command =
  | { kind: "query"; metric: Metric; period: Period; bySource?: boolean }
  | { kind: "nav"; tab: string }
  | { kind: "action"; action: "draft_post" | "add_optout" | "build_release" | "pause_ad"; args: Record<string, string> }
  | { kind: "unknown" };

export function periodRange(p: Period, now = new Date()) {
  const startOfDay = new Date(Date.parse(dhakaDate(now)) - TZ_OFFSET_MS);
  if (p === "today") return { from: startOfDay, to: now, label: "Aj" };
  if (p === "7d" || p === "30d") {
    const n = p === "7d" ? 7 : 30;
    return { from: new Date(startOfDay.getTime() - (n - 1) * 86400_000), to: now, label: `Shesh ${n} din` };
  }
  const m = monthOf(now);
  if (p === "thisMonth") return { from: monthRange(m).from, to: now, label: "Ei mash" };
  const prev = monthOf(new Date(monthRange(m).from.getTime() - 86400_000));
  return { ...monthRange(prev), label: "Goto mash" };
}

const NAV: [RegExp, string][] = [
  [/inbox|messenger/, "messages"], [/comment/, "inbox"], [/setting/, "settings"], [/booking|appointment/, "booking"],
  [/approval|approve|budget/, "release"], [/alert|audit|log/, "alerts"], [/draft|schedule|posted/, "status"], [/lead|crm/, "leads"],
  [/profit|lav|loss/, "profit"], [/ads? manager/, "ads"], [/report/, "reports"], [/aeo|geo|ai visibility/, "aeo"],
];
export function parseCommand(text: string): Command {
  const t = String(text || "").toLowerCase().trim();
  const stop = t.match(/(?:stop list|opt ?out|block|bondho)\D*(\+?\d[\d\s-]{8,})/);
  if (stop) return { kind: "action", action: "add_optout", args: { contact: stop[1].trim() } };
  const draft = t.match(/^(?:draft|post banao|notun post)[:\s-]+(.{3,})$/);
  if (draft) return { kind: "action", action: "draft_post", args: { topic: draft[1].trim(), platform: "FACEBOOK" } };
  if (/(open|dekhao|jao|kholo|show).*/.test(t) && !/koto|how many|count/.test(t)) {
    const hit = NAV.find(([re]) => re.test(t));
    if (hit) return { kind: "nav", tab: hit[1] };
  }
  const metric: Metric | null = /cpl|per lead/.test(t) ? "cpl" : /revenue|taka asche|bikri.*taka|income/.test(t) ? "revenue"
    : /sale|bikri|converted/.test(t) ? "sales" : /spend|khoroch/.test(t) ? "adSpend" : /booking|appointment/.test(t) ? "bookings"
    : /lead/.test(t) ? "leads" : /post/.test(t) ? "posts" : null;
  if (!metric) return { kind: "unknown" };
  const period: Period = /aj\b|ajke|today|আজ/.test(t) ? "today" : /last month|goto mash|goto month/.test(t) ? "lastMonth"
    : /this month|ei mash|ei month/.test(t) ? "thisMonth" : /30/.test(t) ? "30d" : "7d";
  return { kind: "query", metric, period, bySource: /source|kothay|channel|kon /.test(t) };
}
