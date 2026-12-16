import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Router, type Request, type RequestHandler } from "express";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import { cookieOptions } from "../middleware/auth.ts";

const COOKIE = "routalis_admin";
const SESSION_MS = 8 * 3_600_000;
const MAX_FAILURES = 5, WINDOW_MS = 60_000;
const hash = (value: string) => createHash("sha256").update(value).digest();
const tokenHash = (req: Request) => {
  const token = req.cookies[COOKIE];
  return typeof token === "string" ? hash(token).toString("hex") : null;
};

// Freine les essais en série. Global : l'application n'a qu'un code, et tous les appels arrivent de Next.js.
let failures: number[] = [];

export async function isAdmin(req: Request) {
  const h = tokenHash(req);
  return !!h && !!(await db.adminSession.findFirst({ where: { tokenHash: h, expiresAt: { gt: new Date() } } }));
}

export const requireAdmin: RequestHandler = async (req, _res, next) => {
  if (!(await isAdmin(req))) throw new HttpError(401, "Accès administrateur requis.");
  next();
};

export const admin = Router();

admin.post("/admin/session", async (req, res) => {
  const expected = process.env.ADMIN_CODE;
  if (!expected) throw new HttpError(503, "Accès administrateur non configuré (ADMIN_CODE dans .env).");
  if (process.env.PUBLIC_HOST && expected.length < 16) throw new HttpError(503, "Accès administrateur désactivé : en ligne, ADMIN_CODE doit faire au moins 16 caractères.");
  const now = Date.now();
  failures = failures.filter((t) => now - t < WINDOW_MS);
  if (failures.length >= MAX_FAILURES) throw new HttpError(429, "Trop de tentatives. Réessayez dans une minute.");
  const code: unknown = req.body?.code;
  if (typeof code !== "string" || !timingSafeEqual(hash(code), hash(expected))) {
    failures.push(now);
    throw new HttpError(401, "Code d’accès incorrect.");
  }
  failures = [];
  const token = randomBytes(32).toString("hex");
  await db.$transaction([
    db.adminSession.deleteMany({ where: { expiresAt: { lte: new Date() } } }),
    db.adminSession.create({ data: { tokenHash: hash(token).toString("hex"), expiresAt: new Date(now + SESSION_MS) } }),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MS });
  res.json({});
});

admin.get("/admin/session", requireAdmin, (_req, res) => {
  res.json({});
});

admin.post("/admin/logout", async (req, res) => {
  const h = tokenHash(req);
  if (h) await db.adminSession.deleteMany({ where: { tokenHash: h } });
  res.clearCookie(COOKIE, cookieOptions());
  res.json({});
});
