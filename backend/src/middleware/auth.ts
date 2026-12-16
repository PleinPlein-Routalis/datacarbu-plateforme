import { createHash, randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import type { Account, Space } from "@prisma/client";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";

const COOKIE = "routalis_session";
const SESSION_MS = 30 * 86_400_000;
// Derrière un nom de domaine public (HTTPS), les cookies ne voyagent que chiffrés.
export const cookieOptions = () => ({ httpOnly: true, sameSite: "strict" as const, path: "/", secure: !!process.env.PUBLIC_HOST });
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Ouvre une session pour ce compte et révoque celle que le navigateur portait. */
export async function openSession(req: Request, res: Response, accountId: string) {
  const token = randomBytes(32).toString("hex");
  const old = req.cookies[COOKIE];
  await db.$transaction([
    db.session.deleteMany({
      where: { OR: [{ expiresAt: { lte: new Date() } }, ...(typeof old === "string" ? [{ tokenHash: hash(old) }] : [])] },
    }),
    db.session.create({ data: { tokenHash: hash(token), accountId, expiresAt: new Date(Date.now() + SESSION_MS) } }),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MS });
}

export async function closeSession(req: Request, res: Response) {
  const token = req.cookies[COOKIE];
  if (typeof token === "string") await db.session.deleteMany({ where: { tokenHash: hash(token) } });
  res.clearCookie(COOKIE, cookieOptions());
}

/** Compte de la session portée par la requête, ou null. */
export async function sessionAccount(req: Request) {
  const token = req.cookies[COOKIE];
  if (typeof token !== "string") return null;
  const session = await db.session.findFirst({ where: { tokenHash: hash(token), expiresAt: { gt: new Date() } }, include: { account: true } });
  return session?.account ?? null;
}

/** Exige une session valide, et l'un des espaces donnés s'il y en a. Le compte est placé dans res.locals. */
export function requireSession(...spaces: Space[]): RequestHandler {
  return async (req, res, next) => {
    const account = await sessionAccount(req);
    if (!account) throw new HttpError(401, "Connexion requise.");
    if (spaces.length && !spaces.includes(account.space)) throw new HttpError(403, "Accès réservé à un autre profil.");
    res.locals.account = account;
    next();
  };
}

export const current = (res: Response) => res.locals.account as Account;

/** Périmètre des données métier : toujours déduit de la session, jamais de la requête. */
export const scopeOf = (a: Account) => (a.space === "flotte" ? a.companyId : a.id);
