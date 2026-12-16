import { Router } from "express";
import { z } from "zod";
import { calculer } from "../lib/itineraires.ts";
import { parse } from "../lib/validation.ts";
import { requireSession } from "../middleware/auth.ts";

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }, { error: "Position invalide." });

export const itineraires = Router();

// En POST : les positions n'apparaissent ni dans les URL ni dans leurs journaux, et ne sont pas enregistrées.
itineraires.post("/itineraires", requireSession(), async (req, res) => {
  const { points, mode } = parse(z.object({ points: z.array(point).min(2, { error: "Indiquez un départ et une destination." }).max(10, { error: "8 étapes intermédiaires au maximum." }), mode: z.enum(["rapide", "court"]) }), req.body);
  res.json(await calculer(points, mode));
});
