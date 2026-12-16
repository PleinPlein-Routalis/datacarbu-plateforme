import { randomBytes } from "node:crypto";
import { Router } from "express";
import type { Account } from "@prisma/client";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import { identity, parse } from "../lib/validation.ts";
import { closeSession, current, openSession, requireSession } from "../middleware/auth.ts";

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

export const accounts = Router();

accounts.get("/accounts", async (_req, res) => {
  const [all, withPhoto] = await Promise.all([
    db.account.findMany({ omit: { photo: true }, orderBy: [{ createdAt: "asc" }] }),
    db.account.findMany({ where: { photo: { not: null } }, select: { id: true } }),
  ]);
  const photos = new Set(withPhoto.map((a) => a.id));
  res.json(all.map((a) => publicAccount(a, photos.has(a.id))));
});

accounts.get("/photos/:id", async (req, res) => {
  const row = await db.account.findUnique({ where: { id: req.params.id }, select: { photo: true } });
  if (!row?.photo) throw new HttpError(404, "Pas de photo.");
  res.set({ "Cache-Control": "no-cache" }).type("image/jpeg").send(Buffer.from(row.photo));
});

// Connexion sans mot de passe : choisir un compte ouvre une session limitée à ce compte.
accounts.post("/session", async (req, res) => {
  const a = typeof req.body?.id === "string" ? await db.account.findUnique({ where: { id: req.body.id } }) : null;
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
  const a = await db.account.create({
    data: { id, ...parse(identity, req.body), space: me.space, roleLabel: me.roleLabel, company: me.company, companyId: id },
  });
  await openSession(req, res, id);
  res.status(201).json(ownAccount(a));
});
