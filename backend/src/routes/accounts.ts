import { randomBytes } from "node:crypto";
import { Router } from "express";
import type { Account } from "@prisma/client";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import { identity, parse } from "../lib/validation.ts";
import { authRequired, hashPassword, password, verifyPassword } from "../lib/passwords.ts";
import { closeSession, current, openSession, requireSession, sessionAccount } from "../middleware/auth.ts";
import { isAdmin, requireAdmin } from "./admin.ts";

const MAX_PHOTO = 1024 * 1024;

const publicAccount = (a: Omit<Account, "photo">, hasPhoto: boolean) => ({
  id: a.id, prenom: a.prenom, nom: a.nom, roleLabel: a.roleLabel, space: a.space,
  photo: hasPhoto ? `/api/photos/${a.id}?v=${a.photoVersion}` : null,
});
const ownAccount = (a: Account) => ({ ...publicAccount(a, !!a.photo), company: a.company, companyId: a.companyId });

function decodePhoto(value: unknown) {
  const m = typeof value === "string" && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(value);
  const buf = m && Buffer.from(m[1], "base64");
  if (!buf || buf.length > MAX_PHOTO || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new HttpError(400, "Photo invalide.");
  return new Uint8Array(buf);
}

// Freine les essais de mot de passe, par nom saisi : 5 échecs, puis 15 minutes d'attente.
const failures = new Map<string, number[]>();
const MAX_FAILURES = 5, WINDOW_MS = 15 * 60_000;
const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("fr");

async function loginWithPassword(name: unknown, value: unknown) {
  if (typeof name !== "string" || typeof value !== "string" || name.length > 200 || value.length > 200) throw new HttpError(400, "Nom et mot de passe requis.");
  const k = key(name), now = Date.now();
  if (failures.size > 10_000) failures.clear();
  const recent = (failures.get(k) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_FAILURES) throw new HttpError(429, "Trop de tentatives. Réessayez dans 15 minutes.");
  const candidates = (await db.account.findMany({ where: { passwordHash: { not: null } } })).filter((a) => key(`${a.prenom} ${a.nom}`) === k);
  for (const a of candidates) if (await verifyPassword(value, a.passwordHash!)) { failures.delete(k); return a; }
  failures.set(k, [...recent, now]);
  throw new HttpError(401, "Nom ou mot de passe incorrect.");
}

export const accounts = Router();

accounts.get("/config", (_req, res) => {
  res.json({ motDePasse: authRequired() });
});

// Avec mots de passe, la liste des personnes n'est plus publique : seul le back-office la voit.
accounts.get("/accounts", (req, res, next) => (authRequired() ? requireAdmin(req, res, next) : next()), async (_req, res) => {
  const [all, withPhoto] = await Promise.all([
    db.account.findMany({ omit: { photo: true }, orderBy: [{ createdAt: "asc" }] }),
    db.account.findMany({ where: { photo: { not: null } }, select: { id: true } }),
  ]);
  const photos = new Set(withPhoto.map((a) => a.id));
  res.json(all.map((a) => publicAccount(a, photos.has(a.id))));
});

accounts.get("/photos/:id", async (req, res) => {
  if (authRequired() && (await sessionAccount(req))?.id !== req.params.id && !(await isAdmin(req))) throw new HttpError(404, "Pas de photo.");
  const row = await db.account.findUnique({ where: { id: req.params.id }, select: { photo: true } });
  if (!row?.photo) throw new HttpError(404, "Pas de photo.");
  res.set({ "Cache-Control": "no-cache" }).type("image/jpeg").send(Buffer.from(row.photo));
});

// Par défaut (usage local), choisir un compte suffit. Avec AUTH_REQUIRED=true, il faut le nom et le mot de passe.
accounts.post("/session", async (req, res) => {
  const a = authRequired() ? await loginWithPassword(req.body?.nom, req.body?.motDePasse)
    : typeof req.body?.id === "string" ? await db.account.findUnique({ where: { id: req.body.id } }) : null;
  if (!a) throw new HttpError(404, "Compte introuvable.");
  await openSession(req, res, a.id);
  res.json(ownAccount(a));
});

accounts.post("/logout", async (req, res) => {
  await closeSession(req, res);
  res.json({});
});

accounts.get("/me", requireSession(), (_req, res) => {
  res.json(ownAccount(current(res)));
});

// Le compte modifié est toujours celui de la session. Seuls prénom, nom et photo sont lus.
accounts.put("/me", requireSession(), async (req, res) => {
  const { prenom, nom } = parse(identity, req.body);
  const photo = req.body.photo === undefined ? {}
    : { photo: req.body.photo === null ? null : decodePhoto(req.body.photo), photoVersion: { increment: 1 } };
  res.json(ownAccount(await db.account.update({ where: { id: current(res).id }, data: { prenom, nom, ...photo } })));
});

// Nouvelle personne sur le métier de la session, avec son propre espace de données.
accounts.post("/accounts", requireSession(), async (req, res) => {
  const me = current(res);
  const id = `u-${randomBytes(8).toString("hex")}`;
  const passwordHash = authRequired() ? await hashPassword(parse(password, req.body.motDePasse)) : null;
  const a = await db.account.create({
    data: { id, ...parse(identity, req.body), passwordHash, space: me.space, roleLabel: me.roleLabel, company: me.company, companyId: id },
  });
  await openSession(req, res, id);
  res.status(201).json(ownAccount(a));
});

accounts.put("/me/mot-de-passe", requireSession(), async (req, res) => {
  if (!authRequired()) throw new HttpError(404, "Route inconnue.");
  const me = current(res);
  const next = parse(password, req.body?.nouveau);
  // Même frein que la connexion : une session volée ne permet pas de deviner l'ancien mot de passe en série.
  await loginWithPassword(`${me.prenom} ${me.nom}`, req.body?.actuel).then((a) => { if (a.id !== me.id) throw new HttpError(401, "Nom ou mot de passe incorrect."); })
    .catch((e) => { throw e instanceof HttpError && e.status === 401 ? new HttpError(403, "Mot de passe actuel incorrect.") : e; });
  await db.$transaction([
    db.account.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(next) } }),
    db.session.deleteMany({ where: { accountId: me.id } }),
  ]);
  await openSession(req, res, me.id);
  res.json({});
});
