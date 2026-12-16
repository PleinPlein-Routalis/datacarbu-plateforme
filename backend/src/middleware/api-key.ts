import { createHash, timingSafeEqual } from "node:crypto";
import type { RequestHandler } from "express";
import { HttpError } from "../lib/errors.ts";

const hash = (value: string) => createHash("sha256").update(value).digest();

/** Si API_KEY est définie, seuls les appels qui la portent (ceux relayés par Next.js) sont acceptés. */
export const requireApiKey: RequestHandler = (req, _res, next) => {
  const expected = process.env.API_KEY;
  if (expected && !timingSafeEqual(hash(req.get("x-api-key") ?? ""), hash(expected))) throw new HttpError(401, "Clé API manquante ou invalide.");
  next();
};
