import { z } from "zod";
import { HttpError } from "./errors.ts";

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const res = schema.safeParse(value);
  if (!res.success) throw new HttpError(400, res.error.issues[0]?.message ?? "Requête invalide.");
  return res.data;
}

const name = (label: string) =>
  z.string({ error: `${label} : 1 à 60 caractères.` })
    .transform((s) => s.trim().replace(/\s+/g, " "))
    .pipe(z.string().min(1, `${label} : 1 à 60 caractères.`).max(60, `${label} : 1 à 60 caractères.`));

export const identity = z.object({ prenom: name("Prénom"), nom: name("Nom") });

const positive = z.number().finite().positive();
export const refuel = z.object({
  client: z.string().min(1).max(500),
  date: z.iso.date(),
  vehicule: z.string().min(1).max(500),
  carburant: z.enum(["Gazole", "SP95", "SP95-E10", "SP98", "E85", "GPLc"]),
  litres: positive,
  montant: positive,
  cp: z.string().regex(/^\d{5}$/).nullable(),
  km: positive.nullable(),
  ref: positive.nullable(),
});

export const newRecommendation = z.object({
  source: z.string().min(1).max(2000),
  client: z.string().min(1).max(500),
  texte: z.string().min(1).max(100_000),
  preuve: z.string().max(20_000),
  impact: z.number().finite().nullable(),
});

export const followUp = z.object({
  envoyee: z.boolean().optional(),
  realisee: z.boolean().optional(),
  resultat: z.number().finite().min(0).nullable().optional(),
  prochaine: z.string().max(2000).optional(),
  echeance: z.string().max(10).optional(),
});

const comment = z.string().trim().max(5000).optional();
const texte = z.string().max(100_000).optional();
export const recommendationAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("enregistrer"), texte, comment }),
  z.object({ action: z.literal("valider"), texte, comment }),
  z.object({ action: z.literal("refuser"), texte, comment }),
  z.object({ action: z.literal("rouvrir"), comment }),
  z.object({ action: z.literal("suivi"), suivi: followUp }),
]);

export const history = z.array(z.object({ quand: z.number(), qui: z.string(), quoi: z.string() }));
export const legacyRecommendation = newRecommendation.extend({
  id: z.string().min(1).max(100),
  texte: z.string().max(100_000),
  statut: z.enum(["a_valider", "validee", "refusee"]),
  historique: history,
  suivi: followUp,
});
