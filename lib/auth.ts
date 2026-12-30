import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { prisma } from "./db";

export const SESSION_COOKIE = "hx_session";
const SESSION_DAYS = 30;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const test = scryptSync(password, salt, 64);
  const real = Buffer.from(hash, "hex");
  return real.length === test.length && timingSafeEqual(real, test);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await prisma.session.create({ data: { token, userId, expiresAt } });
  return { token, expiresAt };
}

export function sessionCookie(token: string, expiresAt: Date) {
  const secure = (process.env.APP_URL || "").startsWith("https") ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Expires=${expiresAt.toUTCString()}${secure}`;
}

export function clearCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

function readToken(req: Request): string | null {
  const cookie = req.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === SESSION_COOKIE) return v.join("=");
  }
  return null;
}

export async function getUser(req: Request) {
  const token = readToken(req);
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { token },
    include: { user: { include: { company: true } } },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const user = { ...session.user, homeCompanyId: session.user.companyId };
  // agency/group: onno company te switch kora thakle - access ekhono ache kina protibar check
  const other = session.activeCompanyId;
  if (other && other !== user.companyId) {
    const g = await prisma.access.findUnique({
      where: { companyId_userId: { companyId: other, userId: user.id } },
    });
    if (g && !g.revokedAt && (!g.expiresAt || g.expiresAt > new Date())) {
      const company = await prisma.company.findUnique({ where: { id: other } });
      if (company) return { ...user, companyId: other, company, role: g.level };
    }
  }
  return user;
}

export async function requireUser(req: Request) {
  const user = await getUser(req);
  if (!user) throw new HttpError(401, "Login korun");
  return user;
}

export async function logout(req: Request) {
  const token = readToken(req);
  if (token) await prisma.session.deleteMany({ where: { token } });
}
