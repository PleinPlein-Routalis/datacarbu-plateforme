import { Router } from "express";
import { z } from "zod";
import type { Prisma, Recommendation } from "@prisma/client";
import { db } from "../lib/db.ts";
import { HttpError } from "../lib/errors.ts";
import { history, legacyRecommendation, newRecommendation, parse, recommendationAction } from "../lib/validation.ts";
import { current, requireSession } from "../middleware/auth.ts";

export const recommendations = Router();
const guard = requireSession("portefeuille");

const view = ({ ownerId: _o, createdAt: _c, ...r }: Recommendation) => r;
const list = async (ownerId: string) =>
  (await db.recommendation.findMany({ where: { ownerId }, orderBy: { createdAt: "desc" } })).map(view);

recommendations.get("/recommendations", guard, async (_req, res) => {
  res.json(await list(current(res).id));
});

recommendations.post("/recommendations", guard, async (req, res) => {
  const data = parse(newRecommendation, req.body);
  const ownerId = current(res).id;
  // Idempotent : une même anomalie ne crée qu'une recommandation.
  await db.recommendation.upsert({
    where: { ownerId_source: { ownerId, source: data.source } },
    update: {},
    create: { ...data, ownerId, suivi: {}, historique: [event(current(res), "Générée")] },
  });
  res.status(201).json(await list(ownerId));
});

// Reprise des recommandations de l'ancienne version (localStorage), avec leur historique.
recommendations.post("/recommendations/import", guard, async (req, res) => {
  const items = parse(z.array(legacyRecommendation).max(10_000), req.body);
  const ownerId = current(res).id;
  const known = new Set((await list(ownerId)).map((r) => r.source));
  const fresh = items.filter((r) => !known.has(r.source) && known.add(r.source));
  const now = Date.now();
  await db.recommendation.createMany({
    data: fresh.map(({ id: _id, ...r }, i) => ({ ...r, ownerId, createdAt: new Date(now - i) })),
    skipDuplicates: true,
  });
  res.json(await list(ownerId));
});

recommendations.patch("/recommendations/:id", guard, async (req, res) => {
  const body = parse(recommendationAction, req.body);
  const me = current(res);
  const id = String(req.params.id);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "Recommendation" WHERE id = ${id} FOR UPDATE`;
    const r = await tx.recommendation.findFirst({ where: { id, ownerId: me.id } });
    if (!r) throw new HttpError(404, "Recommandation introuvable.");
    const events = history.parse(r.historique);
    const log = (what: string) => events.push(event(me, what));
    const data: Prisma.RecommendationUpdateInput = {};
    const need = (statut: Recommendation["statut"]) => {
      if (r.statut !== statut) throw new HttpError(409, "Cette recommandation a changé d’état. Rechargez la page.");
    };
    if (body.action === "suivi") {
      need("validee");
      data.suivi = body.suivi;
      log("Suivi mis à jour");
    } else {
      if (body.action !== "rouvrir") {
        if (body.action !== "enregistrer") need("a_valider");
        if (r.statut === "a_valider" && body.texte !== undefined && body.texte !== r.texte) { data.texte = body.texte; log("Modifiée"); }
      }
      if (body.comment) log(`Commentaire : ${body.comment}`);
      if (body.action === "valider") {
        if (!(body.texte ?? r.texte).trim()) throw new HttpError(400, "La recommandation est vide.");
        data.statut = "validee"; log("Validée");
      } else if (body.action === "refuser") {
        data.statut = "refusee"; log("Refusée");
      } else if (body.action === "rouvrir") {
        if (r.statut === "a_valider") need("validee");
        data.statut = "a_valider"; data.suivi = {}; log("Remise à valider");
      }
    }
    await tx.recommendation.update({ where: { id }, data: { ...data, historique: events } });
  });
  res.json(await list(me.id));
});

function event(a: { prenom: string; nom: string }, quoi: string) {
  return { quand: Date.now(), qui: `${a.prenom} ${a.nom}`, quoi };
}
