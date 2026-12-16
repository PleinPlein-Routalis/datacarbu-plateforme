import { Router } from "express";
import { z } from "zod";
import { db } from "../lib/db.ts";
import { parse, refuel } from "../lib/validation.ts";
import { current, requireSession, scopeOf } from "../middleware/auth.ts";

export const fleetData = Router();
const office = requireSession("flotte", "portefeuille");
const fleet = requireSession("flotte");

fleetData.get("/refuels", office, async (_req, res) => {
  res.json(await db.refuel.findMany({ where: { scope: scopeOf(current(res)) }, omit: { id: true, scope: true }, orderBy: { id: "asc" } }));
});

// Un import remplace le précédent, en une seule transaction.
fleetData.put("/refuels", office, async (req, res) => {
  const me = current(res);
  let rows = parse(z.array(refuel).max(100_000), req.body);
  if (me.space === "flotte") rows = rows.filter((r) => r.client === me.company);
  const scope = scopeOf(me);
  await db.$transaction([
    db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${scope}))`,
    db.refuel.deleteMany({ where: { scope } }),
    db.refuel.createMany({ data: rows.map((r) => ({ ...r, scope })) }),
  ]);
  res.json(rows);
});

fleetData.get("/budget", fleet, async (_req, res) => {
  const row = await db.budget.findUnique({ where: { scope: scopeOf(current(res)) } });
  res.json({ amount: row?.amount ?? null });
});

fleetData.put("/budget", fleet, async (req, res) => {
  const { amount } = parse(z.object({ amount: z.number().finite().positive("Le budget doit être supérieur à 0.") }), req.body);
  const scope = scopeOf(current(res));
  await db.budget.upsert({ where: { scope }, create: { scope, amount }, update: { amount } });
  res.json({ amount });
});
