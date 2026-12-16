import { Router } from "express";
import { z } from "zod";
import { db } from "../lib/db.ts";
import { stations } from "../lib/izivia.ts";
import { classer, distanceKm, route, trafic, type Route } from "../lib/trajets.ts";
import { parse } from "../lib/validation.ts";
import { current, requireSession } from "../middleware/auth.ts";

const point = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }, { error: "Position invalide." });
const stationId = z.string().min(1).max(200);

export const recharge = Router();
const guard = requireSession();

// Les positions arrivent en POST : elles n'apparaissent ni dans les URL ni dans leurs journaux, et ne sont pas enregistrées.
recharge.post("/bornes", guard, async (req, res) => {
  const { centre, rayon, ids } = parse(z.object({ centre: point, rayon: z.number().min(1).max(100), ids: z.array(stationId).max(500).default([]) }), req.body);
  const { stations: all, chargeLe } = await stations();
  const wanted = new Set(ids);
  const found = all.map((s) => ({ ...s, km: distanceKm(centre, s) }))
    .filter((s) => s.km <= rayon || wanted.has(s.id))
    .sort((a, b) => a.km - b.km);
  res.json({ chargeLe, total: found.length, stations: found.slice(0, 400) });
});

recharge.post("/itineraire", guard, async (req, res) => {
  const { de, vers } = parse(z.object({ de: point, vers: point }), req.body);
  res.json(await route(de, vers));
});

recharge.post("/bornes/classement", guard, async (req, res) => {
  const { de, ids } = parse(z.object({ de: point, ids: z.array(stationId).min(1).max(6) }), req.body);
  const byId = new Map((await stations()).stations.map((s) => [s.id, s]));
  const found = [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
  const routed: { station: (typeof found)[number]; km: number; minutes: number }[] = [];
  // Deux requêtes à la fois : l'API de l'IGN limite le débit par adresse IP.
  for (let i = 0; i < found.length; i += 2) {
    const pair = found.slice(i, i + 2);
    const results = await Promise.all(pair.map((s) => route(de, s).catch((): Route | null => null)));
    results.forEach((r, j) => { if (r) routed.push({ station: pair[j], km: r.km, minutes: r.minutes }); });
  }
  const t = trafic();
  res.json({ trafic: t, classement: routed.length ? classer(routed, t) : [], sansItineraire: found.length - routed.length });
});

const favorites = async (accountId: string) =>
  (await db.favorite.findMany({ where: { accountId }, orderBy: { stationId: "asc" } })).map((f) => f.stationId);

recharge.get("/favoris", guard, async (_req, res) => {
  res.json(await favorites(current(res).id));
});

recharge.put("/favoris", guard, async (req, res) => {
  const { id, favori } = parse(z.object({ id: stationId, favori: z.boolean() }), req.body);
  const accountId = current(res).id;
  if (favori) await db.favorite.createMany({ data: [{ accountId, stationId: id }], skipDuplicates: true });
  else await db.favorite.deleteMany({ where: { accountId, stationId: id } });
  res.json(await favorites(accountId));
});
