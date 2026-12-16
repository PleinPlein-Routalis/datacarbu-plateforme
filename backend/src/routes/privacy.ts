// Droits RGPD de la personne connectée : accès, effacement de ses données, suppression de son compte.
import { Router } from "express";
import type { Account, Prisma } from "@prisma/client";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import { closeSession, current, requireSession, scopeOf } from "../middleware/auth.ts";

export const privacy = Router();
const guard = requireSession();

/** Pleins et budget d'une flotte appartiennent à l'entreprise : on ne les efface que si personne d'autre ne les partage. */
async function ownsScope(tx: Prisma.TransactionClient, a: Account) {
  return a.space !== "flotte" || !(await tx.account.count({ where: { id: { not: a.id }, space: "flotte", companyId: a.companyId } }));
}

async function erase(tx: Prisma.TransactionClient, a: Account) {
  await tx.favorite.deleteMany({ where: { accountId: a.id } });
  await tx.recommendation.deleteMany({ where: { ownerId: a.id } });
  if (await ownsScope(tx, a)) {
    await tx.refuel.deleteMany({ where: { scope: scopeOf(a) } });
    await tx.budget.deleteMany({ where: { scope: scopeOf(a) } });
  }
}

privacy.get("/me/donnees", guard, async (_req, res) => {
  const a = current(res), scope = scopeOf(a);
  const [pleins, budget, recommandations, favoris] = await Promise.all([
    db.refuel.findMany({ where: { scope } }),
    db.budget.findUnique({ where: { scope } }),
    db.recommendation.findMany({ where: { ownerId: a.id } }),
    db.favorite.findMany({ where: { accountId: a.id }, select: { stationId: true } }),
  ]);
  const { photo, passwordHash: _secret, ...compte } = a;
  res.json({ exporteLe: new Date(), compte: { ...compte, photo: photo ? Buffer.from(photo).toString("base64") : null }, pleins, budget, recommandations, favoris });
});

privacy.delete("/me/donnees", guard, async (_req, res) => {
  const a = current(res);
  await db.$transaction(async (tx) => {
    await erase(tx, a);
    await tx.account.update({ where: { id: a.id }, data: { photo: null, photoVersion: { increment: 1 } } });
  });
  res.json({});
});

privacy.delete("/me", guard, async (req, res) => {
  const a = current(res);
  await db.$transaction(async (tx) => {
    // Verrou : deux suppressions simultanées ne doivent pas vider un métier.
    await tx.$queryRaw`SELECT 1 FROM "Account" WHERE space = ${a.space}::"Space" FOR UPDATE`;
    if ((await tx.account.count({ where: { space: a.space } })) < 2) {
      throw new HttpError(409, "Ce compte est le dernier de son métier : le supprimer rendrait cet espace inaccessible. Ajoutez d’abord une autre personne, ou effacez seulement vos données.");
    }
    await erase(tx, a);
    await tx.account.delete({ where: { id: a.id } });
  });
  await closeSession(req, res);
  res.json({});
});
